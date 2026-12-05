/**
 * authMagicLinkRequest.ts — ログインリンクの送信リクエスト（usecases）。
 * 登録の有無を明かさず常に同じ応答を返す。リンクの有効期限は15分・
 * 1回限り。送信は Resend（gateways/mailGateway）。リンクの宛先は
 * 設定済みの公開オリジン（ETAX_PUBLIC_URL）だけで組み立てる。
 * Host / Origin ヘッダは汚染され得るため使わない。未設定なら
 * 安全なリンクを作れないので送信自体をしない。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { sendMail } from "../gateways/mailGateway";
import { publicBaseUrl } from "../lib/publicUrl";
import { enforceAccountRateLimit } from "../lib/rateLimit";
import { createMagicLinkToken } from "../repositories/userRepository";
import { EmptyObjectResponseSchema, MagicLinkRequestSchema } from "../schemas/auth";
import { requireAuthDb } from "../services/auth/authSession";

/** 同じメールアドレスへのリンク送信の上限（宛先へのメール爆撃を止める）。 */
const ACCOUNT_MAGIC_LINK_LIMIT = 5;
const ACCOUNT_MAGIC_LINK_WINDOW_MS = 10 * 60 * 1000;

export const authMagicLinkRequestRoute = createRoute({
  method: "post",
  path: "/api/auth/magic-link",
  operationId: "authMagicLinkRequest",
  tags: ["Auth"],
  summary: "ログインリンクをメール送信",
  request: {
    body: { content: { "application/json": { schema: MagicLinkRequestSchema } }, required: true },
  },
  responses: {
    200: {
      content: { "application/json": { schema: EmptyObjectResponseSchema } },
      description: "リンクを送信した（登録の有無は明かさない）",
    },
  },
});

export const authMagicLinkRequestHandler: RouteHandler<typeof authMagicLinkRequestRoute> = async (c) => {
  const db = requireAuthDb();
  const body = (await c.req.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (email.includes("@")) {
    enforceAccountRateLimit(
      `magic-link-account:${email}`,
      ACCOUNT_MAGIC_LINK_LIMIT,
      ACCOUNT_MAGIC_LINK_WINDOW_MS,
    );
  }
  const base = publicBaseUrl();
  if (email.includes("@") && base) {
    const token = await createMagicLinkToken(db, email);
    const link = `${base}/?magic=${encodeURIComponent(token)}`;
    await sendMail({
      to: email,
      subject: "eTaxAgent ログインリンク",
      text: `eTaxAgent へのログインリンクです（15分間有効・1回限り）。\n\n${link}\n\n心当たりがない場合は、このメールを無視してください。`,
    });
  }
  return c.json({});
};
