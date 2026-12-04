/**
 * paddleEngine.ts — PaddleOCR ワーカー（Python）による OCR エンジン（engines）。
 *
 * PP-OCRv6 small（日本語）の推論は Python エコシステムにしか提供がない
 * ため、OCR コンテナの中だけで Python ワーカーを子プロセスとして起動し、
 * 標準入出力の JSON Lines で通信する（例外の理由とベンチマークは
 * docs/gaps.md の G20 を参照）。ワーカーは単一で、ジョブは直列化する。
 * 初回はモデルのダウンロードと読み込みで時間がかかるため、起動待ちには
 * 長めの上限を設ける。ワーカーが落ちた場合は破棄し、次のジョブで
 * 再起動する（このジョブ自体は失敗として呼び出し側へ返す）。
 */
import { fileURLToPath } from "node:url";
import { OcrEngine, OcrEngineResult, OcrImageInput } from "./ocrEngine";

/** ワーカー起動（モデル取得・読み込み）の上限。 */
const WORKER_START_TIMEOUT_MS = 300_000;
/** 1 回の OCR 実行の上限。 */
const OCR_JOB_TIMEOUT_MS = 120_000;

type WorkerProc = Bun.Subprocess<"pipe", "pipe", "inherit">;

interface PendingJob {
  resolve: (result: OcrEngineResult) => void;
  reject: (error: Error) => void;
}

let proc: WorkerProc | null = null;
let readyPromise: Promise<void> | null = null;
let readyResolve: (() => void) | null = null;
let readyReject: ((error: Error) => void) | null = null;
let nextId = 1;
const pending = new Map<number, PendingJob>();
let jobQueue: Promise<unknown> = Promise.resolve();

function workerScriptPath(): string {
  return fileURLToPath(new URL("../../worker/paddle_worker.py", import.meta.url));
}

function failAllPending(error: Error): void {
  for (const job of pending.values()) job.reject(error);
  pending.clear();
}

function handleLine(line: string): void {
  let message: { ready?: boolean; id?: number; text?: string; confidence?: number; error?: string };
  try {
    message = JSON.parse(line) as typeof message;
  } catch {
    return; // ワーカーの標準出力に出た JSON でない行は無視する
  }
  if (message.ready) {
    readyResolve?.();
    readyResolve = null;
    readyReject = null;
    return;
  }
  if (typeof message.id !== "number") return;
  const job = pending.get(message.id);
  if (!job) return;
  pending.delete(message.id);
  if (message.error) {
    job.reject(new Error(`OCR ワーカーがエラーを返しました: ${message.error}`));
  } else {
    job.resolve({ text: message.text ?? "", confidence: message.confidence ?? 0 });
  }
}

async function pumpStdout(stream: ReadableStream<Uint8Array>): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index = buffer.indexOf("\n");
    while (index >= 0) {
      handleLine(buffer.slice(0, index));
      buffer = buffer.slice(index + 1);
      index = buffer.indexOf("\n");
    }
  }
}

function ensureWorker(): Promise<void> {
  if (proc && readyPromise) return readyPromise;
  const python = process.env.OCR_WORKER_PYTHON || "python3";
  const spawned = Bun.spawn<"pipe", "pipe", "inherit">([python, workerScriptPath()], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "inherit",
    env: { ...process.env, FLAGS_use_mkldnn: "0" },
  });
  proc = spawned;
  readyPromise = new Promise<void>((resolve, reject) => {
    readyResolve = resolve;
    readyReject = reject;
  });
  void pumpStdout(spawned.stdout).catch(() => undefined);
  void spawned.exited.then((code) => {
    const error = new Error(`OCR ワーカーが終了しました (exit ${code})`);
    if (proc === spawned) {
      proc = null;
      readyPromise = null;
      readyResolve = null;
      readyReject?.(error);
      readyReject = null;
    }
    failAllPending(error);
  });
  return readyPromise;
}

function stopWorker(): void {
  if (proc) {
    try {
      proc.kill();
    } catch {
      // すでに終了している場合は何もしない
    }
    proc = null;
    readyPromise = null;
    readyResolve = null;
    readyReject = null;
  }
}

async function runJob(image: OcrImageInput): Promise<OcrEngineResult> {
  const ready = ensureWorker();
  let startTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      ready,
      new Promise<never>((_, reject) => {
        startTimer = setTimeout(
          () => reject(new Error("OCR ワーカーの起動が制限時間を超えました")),
          WORKER_START_TIMEOUT_MS,
        );
      }),
    ]);
  } catch (e) {
    stopWorker();
    throw e;
  } finally {
    if (startTimer) clearTimeout(startTimer);
  }
  const current = proc;
  if (!current) throw new Error("OCR ワーカーが起動していません");
  const id = nextId++;
  const result = new Promise<OcrEngineResult>((resolve, reject) => {
    pending.set(id, { resolve, reject });
  });
  current.stdin.write(`${JSON.stringify({ id, imageBase64: image.dataBase64 })}\n`);
  await current.stdin.flush();
  let jobTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      result,
      new Promise<never>((_, reject) => {
        jobTimer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`OCR が制限時間（${OCR_JOB_TIMEOUT_MS / 1000}秒）を超えました`));
        }, OCR_JOB_TIMEOUT_MS);
      }),
    ]);
  } catch (e) {
    // タイムアウト時はワーカーの状態が不明なため、次回用に再起動する。
    stopWorker();
    throw e;
  } finally {
    if (jobTimer) clearTimeout(jobTimer);
  }
}

/** ウォームアップ用の白紙画像（64x64 PNG）。 */
const WARMUP_IMAGE_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAYElEQVR4nO3PQQ0AIBDAMMC/50MEj4ZkVbDtmVk/OzrgVQNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgPaBXKqA31N0fbGAAAAAElFTkSuQmCC";

export const paddleEngine: OcrEngine = {
  name: "paddle",
  recognize(image: OcrImageInput): Promise<OcrEngineResult> {
    const job = jobQueue.then(() => runJob(image));
    // キュー自体は前のジョブ失敗で止まらないようにする
    jobQueue = job.catch(() => undefined);
    return job;
  },
  async warmup(): Promise<void> {
    // 起動直後にワーカーとモデルを読み込ませ、初回リクエストを速くする。
    try {
      await paddleEngine.recognize({ mimeType: "image/png", dataBase64: WARMUP_IMAGE_BASE64 });
    } catch {
      // ウォームアップの失敗は致命的ではない（初回リクエストで再試行される）
    }
  },
};
