/**
 * authTotpSupport.ts — TOTP 設定系ユースケースの共通部品（services/auth）。
 * セッションから現在のユーザーを引き、リクエスト本文のコードを読む。
 */
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Db } from "../../lib/db";
import { currentUserId } from "../../lib/tenantContext";
import { UserRow } from "../../repositories/schema";
import { getUserById } from "../../repositories/userRepository";
import { requireDb } from "../../lib/errors";

/** TOTP の有効化・無効化をアカウント単位で集計する期間と上限回数。 */
export const TOTP_MANAGE_WINDOW_MS = 5 * 60 * 1000;
export const TOTP_MANAGE_LIMIT = 10;


/** ログイン済みセッションを前提に、DB と現在のユーザー行を返す。 */
export async function requireTotpUser(): Promise<{ db: Db; user: UserRow }> {
  const db = requireDb();
  const userId = currentUserId();
  if (userId === undefined) {
    throw new HTTPException(401, { message: "ログインが必要です" });
  }
  const user = await getUserById(db, userId);
  if (!user) throw new HTTPException(401, { message: "ログインが必要です" });
  return { db, user };
}

/**
 * 匿名ユーザーは 2 要素認証を設定できない。守るべき資格情報（メール
 * アドレスとパスワード）を持たないためで、先にアカウント連携が必要。
 */
export function assertNotAnonymousUser(user: UserRow): void {
  if (user.isAnonymous) {
    throw new HTTPException(403, {
      message: "匿名アカウントでは2要素認証を設定できません。先にアカウント連携をしてください",
    });
  }
}

/** リクエスト本文の code を読む（文字列でなければ空文字）。 */
export async function readTotpCode(c: Context): Promise<string> {
  const body = (await c.req.json().catch(() => null)) as { code?: unknown } | null;
  return typeof body?.code === "string" ? body.code : "";
}
