/**
 * authTotpSetup.ts — TOTP 2要素認証の設定開始（usecases）。
 * ログイン済みセッションが前提で、有効なまま設定し直すことはできない
 * （解除してから行う）。秘密を発行するだけで、まだ有効化されていない。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { generateTotpSecret, totpOtpauthUrl } from "../lib/totp";
import { setUserTotpSecret } from "../repositories/userRepository";
import { TotpSetupResponseSchema } from "../schemas/auth";
import { assertNotAnonymousUser, requireTotpUser } from "../services/auth/authTotpSupport";

export const authTotpSetupRoute = createRoute({
  method: "post",
  path: "/api/auth/totp/setup",
  operationId: "authTotpSetup",
  tags: ["Auth"],
  summary: "TOTP 2要素認証の設定を開始",
  responses: {
    200: {
      content: { "application/json": { schema: TotpSetupResponseSchema } },
      description: "TOTP 秘密を発行した（まだ有効化されていない）",
    },
  },
});

export const authTotpSetupHandler: RouteHandler<typeof authTotpSetupRoute> = async (c) => {
  const { db, user } = await requireTotpUser();
  assertNotAnonymousUser(user);
  if (user.totpEnabled) {
    // 有効なまま秘密を差し替えると、新しい秘密の登録を確かめる前に
    // 古いコードが使えなくなり、ログインできなくなる。解除してから設定し直す。
    throw new HTTPException(409, {
      message: "TOTP 2要素認証は有効です。設定し直すには先に解除してください",
    });
  }
  const secret = generateTotpSecret();
  await setUserTotpSecret(db, user.id, secret);
  return c.json({ otpauth_url: totpOtpauthUrl(secret, user.email), secret });
};
