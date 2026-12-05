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
import { createOcrServer } from "./server";

async function selectEngine(): Promise<OcrEngine> {
  const name = process.env.OCR_ENGINE || "paddle";
  if (name === "paddle") {
    const { paddleEngine } = await import("./engines/paddleEngine");
    return paddleEngine;
  }
  if (name === "tesseract") {
    const { tesseractEngine } = await import("./engines/tesseractEngine");
    return tesseractEngine;
  }
  throw new Error(`未知の OCR_ENGINE です: ${name}（paddle | tesseract）`);
}

function parsePort(raw: string | undefined): number {
  const port = Number(raw || 8371);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`OCR_PORT が不正です: ${String(raw)}（0〜65535 の整数）`);
  }
  return port;
}

const port = parsePort(process.env.OCR_PORT);
const engine = await selectEngine();
const server = createOcrServer(engine, port);
console.log(`OCR サービスを起動しました: port=${server.port} engine=${engine.name}`);
if (engine.warmup) {
  const startedAt = Date.now();
  void engine
    .warmup()
    .then(() => {
      console.log(`OCR エンジンのウォームアップが完了しました: ${Date.now() - startedAt}ms`);
    })
    .catch((error: unknown) => {
      console.error(
        "[ocr] ウォームアップエラー:",
        error instanceof Error ? error.message : String(error),
      );
    });
}

/** 終了処理がこの時間を超えたら強制終了する。 */
const SHUTDOWN_FORCE_EXIT_MS = 8_000;

let shuttingDown = false;
function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`OCR サービスを終了します (${signal})`);
  const forceExit = setTimeout(() => {
    console.error("[ocr] 終了処理が制限時間を超えたため強制終了します");
    process.exit(1);
  }, SHUTDOWN_FORCE_EXIT_MS);
  forceExit.unref();
  void Promise.resolve(server.stop(false))
    .catch(() => undefined)
    .then(() => Promise.resolve(engine.shutdown?.()).catch(() => undefined))
    .finally(() => {
      clearTimeout(forceExit);
      process.exit(0);
    });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
