/**
 * authTotpSupport.ts — TOTP 設定系ユースケースの共通部品（usecases）。
 * セッションから現在のユーザーを引き、リクエスト本文のコードを読む。
 */
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Db } from "../lib/db";
import { currentUserId } from "../lib/tenantContext";
import { UserRow } from "../repositories/schema";
import { getUserById } from "../repositories/userRepository";
import { requireAuthDb } from "./authSession";

/** ログイン済みセッションを前提に、DB と現在のユーザー行を返す。 */
export async function requireTotpUser(): Promise<{ db: Db; user: UserRow }> {
  const db = requireAuthDb();
  const userId = currentUserId();
  if (userId === undefined) {
    throw new HTTPException(401, { message: "ログインが必要です" });
  }
  const user = await getUserById(db, userId);
  if (!user) throw new HTTPException(401, { message: "ログインが必要です" });
  return { db, user };
}

/** リクエスト本文の code を読む（文字列でなければ空文字）。 */
export async function readTotpCode(c: Context): Promise<string> {
  const body = (await c.req.json().catch(() => null)) as { code?: unknown } | null;
  return typeof body?.code === "string" ? body.code : "";
}
