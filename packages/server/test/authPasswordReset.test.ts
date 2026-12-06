/**
 * authPasswordReset.test.ts — パスワード再設定（メールリンク方式）の検証。
 * リポジトリのトークン発行/消費は実 DB で、HTTP の一連の流れは実アプリで
 * 確認する。メール送信は gateway の境界（Resend への fetch）を差し替えて
 * 検証し、本文中のリンクからトークンを取り出して消費まで通す。
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createTestDb } from "./testDb";
import { captureEnv, createTempDir } from "./testEnv";
import {
  consumePasswordResetToken,
  createPasswordResetToken,
  createPasswordlessUser,
  createUser,
  getUserByEmail,
  verifyUserPassword,
} from "../src/repositories/userRepository";
import { passwordResetTokensTable } from "../src/repositories/schema";

const restoreEnv = captureEnv([
  "DATABASE_URL",
  "ETAX_ENCRYPTION_KEY",
  "ETAX_DATA_DIR",
  "ETAX_AUTH_MODE",
  "ETAX_PUBLIC_URL",
  "RESEND_API_KEY",
]);
const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://etax:etax@127.0.0.1:5432/etaxagent_test";
process.env.DATABASE_URL = testDatabaseUrl;
process.env.ETAX_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
process.env.ETAX_PUBLIC_URL = "https://example.com";
process.env.RESEND_API_KEY = "re_test_dummy";

type AppFetch = (req: Request) => Promise<Response>;
let appFetch: AppFetch;
let cleanupDataDir: (() => void) | null = null;

const originalFetch = globalThis.fetch;
let sentMails: { to: string[]; subject: string; text: string }[] = [];

function stubMailFetch(): void {
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const target = String(url);
    if (target.startsWith("https://api.resend.com/")) {
      const body = JSON.parse(String(init?.body ?? "null")) as {
        to: string[];
        subject: string;
        text: string;
      };
      sentMails.push(body);
      return new Response(JSON.stringify({ id: "mail-test-id" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return originalFetch(url, init);
  }) as typeof fetch;
}

beforeAll(async () => {
  const tmp = createTempDir("etax-password-reset-data-");
  cleanupDataDir = tmp.cleanup;
  process.env.ETAX_DATA_DIR = tmp.dir;
  process.env.ETAX_AUTH_MODE = "required";
  stubMailFetch();
  const mod = await import("../src/index");
  appFetch = mod.default.fetch as AppFetch;
  await createTestDb();
});

afterAll(() => {
  globalThis.fetch = originalFetch;
  restoreEnv();
  cleanupDataDir?.();
});

function postJson(path: string, body: unknown) {
  return appFetch(
    new Request(`http://localhost${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

describe("パスワード再設定トークン（リポジトリ）", () => {
  test("発行→消費は1回限りでユーザーIDを返す。期限切れは消費できない", async () => {
    const db = await createTestDb();
    const user = await createUser(db, "reset-repo@example.com", "password-123");
    const token = await createPasswordResetToken(db, user.id);
    expect(await consumePasswordResetToken(db, token)).toBe(user.id);
    expect(await consumePasswordResetToken(db, token)).toBeUndefined();
    expect(await consumePasswordResetToken(db, "no-such-token")).toBeUndefined();

    const expired = await createPasswordResetToken(db, user.id);
    await db
      .update(passwordResetTokensTable)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(passwordResetTokensTable.userId, user.id));
    expect(await consumePasswordResetToken(db, expired)).toBeUndefined();
  });
});

describe("パスワード再設定（HTTP）", () => {
  test("依頼→メール内リンクの消費で新しいパスワードでログインできる", async () => {
    const db = await createTestDb();
    await createUser(db, "reset-flow@example.com", "old-password-1");
    sentMails = [];

    const requestRes = await postJson("/api/auth/password-reset", {
      email: "reset-flow@example.com",
    });
    expect(requestRes.status).toBe(200);
    expect(await requestRes.json()).toEqual({});

    expect(sentMails).toHaveLength(1);
    expect(sentMails[0]?.to).toEqual(["reset-flow@example.com"]);
    const match = /https:\/\/example\.com\/\?reset=([A-Za-z0-9_-]+)/.exec(sentMails[0]?.text ?? "");
    expect(match).not.toBeNull();
    const token = match?.[1] ?? "";

    // DB には平文でなくハッシュで保存される
    const rows = await db.select().from(passwordResetTokensTable);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.tokenHash).not.toBe(token);
    expect(rows[0]?.usedAt).toBeNull();

    const consumeRes = await postJson("/api/auth/password-reset/consume", {
      token,
      password: "new-password-1",
    });
    expect(consumeRes.status).toBe(200);
    expect(await consumeRes.json()).toEqual({});

    const after = await getUserByEmail(db, "reset-flow@example.com");
    expect(await verifyUserPassword(after!, "new-password-1")).toBe(true);
    expect(await verifyUserPassword(after!, "old-password-1")).toBe(false);

    const loginRes = await postJson("/api/auth/login", {
      email: "reset-flow@example.com",
      password: "new-password-1",
    });
    expect(loginRes.status).toBe(200);

    // 消費済みトークンの再利用はできない
    const reuseRes = await postJson("/api/auth/password-reset/consume", {
      token,
      password: "another-password-1",
    });
    expect(reuseRes.status).toBe(401);
  });

  test("未登録・パスワードなしのアカウントには発行せず、応答は同じ形を返す", async () => {
    const db = await createTestDb();
    await createPasswordlessUser(db, "reset-passwordless@example.com");
    sentMails = [];

    const unknownRes = await postJson("/api/auth/password-reset", {
      email: "reset-unknown@example.com",
    });
    expect(unknownRes.status).toBe(200);
    expect(await unknownRes.json()).toEqual({});

    const passwordlessRes = await postJson("/api/auth/password-reset", {
      email: "reset-passwordless@example.com",
    });
    expect(passwordlessRes.status).toBe(200);
    expect(await passwordlessRes.json()).toEqual({});

    expect(sentMails).toHaveLength(0);
    const rows = await db.select().from(passwordResetTokensTable);
    expect(rows).toHaveLength(0);
  });

  test("メール未設定でも依頼は壊れず、トークンは発行される", async () => {
    const db = await createTestDb();
    await createUser(db, "reset-nomail@example.com", "password-123");
    sentMails = [];
    delete process.env.RESEND_API_KEY;
    try {
      const res = await postJson("/api/auth/password-reset", {
        email: "reset-nomail@example.com",
      });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({});
    } finally {
      process.env.RESEND_API_KEY = "re_test_dummy";
    }
    expect(sentMails).toHaveLength(0);
    const rows = await db.select().from(passwordResetTokensTable);
    expect(rows).toHaveLength(1);
  });

  test("不明なトークンの消費は 401", async () => {
    await createTestDb();
    const res = await postJson("/api/auth/password-reset/consume", {
      token: "no-such-token",
      password: "new-password-1",
    });
    expect(res.status).toBe(401);
  });
});
