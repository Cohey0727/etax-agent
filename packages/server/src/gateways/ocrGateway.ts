/**
 * ocrGateway.ts — 軽量 OCR エンジン（tesseract.js）への接続（gateways）。
 *
 * 領収書画像からテキストを読み取るだけの境界。読み取ったテキストから
 * 日付・金額などの候補を作る解釈は services/receipts が担う。
 * 日本語の学習データはリポジトリ同梱（assets/tessdata）を使い、
 * 実行時に外部へ取りに行かない。ワーカーの生成は重いため、
 * プロセス内で1つを使い回す。
 */
import { fileURLToPath } from "node:url";
import { createWorker, Worker } from "tesseract.js";

export interface OcrImage {
  mimeType: string;
  dataBase64: string;
}

let workerPromise: Promise<Worker> | null = null;

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    const langPath = fileURLToPath(new URL("../../assets/tessdata", import.meta.url));
    workerPromise = createWorker("jpn", undefined, {
      langPath,
      cacheMethod: "none",
      gzip: true,
    }).catch((e: unknown) => {
      // 生成に失敗したら次回に再試行できるよう保持しない
      workerPromise = null;
      throw e;
    });
  }
  return workerPromise;
}

/** 画像からテキストを読み取る。失敗時は例外（呼び出し側で表現に変換する）。 */
export async function recognizeImageText(image: OcrImage): Promise<string> {
  const worker = await getWorker();
  const { data } = await worker.recognize(Buffer.from(image.dataBase64, "base64"));
  return data.text;
}
