/**
 * formTemplateLoader.ts — 国税庁の公式様式 PDF（下地）の読み込み（services/pdf）。
 *
 * 探索順: 環境変数で指定したパス → リポジトリ同梱の様式
 * （packages/server/assets/forms）→ データフォルダ/forms 配下。いずれも
 * 無ければ国税庁サイトから取得してデータフォルダへキャッシュする。
 * 様式は座標の実測対象と版を揃えるため同梱を正とし、ネットワーク取得は
 * 同梱が無い場合の予備に限る。読み込んだ様式は decryptPdfTemplate で
 * pdf-lib が読める形に直し、プロセス内で使い回す。
 * 取得もできない場合は null を返し、呼び出し側が 503 で案内する。
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fetchFormTemplatePdf } from "../../gateways/formTemplateGateway";
import { serverDataDir } from "../../lib/config";
import { normalizeFormTemplate } from "./decryptPdfTemplate";

export interface FormTemplateSource {
  /** 様式ファイル名（同梱・データフォルダのキャッシュで共用）。 */
  file: string;
  /** 国税庁サイトの様式 PDF の URL。 */
  url: string;
  /** 様式 PDF のパスを上書きする環境変数の名前。 */
  envVar: string;
}

/** 取得した様式 PDF として小さすぎる（エラーページ等）とみなすバイト数。 */
const MIN_TEMPLATE_BYTES = 100_000;

/** 様式 PDF のバイト列を返す読み込み関数を作る。用意できなければ null を返す。 */
export function createFormTemplateLoader(
  source: FormTemplateSource,
): () => Promise<Uint8Array | null> {
  let cached: Uint8Array | null = null;
  let inflight: Promise<Uint8Array | null> | null = null;

  async function load(): Promise<Uint8Array | null> {
    const envPath = process.env[source.envVar]?.trim();
    const bundledPath = join(import.meta.dirname, "../../../assets/forms", source.file);
    const cachePath = join(serverDataDir(), "forms", source.file);
    const candidates = envPath ? [envPath, bundledPath, cachePath] : [bundledPath, cachePath];
    for (const path of candidates) {
      try {
        const bytes = await readFile(path);
        const normalized = normalizeFormTemplate(new Uint8Array(bytes));
        if (!normalized) continue;
        cached = normalized;
        return cached;
      } catch {
        // 次の候補へ
      }
    }
    const bytes = await fetchFormTemplatePdf(source.url);
    if (!bytes || bytes.length < MIN_TEMPLATE_BYTES) return null;
    const normalized = normalizeFormTemplate(bytes);
    if (!normalized) return null;
    cached = normalized;
    try {
      await mkdir(join(serverDataDir(), "forms"), { recursive: true });
      await writeFile(cachePath, normalized);
    } catch {
      // キャッシュ保存に失敗しても生成は続ける
    }
    return cached;
  }

  return () => {
    if (cached) return Promise.resolve(cached);
    if (!inflight) {
      inflight = load().finally(() => {
        inflight = null;
      });
    }
    return inflight;
  };
}
