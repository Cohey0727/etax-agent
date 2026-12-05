/**
 * authLogout.ts — ログアウト（usecases）。セッション行を破棄し、
 * セッション Cookie を消す。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { deleteCookie } from "hono/cookie";
import { deleteSession } from "../repositories/userRepository";
import { EmptyObjectResponseSchema } from "../schemas/auth";
import { requestSessionToken, SESSION_COOKIE } from "../services/auth/authSession";
import { requireDb } from "../lib/errors";

export const authLogoutRoute = createRoute({
  method: "post",
  path: "/api/auth/logout",
  operationId: "authLogout",
  tags: ["Auth"],
  summary: "ログアウトしてセッションを破棄",
  responses: {
    200: {
      content: { "application/json": { schema: EmptyObjectResponseSchema } },
      description: "セッションを破棄した",
    },
  },
});

export const authLogoutHandler: RouteHandler<typeof authLogoutRoute> = async (c) => {
  const db = requireDb();
  const token = requestSessionToken(c);
  if (token) await deleteSession(db, token);
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
  return c.json({});
};
