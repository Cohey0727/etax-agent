/**
 * ocrService.test.ts — OCR サービスの HTTP 契約と実 OCR のテスト。
 *
 * tesseract エンジンでサーバーを実際に起動し、同梱フィクスチャ
 * （領収書画像）を HTTP 経由で読み取る。リクエストには node:http を
 * 使う（他テストの global fetch 差し替えに影響されないため）。
 * PaddleOCR ワーカーの実走は Python 環境が要るため、
 * OCR_TEST_PADDLE=1 のときだけ実行する（本番コンテナでの実測が正）。
 */
import { afterAll, describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { request } from "node:http";
import { join } from "node:path";
import { OcrEngine } from "../src/engines/ocrEngine";
import { paddleEngine } from "../src/engines/paddleEngine";
import { tesseractEngine } from "../src/engines/tesseractEngine";
import { createOcrServer } from "../src/server";

const fixtureBase64 = (
  await readFile(join(import.meta.dir, "fixtures", "receipt-ocr.png"))
).toString("base64");

const server = createOcrServer(tesseractEngine, 0);
const port = server.port;

afterAll(() => {
  server.stop(true);
});

interface HttpResult {
  status: number;
  body: Record<string, unknown>;
}

function callHttpOn(
  targetPort: number | undefined,
  method: string,
  path: string,
  jsonBody?: unknown,
): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    const data = jsonBody === undefined ? null : Buffer.from(JSON.stringify(jsonBody));
    const req = request(
      {
        host: "127.0.0.1",
        port: targetPort,
        path,
        method,
        headers: data ? { "Content-Type": "application/json", "Content-Length": data.length } : {},
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          try {
            resolve({
              status: res.statusCode ?? 0,
              body: JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>,
            });
          } catch (e) {
            reject(e);
          }
        });
      },
    );
    req.on("error", reject);
    if (data) req.write(data);
    req.end();
  });
}

function callHttp(method: string, path: string, jsonBody?: unknown): Promise<HttpResult> {
  return callHttpOn(port, method, path, jsonBody);
}

describe("OCR サービス（tesseract エンジン）", () => {
  test("GET /health がエンジン名を返す", async () => {
    const res = await callHttp("GET", "/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.engine).toBe("tesseract");
  });

  test("POST /ocr が領収書画像のテキストと信頼度を返す（実 OCR・同梱データ）", async () => {
    const res = await callHttp("POST", "/ocr", {
      imageBase64: fixtureBase64,
      mimeType: "image/png",
    });
    expect(res.status).toBe(200);
    expect(res.body.engine).toBe("tesseract");
    expect(String(res.body.text)).toContain("テスト商店");
    expect(String(res.body.text)).toContain("3,480");
    expect(Number(res.body.confidence)).toBeGreaterThanOrEqual(50);
  }, 60_000);

  test("POST /ocr は入力不備を 400 で返す", async () => {
    const noBody = await callHttp("POST", "/ocr", { mimeType: "image/png" });
    expect(noBody.status).toBe(400);
    const nullBody = await callHttp("POST", "/ocr", null);
    expect(nullBody.status).toBe(400);
    const arrayBody = await callHttp("POST", "/ocr", []);
    expect(arrayBody.status).toBe(400);
    const badMime = await callHttp("POST", "/ocr", {
      imageBase64: fixtureBase64,
      mimeType: "text/plain",
    });
    expect(badMime.status).toBe(400);
    const badBase64 = await callHttp("POST", "/ocr", {
      imageBase64: "%%%not-base64%%%",
      mimeType: "image/png",
    });
    expect(badBase64.status).toBe(400);
    const mismatchMagic = await callHttp("POST", "/ocr", {
      imageBase64: fixtureBase64,
      mimeType: "image/jpeg",
    });
    expect(mismatchMagic.status).toBe(400);
  });

  test("POST /ocr は同時処理上限を超えると 503 を返し、内部エラー詳細を露出しない", async () => {
    let releaseFirst = () => {};
    const firstStarted = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let unblock = () => {};
    const gate = new Promise<void>((resolve) => {
      unblock = resolve;
    });
    const slowEngine: OcrEngine = {
      name: "slow-test",
      async recognize() {
        releaseFirst();
        await gate;
        throw new Error("internal secret stack trace");
      },
    };
    const busyServer = createOcrServer(slowEngine, 0, { maxInFlight: 1 });
    try {
      const firstReq = callHttpOn(busyServer.port, "POST", "/ocr", {
        imageBase64: fixtureBase64,
        mimeType: "image/png",
      });
      await firstStarted;
      const secondRes = await callHttpOn(busyServer.port, "POST", "/ocr", {
        imageBase64: fixtureBase64,
        mimeType: "image/png",
      });
      expect(secondRes.status).toBe(503);
      unblock();
      const firstRes = await firstReq;
      expect(firstRes.status).toBe(500);
      expect(String(firstRes.body.error)).not.toContain("secret");
    } finally {
      busyServer.stop(true);
    }
  });

  test("isReady() が false のエンジンでは GET /health が 503 を返す", async () => {
    const unreadyEngine: OcrEngine = {
      name: "unready",
      isReady: () => false,
      recognize: async () => ({ text: "", confidence: 0 }),
    };
    const unreadyServer = createOcrServer(unreadyEngine, 0);
    try {
      const res = await callHttpOn(unreadyServer.port, "GET", "/health");
      expect(res.status).toBe(503);
      expect(res.body).toEqual({ ok: false, ready: false, engine: "unready" });
    } finally {
      unreadyServer.stop(true);
    }
  });

  test("未知のパスは 404", async () => {
    const res = await callHttp("GET", "/nope");
    expect(res.status).toBe(404);
  });
});

describe.skipIf(process.env.OCR_TEST_PADDLE !== "1")("OCR サービス（PaddleOCR ワーカー）", () => {
  test("PaddleOCR が領収書画像を読み取る（実ワーカー・実モデル）", async () => {
    const result = await paddleEngine.recognize({
      mimeType: "image/png",
      dataBase64: fixtureBase64,
    });
    expect(result.text).toContain("テスト商店");
    expect(result.confidence).toBeGreaterThanOrEqual(50);
  }, 300_000);
});
