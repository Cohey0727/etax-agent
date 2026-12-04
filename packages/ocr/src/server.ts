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

const SUPPORTED_MIME_TYPES: ReadonlySet<string> = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function handleOcr(engine: OcrEngine, req: Request): Promise<Response> {
  let body: { imageBase64?: unknown; mimeType?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return jsonResponse({ error: "リクエストボディが JSON ではありません" }, 400);
  }
  const { imageBase64, mimeType } = body;
  if (typeof imageBase64 !== "string" || imageBase64.length === 0) {
    return jsonResponse({ error: "imageBase64 が必要です" }, 400);
  }
  if (typeof mimeType !== "string" || !SUPPORTED_MIME_TYPES.has(mimeType)) {
    return jsonResponse({ error: `対応していない画像形式です: ${String(mimeType)}` }, 400);
  }
  // Base64 の概算サイズで上限を先に弾く（デコード後の実測も行う）。
  if (imageBase64.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 4) {
    return jsonResponse({ error: "画像データが上限を超えています" }, 400);
  }
  let decoded: Buffer;
  try {
    decoded = Buffer.from(imageBase64, "base64");
  } catch {
    return jsonResponse({ error: "imageBase64 が不正です" }, 400);
  }
  if (decoded.length === 0 || decoded.length > MAX_IMAGE_BYTES) {
    return jsonResponse({ error: "画像データが空か、上限を超えています" }, 400);
  }
  try {
    const result = await engine.recognize({ mimeType, dataBase64: imageBase64 });
    return jsonResponse({ text: result.text, confidence: result.confidence, engine: engine.name });
  } catch (e) {
    return jsonResponse(
      { error: `OCR に失敗しました: ${e instanceof Error ? e.message : String(e)}` },
      500,
    );
  }
}

/** OCR サーバーを起動する。port 0 の場合は空きポートを使う（テスト用）。 */
export function createOcrServer(engine: OcrEngine, port: number) {
  return Bun.serve({
    port,
    hostname: "0.0.0.0",
    async fetch(req) {
      const url = new URL(req.url);
      if (req.method === "GET" && url.pathname === "/health") {
        return jsonResponse({ ok: true, engine: engine.name });
      }
      if (req.method === "POST" && url.pathname === "/ocr") {
        return handleOcr(engine, req);
      }
      return jsonResponse({ error: "not found" }, 404);
    },
  });
}
