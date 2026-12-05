/**
 * authMe.ts — ログイン中の自分の情報（usecases）。
 * ユーザーの基本情報と、運用形態から決まるケイパビリティを返す。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { resolveCapabilities } from "../lib/accessProfile";
import { currentUserId } from "../lib/tenantContext";
import { getUserById } from "../repositories/userRepository";
import { AuthMeResponseSchema } from "../schemas/auth";
import { requireAuthDb } from "../services/auth/authSession";

export const authMeRoute = createRoute({
  method: "get",
  path: "/api/auth/me",
  operationId: "authMe",
  tags: ["Auth"],
  summary: "ログイン中のユーザー情報を取得",
  responses: {
    200: {
      content: { "application/json": { schema: AuthMeResponseSchema } },
      description: "現在のユーザー",
    },
  },
});

export const authMeHandler: RouteHandler<typeof authMeRoute> = async (c) => {
  const db = requireAuthDb();
  const userId = currentUserId();
  if (userId === undefined) {
    throw new HTTPException(401, { message: "ログインしていません" });
  }
  const user = await getUserById(db, userId);
  if (!user) throw new HTTPException(401, { message: "ログインしていません" });
  const capabilities = await resolveCapabilities(db);
  return c.json({
    user: {
      id: user.id,
      email: user.email,
      totp_enabled: user.totpEnabled,
      anonymous: user.isAnonymous,
      capabilities: {
        image_upload: capabilities.imageUpload,
        agent_chat: capabilities.agentChat,
        csv_auto_mapping: capabilities.csvAutoMapping,
        image_auto_analysis: capabilities.imageAutoAnalysis,
      },
    },
  });
};
