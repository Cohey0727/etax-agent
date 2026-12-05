/**
 * loadJapaneseFont.ts — PDF 生成用の日本語フォント読み込み（services/pdf）。
 *
 * 日本語フォントはリポジトリに含めず、サーバーのデータフォルダに置く運用。
 * 探索順: 環境変数 ETAX_FONT_PATH → データフォルダ/fonts 配下の既知ファイル名。
 * 見つからなければ null を返し、呼び出し側が案内メッセージで 503 にする。
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { serverDataDir } from "../../lib/config";

const fontFileCandidates = [
  "ipaexg.ttf",
  "NotoSansJP-Regular.ttf",
  "NotoSansCJKjp-Regular.otf",
] as const;
/** Linux コンテナ等でパッケージ導入される既定パス。 */
const systemFontCandidates = [
  "/usr/share/fonts/opentype/ipaexfont-gothic/ipaexg.ttf",
  "/usr/share/fonts/truetype/ipaexfont-gothic/ipaexg.ttf",
] as const;

let cachedKey: string | null = null;
let cached: Uint8Array | null = null;
let inflightKey: string | null = null;
let inflight: Promise<Uint8Array | null> | null = null;

/** 日本語フォントのバイト列を返す。未配置なら null。一度読めたらプロセス内で使い回す。 */
export function loadJapaneseFont(): Promise<Uint8Array | null> {
  const envPath = process.env.ETAX_FONT_PATH?.trim() ?? "";
  const dataDir = serverDataDir();
  const key = `${envPath}\0${dataDir}`;
  if (cached && cachedKey === key) return Promise.resolve(cached);
  if (inflight && inflightKey === key) return inflight;

  const candidates: string[] = [];
  if (envPath) candidates.push(envPath);
  for (const name of fontFileCandidates) {
    candidates.push(join(dataDir, "fonts", name));
  }
  candidates.push(...systemFontCandidates);
  const loadPromise = (async () => {
    for (const path of candidates) {
      try {
        const bytes = await readFile(path);
        cached = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        cachedKey = key;
        return cached;
      } catch {
        // 次の候補へ
      }
    }
    return null;
  })().finally(() => {
    if (inflight === loadPromise) {
      inflight = null;
      inflightKey = null;
    }
  });
  inflight = loadPromise;
  inflightKey = key;
  return loadPromise;
}
