/**
 * authRegister.ts — ユーザー登録（usecases）。
 * SaaS 運用では確認メールのリンクを経るまで未確認として作り、
 * セッションは発行しない。自己ホスト運用では即時にセッションと
 * 初回 API キーを発行する。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { sendMail } from "../gateways/mailGateway";
import { authRequired } from "../lib/tenantContext";
import { publicBaseUrl } from "../lib/publicUrl";
import {
  createEmailVerificationToken,
  createUser,
  getUserByEmail,
} from "../repositories/userRepository";
import {
  AuthSessionResponseSchema,
  EmailVerificationPendingResponseSchema,
  RegisterRequestSchema,
} from "../schemas/auth";
import { issueInitialApiKey } from "../services/auth/initialApiKey";
import { issueSession, requireAuthDb } from "../services/auth/authSession";

export const authRegisterRoute = createRoute({
  method: "post",
  path: "/api/auth/register",
  operationId: "authRegister",
  tags: ["Auth"],
  summary: "アカウントを新規登録",
  request: {
    body: { content: { "application/json": { schema: RegisterRequestSchema } }, required: true },
  },
  responses: {
    200: {
      content: {
        "application/json": {
          schema: AuthSessionResponseSchema.or(EmailVerificationPendingResponseSchema),
        },
      },
      description: "登録した（SaaS 運用ではメール確認待ちを返す）",
    },
  },
});

export const authRegisterHandler: RouteHandler<typeof authRegisterRoute> = async (c) => {
  const db = requireAuthDb();
  const body = (await c.req.json().catch(() => null)) as {
    email?: unknown;
    password?: unknown;
  } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email.includes("@") || password.length < 8) {
    throw new HTTPException(400, {
      message: "メールアドレスと8文字以上のパスワードを指定してください",
    });
  }
  if (await getUserByEmail(db, email)) {
    throw new HTTPException(409, { message: "このメールアドレスは登録済みです" });
  }
  const isUniqueViolation = (e: unknown): boolean => {
    const cause = (e as { cause?: { code?: unknown } } | null)?.cause;
    return ((e as { code?: unknown } | null)?.code ?? cause?.code) === "23505";
  };
  if (authRequired()) {
    // SaaS 運用: パスワード登録だけではメール所有を証明できないため、
    // 確認メールのリンクを経るまで未確認として作り、セッションは発行しない
    // （Pre-Account Takeover 対策）。確認は authVerifyEmail が担う。
    const base = publicBaseUrl();
    if (!base) {
      throw new HTTPException(503, {
        message: "公開オリジン（ETAX_PUBLIC_URL）が設定されていないため登録できません",
      });
    }
    let token: string;
    try {
      token = await db.transaction(async (tx) => {
        const user = await createUser(tx, email, password, false);
        return createEmailVerificationToken(tx, user.id);
      });
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new HTTPException(409, { message: "このメールアドレスは登録済みです" });
      }
      throw e;
    }
    const link = `${base}/?verify=${encodeURIComponent(token)}`;
    await sendMail({
      to: email,
      subject: "eTaxAgent メールアドレス確認",
      text: `eTaxAgent への登録ありがとうございます。以下のリンクを開いてメールアドレスを確認してください（24時間有効・1回限り）。\n\n${link}\n\n心当たりがない場合は、このメールを無視してください。`,
    });
    return c.json({ verification_required: true as const });
  }
  let user;
  try {
    user = await createUser(db, email, password);
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw new HTTPException(409, { message: "このメールアドレスは登録済みです" });
    }
    throw e;
  }
  const token = await issueSession(c, db, user.id);
  // サインアップ完了と同時に初回 API キーを発行し、この応答でだけ平文を返す
  // （MCP ファーストの前提。画面は発行済みキーでセットアップを案内する）。
  const initial = await issueInitialApiKey(db, user.id);
  return c.json({
    user: { id: user.id, email: user.email, totp_enabled: false, anonymous: false },
    token,
    ...(initial ? { initial_api_key: initial.key } : {}),
  });
};
