/**
 * authLink.test.ts — 匿名アカウントへのアカウント連携（HTTP）。
 *
 * - 匿名セッションでメールアドレス＋パスワードを連携すると、SaaS 運用では
 *   確認待ち（保留）になり、メール確認の完了で同じユーザー行に確定する
 *   （データとユーザー ID は引き継がれる）。
 * - 登録済みメールアドレスとの重複、連携済みユーザーの再連携は 409。
 * - API キーでは連携できない（セッション専用）。
 * - 匿名ユーザーは TOTP を設定できない（先に連携が必要）。
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createTestDb } from "./testDb";
import { captureEnv, createTempDir } from "./testEnv";
import {
  createEmailVerificationToken,
  createSession,
  createUser,
  getUserByEmail,
  getUserById,
} from "../src/repositories/userRepository";

const restoreEnv = captureEnv([
  "DATABASE_URL",
  "ETAX_ENCRYPTION_KEY",
  "ETAX_PUBLIC_URL",
  "ETAX_DATA_DIR",
  "ETAX_AUTH_MODE",
]);
const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://etax:etax@127.0.0.1:5432/etaxagent_test";
process.env.DATABASE_URL = testDatabaseUrl;
process.env.ETAX_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
process.env.ETAX_PUBLIC_URL = "http://localhost";

type AppFetch = (req: Request) => Promise<Response>;
let appFetch: AppFetch;
let cleanupDataDir: (() => void) | null = null;

beforeAll(async () => {
  const tmp = createTempDir("etax-link-data-");
  cleanupDataDir = tmp.cleanup;
  process.env.ETAX_DATA_DIR = tmp.dir;
  process.env.ETAX_AUTH_MODE = "required";
  const mod = await import("../src/index");
  appFetch = mod.default.fetch as AppFetch;
  await createTestDb();
});

afterAll(() => {
  restoreEnv();
  cleanupDataDir?.();
});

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

interface SessionResponse {
  user?: { id: number; email: string; anonymous?: boolean };
  token?: string;
  verification_required?: boolean;
  initial_api_key?: string;
}

async function startAnonymous(): Promise<SessionResponse> {
  const res = await postJson("/api/auth/anonymous", {});
  expect(res.status).toBe(200);
  return (await res.json()) as SessionResponse;
}

describe("アカウント連携", () => {
  test("匿名→連携（確認待ち）→メール確認で同じユーザーに確定し、パスワードでログインできる", async () => {
    const db = await createTestDb();
    const anon = await startAnonymous();
    const userId = anon.user!.id;
    expect(anon.user!.anonymous).toBe(true);

    const linkRes = await postJson(
      "/api/auth/link",
      { email: "linked@example.com", password: "password-123" },
      anon.token,
    );
    expect(linkRes.status).toBe(200);
    const linked = (await linkRes.json()) as SessionResponse;
    // SaaS 運用では確認が済むまで確定しない
    expect(linked.verification_required).toBe(true);
    const pending = await getUserById(db, userId);
    expect(pending?.isAnonymous).toBe(true);
    expect(pending?.pendingEmail).toBe("linked@example.com");
    expect(await getUserByEmail(db, "linked@example.com")).toBeUndefined();

    const verifyToken = await createEmailVerificationToken(db, userId);
    const verifyRes = await postJson("/api/auth/verify-email", { token: verifyToken });
    expect(verifyRes.status).toBe(200);
    const verified = (await verifyRes.json()) as SessionResponse;
    expect(verified.user!.id).toBe(userId);
    expect(verified.user!.email).toBe("linked@example.com");
    expect(verified.user!.anonymous).toBe(false);

    const after = await getUserById(db, userId);
    expect(after?.isAnonymous).toBe(false);
    expect(after?.email).toBe("linked@example.com");
    expect(after?.pendingEmail).toBeNull();

    const loginRes = await postJson("/api/auth/login", {
      email: "linked@example.com",
      password: "password-123",
    });
    expect(loginRes.status).toBe(200);
  });

  test("登録済みのメールアドレスは連携できない（409）", async () => {
    const db = await createTestDb();
    await createUser(db, "taken@example.com", "password-123");
    const anon = await startAnonymous();
    const res = await postJson(
      "/api/auth/link",
      { email: "taken@example.com", password: "password-123" },
      anon.token,
    );
    expect(res.status).toBe(409);
  });

  test("連携済みのユーザーは再連携できない（409）", async () => {
    const db = await createTestDb();
    const user = await createUser(db, "already@example.com", "password-123");
    const session = await createSession(db, user.id);
    const res = await postJson(
      "/api/auth/link",
      { email: "other@example.com", password: "password-123" },
      session,
    );
    expect(res.status).toBe(409);
  });

  test("APIキーでは連携できない（403）", async () => {
    await createTestDb();
    const anon = await startAnonymous();
    expect(anon.initial_api_key).toStartWith("etax_");
    const res = await postJson(
      "/api/auth/link",
      { email: "bykey@example.com", password: "password-123" },
      anon.initial_api_key,
    );
    expect(res.status).toBe(403);
  });

  test("匿名ユーザーは TOTP を設定できない（403）", async () => {
    await createTestDb();
    const anon = await startAnonymous();
    const res = await postJson("/api/auth/totp/setup", {}, anon.token);
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toContain("アカウント連携");
  });
});
