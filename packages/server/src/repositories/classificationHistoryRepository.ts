/**
 * classificationHistoryRepository.ts — 科目判定の学習履歴の保存（repositories）。
 *
 * 過去にユーザーが確定した「摘要 → 勘定科目」の対応を蓄積し、次回以降の
 * 判定で使う自動生成ルールとプロンプトの材料にする（直接照合はしない）。
 * DB が未設定でもサーバーが動くよう、履歴は DB と独立に、サーバーの
 * データディレクトリの JSON ファイルに保存する（Git管理外）。
 * マルチテナント分離のため、ファイルは所有者ごとに分ける（settingsFiles 参照）。
 */
import { mkdir, readFile, stat } from "node:fs/promises";
import { serializeFileUpdate, writeFileAtomic } from "../lib/atomicFile";
import { normalizeSearchText } from "@etax/shared";
import { serverDataDir } from "../lib/config";
import { ownerIdForWrite } from "../lib/tenantContext";
import { settingsFilePath } from "./settingsFiles";

export interface ClassificationHistoryRecord {
  /** 正規化した摘要（照合キー）。 */
  key: string;
  /** 元の摘要（表示・デバッグ用）。 */
  description: string;
  /** 確定した勘定科目。 */
  account: string;
  /** この対応で確定した回数。 */
  count: number;
  /** 最終確定日時（ISO文字列）。 */
  updatedAt: string;
}

const HISTORY_FILENAME = "classification-history.json";
const MAX_HISTORY_RECORDS = 2000;
const MAX_HISTORY_DESCRIPTION_LENGTH = 200;
const MAX_CACHED_HISTORY_FILES = 500;

interface CachedHistoryFile {
  mtimeMs: number;
  size: number;
  records: ClassificationHistoryRecord[];
}

const historyFileCache = new Map<string, CachedHistoryFile>();

function setHistoryCache(path: string, entry: CachedHistoryFile): void {
  if (historyFileCache.size >= MAX_CACHED_HISTORY_FILES && !historyFileCache.has(path)) {
    const oldest = historyFileCache.keys().next().value;
    if (oldest !== undefined) historyFileCache.delete(oldest);
  }
  historyFileCache.set(path, entry);
}

/**
 * 摘要の照合キーを作る（全角半角・半角カタカナ・英字大小・空白の揺れを吸収する）。
 * 保存済みキーは形式が古い場合があるため、照合時はこの関数で摘要から
 * 作り直したキー同士で比べる（保存値そのものは信用しない）。
 */
export function normalizeDescriptionKey(description: string): string {
  return normalizeSearchText(description).trim().replace(/\s+/g, " ");
}

/** 学習履歴へ保存する摘要のサニタイズ（制御文字・改行を空白化し長さを制限する）。 */
function sanitizeHistoryDescription(description: string): string {
  return description
    .replace(/[\r\n\t\p{Cc}]+/gu, " ")
    .trim()
    .slice(0, MAX_HISTORY_DESCRIPTION_LENGTH);
}

function historyPath(): string {
  return settingsFilePath(HISTORY_FILENAME, ownerIdForWrite());
}

/** 学習履歴を全件読み込む。ファイルが無ければ空配列。 */
export async function loadClassificationHistory(): Promise<ClassificationHistoryRecord[]> {
  return readClassificationHistory(historyPath());
}

async function readClassificationHistory(path: string): Promise<ClassificationHistoryRecord[]> {
  try {
    const fileInfo = await stat(path);
    const cached = historyFileCache.get(path);
    if (cached && cached.mtimeMs === fileInfo.mtimeMs && cached.size === fileInfo.size) {
      return cached.records;
    }
    const text = await readFile(path, "utf-8");
    const parsed = JSON.parse(text) as unknown;
    if (!Array.isArray(parsed)) return [];
    const records = parsed.filter(
      (v): v is ClassificationHistoryRecord =>
        typeof v === "object" &&
        v !== null &&
        typeof (v as ClassificationHistoryRecord).key === "string" &&
        typeof (v as ClassificationHistoryRecord).account === "string",
    );
    setHistoryCache(path, { mtimeMs: fileInfo.mtimeMs, size: fileInfo.size, records });
    return records;
  } catch {
    historyFileCache.delete(path);
    return [];
  }
}


/** 摘要（正規化キー）と科目で1件を引く（照合は摘要から作り直したキーで比べる）。 */
function findRecord(
  records: ClassificationHistoryRecord[],
  description: string,
  account: string,
): ClassificationHistoryRecord | undefined {
  const key = normalizeDescriptionKey(description);
  return records.find(
    (r) => normalizeDescriptionKey(r.description) === key && r.account === account,
  );
}

/**
 * 確定した対応を複数件まとめて1回の読み書きで記録する（同じ摘要×科目は回数を増やす）。
 * 読み→変更→書きは所有者のファイル単位で直列にする（並行に記録しても消えない）。
 */
export async function recordClassificationsBatch(
  entries: readonly { description: string; account: string }[],
): Promise<ClassificationHistoryRecord[]> {
  const path = historyPath();
  if (entries.length === 0) return readClassificationHistory(path);
  return serializeFileUpdate(path, async () => {
    // キャッシュ配列を直接破壊しないよう shallow clone してから更新する。
    let records = (await readClassificationHistory(path)).map((r) => ({ ...r }));
    const now = new Date().toISOString();
    for (const entry of entries) {
      const cleanDescription = sanitizeHistoryDescription(entry.description);
      const key = normalizeDescriptionKey(cleanDescription);
      const existing = findRecord(records, cleanDescription, entry.account);
      if (existing) {
        existing.key = key;
        existing.count += 1;
        existing.updatedAt = now;
        existing.description = cleanDescription;
      } else {
        records.push({
          key,
          description: cleanDescription,
          account: entry.account,
          count: 1,
          updatedAt: now,
        });
      }
    }
    if (records.length > MAX_HISTORY_RECORDS) {
      // 確定回数が多いもの・新しいものを優先して上限件数に収める
      records = [...records]
        .sort((a, b) => b.count - a.count || b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, MAX_HISTORY_RECORDS);
    }
    await mkdir(serverDataDir(), { recursive: true });
    await writeFileAtomic(path, JSON.stringify(records, null, 2));
    historyFileCache.delete(path);
    return records;
  });
}

/**
 * 確定した対応を1件記録する（同じ摘要×科目は回数を増やす）。
 * 読み→変更→書きは所有者のファイル単位で直列にする（並行に記録しても消えない）。
 */
export async function recordClassification(
  description: string,
  account: string,
): Promise<ClassificationHistoryRecord[]> {
  return recordClassificationsBatch([{ description, account }]);
}
