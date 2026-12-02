/**
 * mcpScope.test.ts — MCP の権限境界（API キーのスコープ）の検証。
 *
 * docs/architecture.md「MCP の権限境界」:
 *   - 読み取り専用（read）のキーでは書き込みツールを実行できない
 *   - 範囲未指定（スコープ導入前のキー）では操作を許可しない
 *   - 一覧（tools/list）もスコープに従う
 *   - ツール分類（mcpAccess）が全ツールを漏れなく覆う
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createTestDb } from "./testDb";
import { createApiKey, createSession, createUser } from "../src/repositories/userRepository";
import { apiKeysTable } from "../src/repositories/schema";
import { MCP_READ_TOOLS, MCP_WRITE_TOOLS } from "../src/services/mcp/mcpAccess";
import { MCP_TOOLS } from "../src/services/mcp/mcpTools";

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://etax:etax@127.0.0.1:5432/etaxagent_test";
process.env.DATABASE_URL = testDatabaseUrl;
process.env.ETAX_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

type AppFetch = (req: Request) => Promise<Response>;
let appFetch: AppFetch;

beforeAll(async () => {
  process.env.ETAX_AUTH_MODE = "required";
  const mod = await import("../src/index");
  appFetch = mod.default.fetch as AppFetch;
  await createTestDb();
});

afterAll(() => {
  delete process.env.ETAX_AUTH_MODE;
});

interface McpResponse {
  status: number;
  body: {
    result?: {
      tools?: { name: string }[];
      content?: { type: string; text: string }[];
      isError?: boolean;
    };
  };
}

async function mcp(
  method: string,
  params: Record<string, unknown>,
  key: string,
): Promise<McpResponse> {
  const res = await appFetch(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  const body = (await res.json().catch(() => ({}))) as McpResponse["body"];
  return { status: res.status, body };
}

const TRANSACTION_ARGS = {
  date: "2026-04-01",
  description: "スコープ検証の売上",
  amount: 11000,
  account: "普通預金",
  category: "売上高",
  income_type: "business",
  tax_category: "taxable_10",
  fiscal_year: 2026,
};

describe("MCP の権限境界（API キーのスコープ）", () => {
  test("ツール分類が全ツールを漏れなく覆い、重ならない", () => {
    const names = MCP_TOOLS.map((tool) => tool.name);
    for (const name of names) {
      expect(MCP_READ_TOOLS.has(name) !== MCP_WRITE_TOOLS.has(name), name).toBe(true);
    }
    expect(MCP_READ_TOOLS.size + MCP_WRITE_TOOLS.size).toBe(names.length);
  });

  test("read キーは読み取りだけでき、書き込みは拒否されデータも変わらない", async () => {
    const db = await createTestDb();
    const user = await createUser(db, "mcp-scope-read@example.com", "password-123");
    const { key } = await createApiKey(db, user.id, "read-only", null, "read");

    const list = await mcp("tools/list", {}, key);
    const names = (list.body.result?.tools ?? []).map((t) => t.name);
    expect(names).toContain("list_transactions");
    expect(names).not.toContain("add_transaction");
    expect(names.length).toBe(MCP_READ_TOOLS.size);

    const read = await mcp("tools/call", { name: "list_transactions", arguments: {} }, key);
    expect(read.body.result?.isError).toBeUndefined();

    const write = await mcp(
      "tools/call",
      { name: "add_transaction", arguments: TRANSACTION_ARGS },
      key,
    );
    expect(write.body.result?.isError).toBe(true);
    expect(write.body.result?.content?.[0]?.text ?? "").toContain("読み取り専用");

    // 拒否された書き込みが実際には保存されていないこと
    const after = await mcp("tools/call", { name: "list_transactions", arguments: {} }, key);
    const listed = JSON.parse(after.body.result?.content?.[0]?.text ?? "{}") as {
      count?: number;
    };
    expect(listed.count).toBe(0);
  });

  test("write キーは読み書きできる", async () => {
    const db = await createTestDb();
    const user = await createUser(db, "mcp-scope-write@example.com", "password-123");
    const { key } = await createApiKey(db, user.id, "full", null, "write");

    const list = await mcp("tools/list", {}, key);
    expect(list.body.result?.tools?.length).toBe(MCP_TOOLS.length);

    const write = await mcp(
      "tools/call",
      { name: "add_transaction", arguments: TRANSACTION_ARGS },
      key,
    );
    expect(write.body.result?.isError).toBeUndefined();
  });

  test("範囲未指定（スコープ導入前）のキーでは操作を許可しない", async () => {
    const db = await createTestDb();
    const user = await createUser(db, "mcp-scope-legacy@example.com", "password-123");
    const { row, key } = await createApiKey(db, user.id, "legacy");
    await db.update(apiKeysTable).set({ scope: null }).where(eq(apiKeysTable.id, row.id));

    const list = await mcp("tools/list", {}, key);
    expect(list.body.result?.tools ?? []).toEqual([]);

    const call = await mcp("tools/call", { name: "list_transactions", arguments: {} }, key);
    expect(call.body.result?.isError).toBe(true);
    expect(call.body.result?.content?.[0]?.text ?? "").toContain("スコープ");
  });

  test("発行 API でスコープを指定でき、未指定は write になる", async () => {
    const db = await createTestDb();
    const user = await createUser(db, "mcp-scope-issue@example.com", "password-123");
    const session = await createSession(db, user.id);
    const headers = { Authorization: `Bearer ${session}`, "Content-Type": "application/json" };

    const readRes = await appFetch(
      new Request("http://localhost/api/auth/api-keys", {
        method: "POST",
        headers,
        body: JSON.stringify({ name: "ro", scope: "read" }),
      }),
    );
    expect(readRes.status).toBe(200);
    const readBody = (await readRes.json()) as { scope: string };
    expect(readBody.scope).toBe("read");

    const defaultRes = await appFetch(
      new Request("http://localhost/api/auth/api-keys", {
        method: "POST",
        headers,
        body: JSON.stringify({ name: "defaulted" }),
      }),
    );
    expect(defaultRes.status).toBe(200);
    const defaultBody = (await defaultRes.json()) as { scope: string };
    expect(defaultBody.scope).toBe("write");
  });
});
