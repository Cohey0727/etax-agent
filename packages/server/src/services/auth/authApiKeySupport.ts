/**
 * authApiKeySupport.ts — API キー系ユースケースの共通部品（services/auth）。
 * セッションから現在のユーザーを引き、キー行を API 形式へ整形する。
 */
import { z } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { Db } from "../../lib/db";
import { currentUserId } from "../../lib/tenantContext";
import { apiKeyStatus } from "../../repositories/userRepository";
import { ApiKeyRow } from "../../repositories/schema";
import { ApiKeyResponseSchema } from "../../schemas/auth";
import { requireAuthDb } from "./authSession";

/** ログイン済みセッションを前提に、DB と現在のユーザー ID を返す。 */
export function requireApiKeyUser(): { db: Db; userId: number } {
  const db = requireAuthDb();
  const userId = currentUserId();
  if (userId === undefined) throw new HTTPException(401, { message: "ログインしていません" });
  return { db, userId };
}

/** API キー行を API の応答形式へ整形する（平文キーは含まない）。 */
export function apiKeyToApi(row: ApiKeyRow): z.infer<typeof ApiKeyResponseSchema> {
  return {
    id: row.id,
    name: row.name,
    key_prefix: row.keyPrefix,
    last_used_at: row.lastUsedAt?.toISOString() ?? null,
    expires_at: row.expiresAt?.toISOString() ?? null,
    revoked_at: row.revokedAt?.toISOString() ?? null,
    status: apiKeyStatus(row),
    scope: row.scope ?? null,
    created_at: row.createdAt.toISOString(),
  };
}
