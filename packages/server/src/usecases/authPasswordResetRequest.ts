/**
 * authPasswordResetRequest.ts — パスワード再設定リンクの送信リクエスト（usecases）。
 * 登録の有無を明かさず常に同じ応答を返す。トークンの発行と送信は、
 * パスワードを持つアカウントが存在する場合だけ行う。リンクの有効期限は
 * 15分・1回限り。送信は Resend（gateways/mailGateway）。リンクの宛先は
 * 設定済みの公開オリジン（ETAX_PUBLIC_URL）だけで組み立てる。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { sendMail } from "../gateways/mailGateway";
import { publicBaseUrl } from "../lib/publicUrl";
import { enforceAccountRateLimit } from "../lib/rateLimit";
import { createPasswordResetToken, getUserByEmail } from "../repositories/userRepository";
import { EmptyObjectResponseSchema, PasswordResetRequestSchema } from "../schemas/auth";
import { requireDb } from "../lib/errors";

/** 同じメールアドレスへの再設定リンク送信の上限（宛先へのメール爆撃を止める）。 */
const ACCOUNT_PASSWORD_RESET_LIMIT = 5;
const ACCOUNT_PASSWORD_RESET_WINDOW_MS = 10 * 60 * 1000;

export const authPasswordResetRequestRoute = createRoute({
  method: "post",
  path: "/api/auth/password-reset",
  operationId: "authPasswordResetRequest",
  tags: ["Auth"],
  summary: "パスワード再設定リンクをメール送信",
  request: {
    body: {
      content: { "application/json": { schema: PasswordResetRequestSchema } },
      required: true,
    },
  },
  responses: {
    200: {
      content: { "application/json": { schema: EmptyObjectResponseSchema } },
      description: "リンクを送信した（登録の有無は明かさない）",
    },
  },
});

export const authPasswordResetRequestHandler: RouteHandler<
  typeof authPasswordResetRequestRoute
> = async (c) => {
  const db = requireDb();
  const email = c.req.valid("json").email.trim().toLowerCase();
  if (email.includes("@")) {
    enforceAccountRateLimit(
      `password-reset-account:${email}`,
      ACCOUNT_PASSWORD_RESET_LIMIT,
      ACCOUNT_PASSWORD_RESET_WINDOW_MS,
    );
  }
  const base = publicBaseUrl();
  if (email.includes("@") && base) {
    const user = await getUserByEmail(db, email);
    // パスワードを持つアカウントにだけ発行する（パスワードなしの
    // アカウントはメールリンク等の各経路で入るため対象にしない）。
    if (user && user.passwordHash) {
      const token = await createPasswordResetToken(db, user.id);
      const link = `${base}/?reset=${encodeURIComponent(token)}`;
      await sendMail({
        to: email,
        subject: "eTaxAgent パスワード再設定リンク",
        text: `eTaxAgent のパスワード再設定リンクです（15分間有効・1回限り）。\n\n${link}\n\n心当たりがない場合は、このメールを無視してください。`,
      });
    }
  }
  return c.json({});
};
