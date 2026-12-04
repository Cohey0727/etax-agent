/**
 * ocrGateway.ts — OCR への接続（gateways）。
 *
 * 領収書画像からテキストを読み取るだけの境界。読み取ったテキストから
 * 日付・金額などの候補を作る解釈は services/receipts が担う。
 *
 * 経路は2つ:
 *   1. ETAX_OCR_SERVICE_URL がある場合: OCR サービス（packages/ocr、
 *      本番では別コンテナ）へ HTTP で委譲する。
 *   2. 無い場合: プロセス内の軽量 OCR（tesseract.js）で読み取る。
 *      日本語の学習データはリポジトリ同梱（assets/tessdata）を使い、
 *      実行時に外部へ取りに行かない。ワーカーの生成は重いため、
 *      プロセス内で1つを使い回す。
 */
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createWorker, Worker } from "tesseract.js";
import { loadOcrServiceConfig } from "../lib/config";
import { BusinessError } from "../lib/errors";
import { IMAGE_COMPRESSION_MAX_EDGE_PX } from "../lib/imageCompression";

export interface OcrImage {
  mimeType: string;
  dataBase64: string;
}

export interface OcrResult {
  /** 読み取ったテキスト。 */
  text: string;
  /** 読み取りの信頼度（0〜100、エンジンの自己評価）。 */
  confidence: number;
}

/** 1回の OCR 実行のタイムアウト（無限ハング・WASM 停止防止）。 */
const OCR_JOB_TIMEOUT_MS = 30_000;
/** プロセス内 OCR フォールバックの同時受け付け上限（キュー肥大化・OOM 防止）。 */
const MAX_LOCAL_OCR_IN_FLIGHT = 8;

let workerPromise: Promise<Worker> | null = null;
let ocrQueue: Promise<unknown> = Promise.resolve();
let localOcrInFlight = 0;

async function resetWorker(): Promise<void> {
  const pending = workerPromise;
  workerPromise = null;
  if (!pending) return;
  try {
    const worker = await pending;
    await worker.terminate();
  } catch {
    // すでに終了・生成失敗しているワーカーは無視する
  }
}

/** プロセス内 OCR ワーカーを終了する（サーバー終了時用）。 */
export function closeOcrWorker(): Promise<void> {
  return resetWorker();
}

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    const langPath = fileURLToPath(new URL("../../assets/tessdata", import.meta.url));
    workerPromise = createWorker("jpn", undefined, {
      langPath,
      cacheMethod: "none",
      gzip: true,
      // errorHandler を渡さないと、不正画像でワーカーが reject した際に
      // tesseract.js が message コールバック内で未捕捉例外を投げプロセスが落ちる。
      errorHandler: (err: unknown) => {
        console.warn(`[ocr] ワーカーエラー: ${err instanceof Error ? err.message : String(err)}`);
      },
    }).catch((e: unknown) => {
      // 生成に失敗したら次回に再試行できるよう保持しない
      workerPromise = null;
      throw e;
    });
  }
  return workerPromise;
}

/** OCR 前に画像を安全なサイズ・PNG へ正規化する（巨大画像や不正データでの WASM 異常終了防止）。 */
async function prepareImageForOcr(dataBase64: string): Promise<Buffer> {
  const raw = Buffer.from(dataBase64, "base64");
  if (raw.length === 0) throw new Error("空の画像は OCR できません");
  return sharp(raw, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize({
      width: IMAGE_COMPRESSION_MAX_EDGE_PX,
      height: IMAGE_COMPRESSION_MAX_EDGE_PX,
      fit: "inside",
      withoutEnlargement: true,
    })
    .png()
    .toBuffer();
}

async function runRecognizeWithTimeout(buffer: Buffer): Promise<OcrResult> {
  const worker = await getWorker();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const recognized = await Promise.race([
      worker.recognize(buffer),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`OCR が制限時間（${OCR_JOB_TIMEOUT_MS / 1000}秒）を超えました`)),
          OCR_JOB_TIMEOUT_MS,
        );
      }),
    ]);
    return { text: recognized.data.text, confidence: recognized.data.confidence };
  } catch (e) {
    // タイムアウトや WASM 障害でワーカーが壊れた可能性に備え、次回用に再生成する。
    await resetWorker();
    throw e;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** OCR サービスへの委譲のタイムアウト（モデルの初回読み込みを含む）。 */
const OCR_SERVICE_TIMEOUT_MS = 120_000;

/** OCR サービス（packages/ocr）へ HTTP で委譲する。失敗時は例外。 */
async function recognizeViaService(baseUrl: string, image: OcrImage): Promise<OcrResult> {
  const response = await fetch(`${baseUrl}/ocr`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ imageBase64: image.dataBase64, mimeType: image.mimeType }),
    signal: AbortSignal.timeout(OCR_SERVICE_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`OCR サービスがエラーを返しました (HTTP ${response.status})`);
  }
  const body = (await response.json()) as { text?: unknown; confidence?: unknown };
  if (typeof body.text !== "string" || typeof body.confidence !== "number") {
    throw new Error("OCR サービスの応答形式が不正です");
  }
  return { text: body.text, confidence: body.confidence };
}

/**
 * 画像からテキストと信頼度を読み取る。OCR サービスが設定されていれば
 * そちらへ委譲し、無ければプロセス内の軽量 OCR で読み取る（単一
 * ワーカー上の競合を避けるため直列実行する）。失敗時は例外
 * （呼び出し側で表現に変換する）。
 */
export async function recognizeImageText(image: OcrImage): Promise<OcrResult> {
  const { baseUrl } = loadOcrServiceConfig();
  if (baseUrl) return recognizeViaService(baseUrl, image);
  if (localOcrInFlight >= MAX_LOCAL_OCR_IN_FLIGHT) {
    throw new BusinessError(
      503,
      "OCR 処理が混み合っています。しばらく待ってから再度お試しください",
    );
  }
  localOcrInFlight += 1;
  // 画像のデコード・変換もキュー内で実行し、待機中ジョブが大きな PNG バッファを抱え続けないようにする。
  const job = ocrQueue
    .then(async () => {
      const buffer = await prepareImageForOcr(image.dataBase64);
      return runRecognizeWithTimeout(buffer);
    })
    .finally(() => {
      localOcrInFlight -= 1;
    });
  // キュー自体は前のジョブ失敗で止まらないようにする
  ocrQueue = job.catch(() => undefined);
  return job;
}
