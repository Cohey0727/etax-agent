/**
 * initialApiKey.test.ts — 初回 API キー（サインアップ時の自動発行と初回到達時の提示）の検証。
 *
 * MCP ファーストの前提として、サインアップが完了した時点で接続用の API キーが
 * 発行済みでなければならない。平文は発行した応答でだけ返り、提示は一度きり。
 * 実 DB（テスト専用 PostgreSQL）と実アプリで、次を確認する:
 *   - メール確認の完了（SaaS のサインアップ完了点）で発行され、キーが認証に使える
 *   - 登録だけ（確認前）では発行されない
 *   - マジックリンクの新規登録で発行され、再ログインでは発行されない
 *   - 匿名利用の開始で発行される
 *   - 通常のパスワードログインでは発行されない
 *   - claim（初回到達時の提示）は一度きりで、有効なキー保有済みなら二重発行しない
 *   - claim は API キー認証では行えない（403）
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTestDb } from "./testDb";
import {
  createApiKey,
  createEmailVerificationToken,
  createMagicLinkToken,
  createSession,
  createUser,
  getUserByEmail,
  getUserById,
  listApiKeyRows,
  resolveApiKeyUserId,
} from "../src/repositories/userRepository";
import { INITIAL_API_KEY_NAME } from "../src/services/auth/initialApiKey";

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://etax:etax@127.0.0.1:5432/etaxagent_test";
process.env.DATABASE_URL = testDatabaseUrl;
process.env.ETAX_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
process.env.ETAX_PUBLIC_URL = "http://localhost";

type AppFetch = (req: Request) => Promise<Response>;
let appFetch: AppFetch;

beforeAll(async () => {
  process.env.ETAX_DATA_DIR = await mkdtemp(join(tmpdir(), "etax-initial-key-data-"));
  process.env.ETAX_AUTH_MODE = "required";
  const mod = await import("../src/index");
  appFetch = mod.default.fetch as AppFetch;
  await createTestDb();
});

interface SessionResponse {
  user?: { id: number; email: string };
  token?: string;
  verification_required?: boolean;
  initial_api_key?: string;
}

function postJson(path: string, body: unknown, token?: string): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  return appFetch(
    new Request(`http://localhost${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
}

describe("サインアップ完了時の自動発行（HTTP）", () => {
  test("メール確認の完了で発行され、キーが MCP 認証に使える", async () => {
    const db = await createTestDb();
    const registerRes = await postJson("/api/auth/register", {
      email: "new@example.com",
      password: "password-123",
    });
    expect(registerRes.status).toBe(200);
    const registered = (await registerRes.json()) as SessionResponse;
    // SaaS 運用では登録だけではセッションもキーも出ない（メール確認が完了点）
    expect(registered.verification_required).toBe(true);
    expect(registered.initial_api_key).toBeUndefined();
    const user = await getUserByEmail(db, "new@example.com");
    expect(user).toBeDefined();
    expect(await listApiKeyRows(db, user!.id)).toHaveLength(0);

    const verifyToken = await createEmailVerificationToken(db, user!.id);
    const verifyRes = await postJson("/api/auth/verify-email", { token: verifyToken });
    expect(verifyRes.status).toBe(200);
    const verified = (await verifyRes.json()) as SessionResponse;
    expect(verified.initial_api_key).toStartWith("etax_");
    expect(await resolveApiKeyUserId(db, verified.initial_api_key!)).toBe(user!.id);
    const rows = await listApiKeyRows(db, user!.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe(INITIAL_API_KEY_NAME);
    const after = await getUserById(db, user!.id);
    expect(after?.initialApiKeyPresentedAt).not.toBeNull();
  });

  test("マジックリンクの新規登録で発行され、再ログインでは発行されない", async () => {
    const db = await createTestDb();
    const firstToken = await createMagicLinkToken(db, "magic@example.com");
    const firstRes = await postJson("/api/auth/magic-link/consume", { token: firstToken });
    expect(firstRes.status).toBe(200);
    const first = (await firstRes.json()) as SessionResponse;
    expect(first.initial_api_key).toStartWith("etax_");
    const user = await getUserByEmail(db, "magic@example.com");
    expect(await resolveApiKeyUserId(db, first.initial_api_key!)).toBe(user!.id);

    const secondToken = await createMagicLinkToken(db, "magic@example.com");
    const secondRes = await postJson("/api/auth/magic-link/consume", { token: secondToken });
    expect(secondRes.status).toBe(200);
    const second = (await secondRes.json()) as SessionResponse;
    expect(second.initial_api_key).toBeUndefined();
    expect(await listApiKeyRows(db, user!.id)).toHaveLength(1);
  });

  test("匿名利用の開始で発行される", async () => {
    const db = await createTestDb();
    const res = await postJson("/api/auth/anonymous", {});
    expect(res.status).toBe(200);
    const body = (await res.json()) as SessionResponse;
    expect(body.initial_api_key).toStartWith("etax_");
    expect(await resolveApiKeyUserId(db, body.initial_api_key!)).toBe(body.user!.id);
  });

  test("通常のパスワードログインでは発行されない", async () => {
    const db = await createTestDb();
    const user = await createUser(db, "login@example.com", "password-123");
    const res = await postJson("/api/auth/login", {
      email: "login@example.com",
      password: "password-123",
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as SessionResponse;
    expect(body.initial_api_key).toBeUndefined();
    expect(await listApiKeyRows(db, user.id)).toHaveLength(0);
  });
});

describe("初回キーの提示 claim（HTTP）", () => {
  test("未提示なら一度だけ発行し、2回目は null を返す", async () => {
    const db = await createTestDb();
    // OAuth などで応答に平文を載せられなかったユーザーの到達を再現する
    const user = await createUser(db, "oauth@example.com", "password-123");
    const session = await createSession(db, user.id);

    const firstRes = await postJson("/api/auth/api-keys/initial", {}, session);
    expect(firstRes.status).toBe(200);
    const first = (await firstRes.json()) as {
      api_key: { key: string; name: string } | null;
    };
    expect(first.api_key?.key).toStartWith("etax_");
    expect(first.api_key?.name).toBe(INITIAL_API_KEY_NAME);
    expect(await resolveApiKeyUserId(db, first.api_key!.key)).toBe(user.id);

    const secondRes = await postJson("/api/auth/api-keys/initial", {}, session);
    expect(secondRes.status).toBe(200);
    const second = (await secondRes.json()) as { api_key: unknown };
    expect(second.api_key).toBeNull();
    expect(await listApiKeyRows(db, user.id)).toHaveLength(1);
  });

  test("有効なキーを保有済みなら二重発行せず、提示済みにだけする", async () => {
    const db = await createTestDb();
    const user = await createUser(db, "manual@example.com", "password-123");
    await createApiKey(db, user.id, "手動発行");
    const session = await createSession(db, user.id);

    const res = await postJson("/api/auth/api-keys/initial", {}, session);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { api_key: unknown };
    expect(body.api_key).toBeNull();
    expect(await listApiKeyRows(db, user.id)).toHaveLength(1);
    const after = await getUserById(db, user.id);
    expect(after?.initialApiKeyPresentedAt).not.toBeNull();
  });

  test("APIキー認証では claim できない（403）", async () => {
    const db = await createTestDb();
    const user = await createUser(db, "bykey@example.com", "password-123");
    const { key } = await createApiKey(db, user.id, "mcp");
    const res = await postJson("/api/auth/api-keys/initial", {}, key);
    expect(res.status).toBe(403);
  });

  test("未ログインでは claim できない（401）", async () => {
    await createTestDb();
    const res = await postJson("/api/auth/api-keys/initial", {});
    expect(res.status).toBe(401);
  });
});
