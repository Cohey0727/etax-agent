/**
 * contractParity.test.ts — REST API・OpenAPI・MCP の契約一貫性の単体検証（DB不要）。
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { apiKeyRestDenialReason } from "../src/usecases/authSession";

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://etax:etax@127.0.0.1:5432/etaxagent_test";
process.env.ETAX_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
delete process.env.ETAX_AUTH_MODE;

type AppFetch = (req: Request) => Promise<Response>;
let appFetch: AppFetch;

beforeAll(async () => {
  const mod = await import("../src/index");
  appFetch = mod.default.fetch as AppFetch;
});

describe("REST と MCP のリクエスト制限・権限境界の一貫性", () => {
  test("/mcp も /api/* と同様にボディ上限（25MB）を超えるリクエストを 413 で拒否する", async () => {
    const big = JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "health", arguments: { pad: "a".repeat(26 * 1024 * 1024) } },
    });
    const res = await appFetch(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: big,
      }),
    );
    expect(res.status).toBe(413);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toContain("25MB");
  });

  test("APIキーのスコープが REST API（/api/*）でも MCP と同じ権限境界を強制する", () => {
    // 範囲未指定（null / undefined）は読み取りも含めて全拒否
    expect(apiKeyRestDenialReason(null, "GET", "/api/transactions")).toContain("スコープ");
    expect(apiKeyRestDenialReason(undefined, "POST", "/api/calc/aggregate")).toContain("スコープ");

    // read スコープは GET と読み取り系 POST（計算・出力・接続テスト）のみ許可
    expect(apiKeyRestDenialReason("read", "GET", "/api/transactions")).toBeNull();
    expect(apiKeyRestDenialReason("read", "POST", "/api/calc/aggregate")).toBeNull();
    expect(apiKeyRestDenialReason("read", "POST", "/api/etax/export-xtx")).toBeNull();
    expect(apiKeyRestDenialReason("read", "POST", "/api/settings/agent/test")).toBeNull();

    // read スコープは書き込み系 POST / PUT / DELETE を拒否
    expect(apiKeyRestDenialReason("read", "POST", "/api/transactions")).toContain("読み取り専用");
    expect(apiKeyRestDenialReason("read", "PUT", "/api/transactions/1")).toContain("読み取り専用");
    expect(apiKeyRestDenialReason("read", "DELETE", "/api/transactions/1")).toContain("読み取り専用");
    expect(apiKeyRestDenialReason("read", "POST", "/api/invoices")).toContain("読み取り専用");
    expect(apiKeyRestDenialReason("read", "POST", "/api/billing/checkout")).toContain("読み取り専用");
    expect(apiKeyRestDenialReason("read", "POST", "/api/agent/chat")).toContain("読み取り専用");

    // write スコープは書き込み操作も許可
    expect(apiKeyRestDenialReason("write", "POST", "/api/transactions")).toBeNull();
    expect(apiKeyRestDenialReason("write", "DELETE", "/api/invoices/1")).toBeNull();
  });
});
