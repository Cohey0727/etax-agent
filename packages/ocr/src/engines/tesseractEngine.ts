/**
 * tesseractEngine.ts — tesseract.js（WASM）による OCR エンジン（engines）。
 *
 * 日本語データ（jpn）は assets/tessdata に同梱し、実行時に外部サイトから
 * 取得しない。ワーカーはプロセス内シングルトンで、同時実行は直列化する。
 * 1 回の読み取りにはタイムアウトを設け、失敗したワーカーは破棄して
 * 次回に再生成する（WASM の状態破損が後続へ波及しないように）。
 */
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createWorker, Worker } from "tesseract.js";
import { OcrEngine, OcrEngineResult, OcrImageInput } from "./ocrEngine";

/** 1 回の OCR 実行のタイムアウト（無限ハング・WASM 停止防止）。 */
const OCR_JOB_TIMEOUT_MS = 30_000;
/** デコード後のピクセル数上限（圧縮爆弾による OOM 防止）。 */
const MAX_IMAGE_PIXELS = 40_000_000;

let workerPromise: Promise<Worker> | null = null;
let ocrQueue: Promise<unknown> = Promise.resolve();

function tessdataPath(): string {
  return fileURLToPath(new URL("../../assets/tessdata", import.meta.url));
}

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    const created = createWorker("jpn", undefined, {
      langPath: tessdataPath(),
      cacheMethod: "none",
      gzip: true,
      // tesseract.js の内部ワーカーが不正画像で未捕捉例外を投げてもプロセスを落とさない。
      errorHandler: () => undefined,
    }).catch((error: unknown) => {
      if (workerPromise === created) workerPromise = null;
      throw error;
    });
    workerPromise = created;
  }
  return workerPromise;
}

async function resetWorker(): Promise<void> {
  const pending = workerPromise;
  workerPromise = null;
  if (pending) {
    try {
      const worker = await pending;
      await worker.terminate();
    } catch {
      // 生成自体が失敗した場合は破棄するものがない
    }
  }
}

/** OCR 向けに画像を整える（回転補正・長辺の上限・PNG 化）。 */
async function prepareImageForOcr(dataBase64: string): Promise<Buffer> {
  const raw = Buffer.from(dataBase64, "base64");
  return sharp(raw, { limitInputPixels: MAX_IMAGE_PIXELS })
    .rotate()
    .resize({ width: 2560, height: 2560, fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer();
}

async function runRecognizeWithTimeout(buffer: Buffer): Promise<OcrEngineResult> {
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
    if (timer) clearTimeout(timer);
  }
}

export const tesseractEngine: OcrEngine = {
  name: "tesseract",
  async recognize(image: OcrImageInput): Promise<OcrEngineResult> {
    const buffer = await prepareImageForOcr(image.dataBase64);
    const job = ocrQueue.then(() => runRecognizeWithTimeout(buffer));
    // キュー自体は前のジョブ失敗で止まらないようにする
    ocrQueue = job.catch(() => undefined);
    return job;
  },
  shutdown(): Promise<void> {
    return resetWorker();
  },
};
