/**
 * index.ts — OCR サービスのエントリーポイント。
 *
 * 環境変数:
 *   OCR_PORT    待受ポート（既定 8371）
 *   OCR_ENGINE  使用エンジン: paddle（既定）| tesseract
 *
 * 本番（compose）では別コンテナとして起動し、backend（packages/server）が
 * 内部ネットワーク経由で呼ぶ。公開ポートには出さない。
 */
import { OcrEngine } from "./engines/ocrEngine";
import { paddleEngine } from "./engines/paddleEngine";
import { tesseractEngine } from "./engines/tesseractEngine";
import { createOcrServer } from "./server";

function selectEngine(): OcrEngine {
  const name = process.env.OCR_ENGINE || "paddle";
  if (name === "paddle") return paddleEngine;
  if (name === "tesseract") return tesseractEngine;
  throw new Error(`未知の OCR_ENGINE です: ${name}（paddle | tesseract）`);
}

const port = Number(process.env.OCR_PORT || 8371);
const engine = selectEngine();
createOcrServer(engine, port);
console.log(`OCR サービスを起動しました: port=${port} engine=${engine.name}`);
if (engine.warmup) {
  const startedAt = Date.now();
  void engine.warmup().then(() => {
    console.log(`OCR エンジンのウォームアップが完了しました: ${Date.now() - startedAt}ms`);
  });
}
