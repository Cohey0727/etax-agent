/**
 * authTotpDisable.ts — TOTP 2要素認証の無効化（usecases）。
 * 現在のコードを検証し、通れば無効化する。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { enforceAccountRateLimit } from "../lib/rateLimit";
import { readUserTotpSecret, setUserTotpEnabled } from "../repositories/userRepository";
import { TotpCodeRequestSchema, TotpStatusResponseSchema } from "../schemas/auth";
import { consumeTotpCode } from "../services/auth/totpVerification";
import {
  readTotpCode,
  requireTotpUser,
  TOTP_MANAGE_LIMIT,
  TOTP_MANAGE_WINDOW_MS,
} from "../services/auth/authTotpSupport";

export const authTotpDisableRoute = createRoute({
  method: "post",
  path: "/api/auth/totp/disable",
  operationId: "authTotpDisable",
  tags: ["Auth"],
  summary: "TOTP 2要素認証を無効化",
  request: {
    body: { content: { "application/json": { schema: TotpCodeRequestSchema } }, required: true },
  },
  responses: {
    200: {
      content: { "application/json": { schema: TotpStatusResponseSchema } },
      description: "TOTP を無効化した",
    },
  },
});

export const authTotpDisableHandler: RouteHandler<typeof authTotpDisableRoute> = async (c) => {
  const { db, user } = await requireTotpUser();
  enforceAccountRateLimit(`totp-manage:${user.id}`, TOTP_MANAGE_LIMIT, TOTP_MANAGE_WINDOW_MS);
  const code = await readTotpCode(c);
  if (!(await consumeTotpCode(db, user.id, readUserTotpSecret(user), code))) {
    throw new HTTPException(400, { message: "コードが違います" });
  }
  await setUserTotpEnabled(db, user.id, false);
  return c.json({ user: { id: user.id, email: user.email, totp_enabled: false } });
};
