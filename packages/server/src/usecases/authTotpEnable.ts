/**
 * authTotpEnable.ts — TOTP 2要素認証の有効化（usecases）。
 * 設定開始で発行した秘密に対するコードを検証し、通れば有効化する。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { enforceAccountRateLimit } from "../lib/rateLimit";
import { readUserTotpSecret, setUserTotpEnabled } from "../repositories/userRepository";
import { TotpCodeRequestSchema, TotpStatusResponseSchema } from "../schemas/auth";
import { consumeTotpCode } from "../services/auth/totpVerification";
import {
  assertNotAnonymousUser,
  readTotpCode,
  requireTotpUser,
  TOTP_MANAGE_LIMIT,
  TOTP_MANAGE_WINDOW_MS,
} from "../services/auth/authTotpSupport";

export const authTotpEnableRoute = createRoute({
  method: "post",
  path: "/api/auth/totp/enable",
  operationId: "authTotpEnable",
  tags: ["Auth"],
  summary: "TOTP 2要素認証を有効化",
  request: {
    body: { content: { "application/json": { schema: TotpCodeRequestSchema } }, required: true },
  },
  responses: {
    200: {
      content: { "application/json": { schema: TotpStatusResponseSchema } },
      description: "TOTP を有効化した",
    },
  },
});

export const authTotpEnableHandler: RouteHandler<typeof authTotpEnableRoute> = async (c) => {
  const { db, user } = await requireTotpUser();
  assertNotAnonymousUser(user);
  enforceAccountRateLimit(`totp-manage:${user.id}`, TOTP_MANAGE_LIMIT, TOTP_MANAGE_WINDOW_MS);
  const secret = readUserTotpSecret(user);
  if (!secret) {
    throw new HTTPException(400, { message: "先に TOTP の設定を開始してください" });
  }
  const code = await readTotpCode(c);
  if (!(await consumeTotpCode(db, user.id, secret, code))) {
    throw new HTTPException(400, { message: "コードが違います" });
  }
  await setUserTotpEnabled(db, user.id, true);
  return c.json({ user: { id: user.id, email: user.email, totp_enabled: true } });
};
