/**
 * authTotpDisable.ts — TOTP 2要素認証の無効化（usecases）。
 * 現在のコードを検証し、通れば無効化する。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { readUserTotpSecret, setUserTotpEnabled } from "../repositories/userRepository";
import { AuthSessionResponseSchema, TotpCodeRequestSchema } from "../schemas/auth";
import { consumeTotpCode } from "../services/auth/totpVerification";
import { readTotpCode, requireTotpUser } from "./authTotpSupport";

export const totpDisableRoute = createRoute({
  method: "post",
  path: "/api/auth/totp/disable",
  operationId: "authTotpDisable",
  request: {
    body: { content: { "application/json": { schema: TotpCodeRequestSchema } }, required: true },
  },
  responses: {
    200: {
      content: { "application/json": { schema: AuthSessionResponseSchema.partial() } },
      description: "TOTP を無効化した",
    },
  },
});

export const totpDisableHandler: RouteHandler<typeof totpDisableRoute> = async (c) => {
  const { db, user } = await requireTotpUser();
  const code = await readTotpCode(c);
  if (!(await consumeTotpCode(db, user.id, readUserTotpSecret(user), code))) {
    throw new HTTPException(400, { message: "コードが違います" });
  }
  await setUserTotpEnabled(db, user.id, false);
  return c.json({ user: { id: user.id, email: user.email, totp_enabled: false } });
};
