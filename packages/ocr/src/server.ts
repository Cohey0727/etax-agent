/**
 * server.ts — OCR サービスの HTTP サーバー（Bun.serve）。
 *
 * エンドポイント:
 *   GET  /health  疎通確認（使用中エンジン名を返す）
 *   POST /ocr     { imageBase64, mimeType } → { text, confidence, engine }
 *
 * このサービスは compose の内部ネットワークだけから呼ばれる前提で、
 * 認証は持たない（公開ポートには出さない）。入力の形式検査はここで行い、
 * 画像の意味（領収書かどうか等）は判定しない。
 */
import { OcrEngine } from "./engines/ocrEngine";

/** 受け付ける画像データの上限（保存側の上限 25MB と揃える）。 */
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
/** HTTP リクエストボディの上限（25MB の Base64 + JSON エンベロープ分）。 */
const MAX_REQUEST_BODY_BYTES = 36 * 1024 * 1024;
/** 同時受け付け（実行中＋待機）の上限。キュー肥大化による OOM を防ぐ。 */
const DEFAULT_MAX_IN_FLIGHT = 8;

const supportedMimeTypes: ReadonlySet<string> = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

const base64Pattern = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

function matchesImageMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  if (mimeType === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (mimeType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/gif") {
    return (
      bytes.length >= 6 &&
      bytes[0] === 0x47 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x38 &&
      (bytes[4] === 0x37 || bytes[4] === 0x39) &&
      bytes[5] === 0x61
    );
  }
  if (mimeType === "image/webp") {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export interface CreateOcrServerOptions {
  /** 同時受け付け（実行中＋待機）の上限。省略時は 8。 */
  maxInFlight?: number;
}

/** OCR サーバーを起動する。port 0 の場合は空きポートを使う（テスト用）。 */
export function createOcrServer(
  engine: OcrEngine,
  port: number,
  options: CreateOcrServerOptions = {},
) {
  const maxInFlight = options.maxInFlight ?? DEFAULT_MAX_IN_FLIGHT;
  let inFlight = 0;

  async function handleOcr(req: Request): Promise<Response> {
    let parsed: unknown;
    try {
      parsed = await req.json();
    } catch {
      return jsonResponse({ error: "リクエストボディが JSON ではありません" }, 400);
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return jsonResponse(
        { error: "リクエストボディは JSON オブジェクトである必要があります" },
        400,
      );
    }
    const { imageBase64, mimeType } = parsed as { imageBase64?: unknown; mimeType?: unknown };
    if (typeof imageBase64 !== "string" || imageBase64.length === 0) {
      return jsonResponse({ error: "imageBase64 が必要です" }, 400);
    }
    if (typeof mimeType !== "string" || !supportedMimeTypes.has(mimeType)) {
      return jsonResponse({ error: "対応していない画像形式です" }, 400);
    }
    const normalizedBase64 = imageBase64.replace(/\s+/g, "");
    // Base64 の概算サイズで上限を先に弾く（デコード後の実測も行う）。
    if (
      normalizedBase64.length === 0 ||
      normalizedBase64.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 4
    ) {
      return jsonResponse({ error: "画像データが空か、上限を超えています" }, 400);
    }
    if (!base64Pattern.test(normalizedBase64)) {
      return jsonResponse({ error: "imageBase64 が不正です" }, 400);
    }
    const decoded = Buffer.from(normalizedBase64, "base64");
    if (decoded.length === 0 || decoded.length > MAX_IMAGE_BYTES) {
      return jsonResponse({ error: "画像データが空か、上限を超えています" }, 400);
    }
    if (!matchesImageMagicBytes(decoded, mimeType)) {
      return jsonResponse({ error: "画像データと形式が一致しません" }, 400);
    }
    if (inFlight >= maxInFlight) {
      return jsonResponse(
        { error: "OCR 処理が混み合っています。しばらく待ってから再度お試しください" },
        503,
      );
    }
    inFlight += 1;
    try {
      const result = await engine.recognize({ mimeType, dataBase64: normalizedBase64 });
      return jsonResponse({
        text: result.text,
        confidence: result.confidence,
        engine: engine.name,
      });
    } catch (e) {
      console.error("[ocr] 読み取りエラー:", e instanceof Error ? e.message : String(e));
      return jsonResponse({ error: "OCR の処理に失敗しました" }, 500);
    } finally {
      inFlight -= 1;
    }
  }

  return Bun.serve({
    port,
    hostname: "0.0.0.0",
    // PaddleOCR の推論や待機が Bun 既定の 10 秒を超えるため上限まで引き上げる。
    idleTimeout: 255,
    maxRequestBodySize: MAX_REQUEST_BODY_BYTES,
    async fetch(req) {
      const url = new URL(req.url);
      if (req.method === "GET" && url.pathname === "/health") {
        const ready = engine.isReady ? engine.isReady() : true;
        return jsonResponse({ ok: ready, ready, engine: engine.name }, ready ? 200 : 503);
      }
      if (req.method === "POST" && url.pathname === "/ocr") {
        return handleOcr(req);
      }
      return jsonResponse({ error: "not found" }, 404);
    },
  });
}
