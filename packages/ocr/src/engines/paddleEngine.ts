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
/** SIGTERM 後に SIGKILL へエスカレーションする猶予時間。 */
const WORKER_KILL_GRACE_MS = 2_000;

type WorkerProc = Bun.Subprocess<"pipe", "pipe", "inherit">;

interface PendingJob {
  resolve: (result: OcrEngineResult) => void;
  reject: (error: Error) => void;
}

interface WorkerInstance {
  proc: WorkerProc;
  readyPromise: Promise<void>;
  readyResolve: (() => void) | null;
  readyReject: ((error: Error) => void) | null;
  pending: Map<number, PendingJob>;
  exited: boolean;
}

let activeWorker: WorkerInstance | null = null;
let nextId = 1;
let jobQueue: Promise<unknown> = Promise.resolve();

function workerScriptPath(): string {
  return fileURLToPath(new URL("../../worker/paddle_worker.py", import.meta.url));
}

function failInstancePending(instance: WorkerInstance, error: Error): void {
  for (const job of instance.pending.values()) job.reject(error);
  instance.pending.clear();
}

function handleLine(instance: WorkerInstance, line: string): void {
  let message: { ready?: boolean; id?: number; text?: string; confidence?: number; error?: string };
  try {
    message = JSON.parse(line) as typeof message;
  } catch {
    return; // ワーカーの標準出力に出た JSON でない行は無視する
  }
  if (message.ready) {
    instance.readyResolve?.();
    instance.readyResolve = null;
    instance.readyReject = null;
    return;
  }
  if (typeof message.id !== "number") return;
  const job = instance.pending.get(message.id);
  if (!job) return;
  instance.pending.delete(message.id);
  if (message.error) {
    job.reject(new Error(`OCR ワーカーがエラーを返しました: ${message.error}`));
  } else {
    job.resolve({ text: message.text ?? "", confidence: message.confidence ?? 0 });
  }
}

async function pumpStdout(
  instance: WorkerInstance,
  stream: ReadableStream<Uint8Array>,
): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index = buffer.indexOf("\n");
    while (index >= 0) {
      handleLine(instance, buffer.slice(0, index));
      buffer = buffer.slice(index + 1);
      index = buffer.indexOf("\n");
    }
  }
}

function ensureWorker(): WorkerInstance {
  if (activeWorker) return activeWorker;
  const python = process.env.OCR_WORKER_PYTHON || "python3";
  const spawned = Bun.spawn<"pipe", "pipe", "inherit">([python, workerScriptPath()], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "inherit",
    env: { ...process.env, FLAGS_use_mkldnn: "0" },
  });
  let readyResolve: (() => void) | null = null;
  let readyReject: ((error: Error) => void) | null = null;
  const readyPromise = new Promise<void>((resolve, reject) => {
    readyResolve = resolve;
    readyReject = reject;
  });
  const instance: WorkerInstance = {
    proc: spawned,
    readyPromise,
    readyResolve,
    readyReject,
    pending: new Map<number, PendingJob>(),
    exited: false,
  };
  activeWorker = instance;
  void pumpStdout(instance, spawned.stdout).catch(() => undefined);
  void spawned.exited.then((code) => {
    instance.exited = true;
    const error = new Error(`OCR ワーカーが終了しました (exit ${code})`);
    if (activeWorker === instance) {
      activeWorker = null;
    }
    instance.readyResolve = null;
    instance.readyReject?.(error);
    instance.readyReject = null;
    failInstancePending(instance, error);
  });
  return instance;
}

let warmedUp = false;

function stopWorker(target?: WorkerInstance): Promise<void> {
  const instance = target ?? activeWorker;
  if (!instance) return Promise.resolve();
  if (activeWorker === instance) {
    activeWorker = null;
  }
  const error = new Error("OCR ワーカーを停止しました");
  instance.readyResolve = null;
  instance.readyReject?.(error);
  instance.readyReject = null;
  failInstancePending(instance, error);
  if (instance.exited) return Promise.resolve();
  try {
    instance.proc.kill("SIGTERM");
  } catch {
    return Promise.resolve();
  }
  let exitTimer: ReturnType<typeof setTimeout> | undefined;
  const killTimer = setTimeout(() => {
    if (!instance.exited) {
      try {
        instance.proc.kill("SIGKILL");
      } catch {
        // すでに終了している場合は何もしない
      }
    }
  }, WORKER_KILL_GRACE_MS);
  killTimer.unref();
  return Promise.race([
    instance.proc.exited.then(() => undefined).catch(() => undefined),
    new Promise<void>((resolve) => {
      exitTimer = setTimeout(resolve, WORKER_KILL_GRACE_MS + 500);
      exitTimer.unref();
    }),
  ]).finally(() => {
    clearTimeout(killTimer);
    if (exitTimer) clearTimeout(exitTimer);
  });
}

async function runJob(image: OcrImageInput): Promise<OcrEngineResult> {
  const instance = ensureWorker();
  let startTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      instance.readyPromise,
      new Promise<never>((_, reject) => {
        startTimer = setTimeout(
          () => reject(new Error("OCR ワーカーの起動が制限時間を超えました")),
          WORKER_START_TIMEOUT_MS,
        );
      }),
    ]);
  } catch (e) {
    void stopWorker(instance);
    throw e;
  } finally {
    if (startTimer) clearTimeout(startTimer);
  }
  if (instance.exited || activeWorker !== instance) {
    throw new Error("OCR ワーカーが起動していません");
  }
  const id = nextId++;
  const result = new Promise<OcrEngineResult>((resolve, reject) => {
    instance.pending.set(id, { resolve, reject });
  });
  let jobTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    await instance.proc.stdin.write(`${JSON.stringify({ id, imageBase64: image.dataBase64 })}\n`);
    await instance.proc.stdin.flush();
    return await Promise.race([
      result,
      new Promise<never>((_, reject) => {
        jobTimer = setTimeout(() => {
          instance.pending.delete(id);
          reject(new Error(`OCR が制限時間（${OCR_JOB_TIMEOUT_MS / 1000}秒）を超えました`));
        }, OCR_JOB_TIMEOUT_MS);
      }),
    ]);
  } catch (e) {
    instance.pending.delete(id);
    // 送信失敗・タイムアウト時はワーカーの状態が不明なため、次回用に再起動する。
    void stopWorker(instance);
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
    await paddleEngine.recognize({ mimeType: "image/png", dataBase64: WARMUP_IMAGE_BASE64 });
    warmedUp = true;
  },
  isReady(): boolean {
    return warmedUp && activeWorker !== null && !activeWorker.exited;
  },
  shutdown(): Promise<void> {
    warmedUp = false;
    return stopWorker();
  },
};
