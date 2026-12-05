/**
 * authLinkAccount.ts — 匿名アカウントへのメールアドレス＋パスワードの連携（usecases）。
 *
 * 匿名ユーザーの行そのものに資格情報を付けるため、データも発行済みの
 * API キーもそのまま引き継がれる。SaaS 運用では確認メールのリンクを
 * 経るまで確定させず、保留（pending_email / pending_password_hash）と
 * して保持する（登録時と同じ Pre-Account Takeover 対策。確定は
 * authVerifyEmail が担う）。自己ホスト運用では即時に確定する。
 * 連携はセッションでのみ受け付ける（requiresSessionCredential）。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { sendMail } from "../gateways/mailGateway";
import { authRequired, currentUserId } from "../lib/tenantContext";
import { publicBaseUrl } from "../lib/publicUrl";
import {
  createEmailVerificationToken,
  getUserByEmail,
  getUserById,
  getUserByPendingEmail,
  linkUserAccount,
  setUserPendingLink,
} from "../repositories/userRepository";
import {
  AuthSessionResponseSchema,
  EmailVerificationPendingResponseSchema,
  LinkAccountRequestSchema,
} from "../schemas/auth";
import { issueSession, requireAuthDb } from "../services/auth/authSession";

export const authLinkAccountRoute = createRoute({
  method: "post",
  path: "/api/auth/link",
  operationId: "authLinkAccount",
  tags: ["Auth"],
  summary: "匿名アカウントにメールアドレスとパスワードを連携",
  request: {
    body: { content: { "application/json": { schema: LinkAccountRequestSchema } }, required: true },
  },
  responses: {
    200: {
      content: {
        "application/json": {
          schema: AuthSessionResponseSchema.or(EmailVerificationPendingResponseSchema),
        },
      },
      description: "連携した（SaaS 運用ではメール確認待ちを返す）",
    },
  },
});

export const authLinkAccountHandler: RouteHandler<typeof authLinkAccountRoute> = async (c) => {
  const db = requireAuthDb();
  const userId = currentUserId();
  if (userId === undefined) {
    throw new HTTPException(401, { message: "ログインが必要です" });
  }
  const user = await getUserById(db, userId);
  if (!user) throw new HTTPException(401, { message: "ログインが必要です" });
  if (!user.isAnonymous) {
    throw new HTTPException(409, { message: "すでにアカウント連携済みです" });
  }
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
  const pendingOther = await getUserByPendingEmail(db, email);
  if (pendingOther && pendingOther.id !== user.id) {
    throw new HTTPException(409, { message: "このメールアドレスは登録済みです" });
  }
  const isUniqueViolation = (e: unknown): boolean => {
    const cause = (e as { cause?: { code?: unknown } } | null)?.cause;
    return ((e as { code?: unknown } | null)?.code ?? cause?.code) === "23505";
  };
  if (authRequired()) {
    // SaaS 運用: パスワードを付けただけではメール所有を証明できないため、
    // 確認メールのリンクを経るまで保留として保持し、確定はさせない。
    const base = publicBaseUrl();
    if (!base) {
      throw new HTTPException(503, {
        message: "公開オリジン（ETAX_PUBLIC_URL）が設定されていないため連携できません",
      });
    }
    let token: string;
    try {
      token = await db.transaction(async (tx) => {
        await setUserPendingLink(tx, user.id, email, password);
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
      subject: "eTaxAgent アカウント連携の確認",
      text: `eTaxAgent のアカウント連携を受け付けました。以下のリンクを開いてメールアドレスを確認してください（24時間有効・1回限り）。\n\n${link}\n\n確認が済むと、これまでのデータそのままで、メールアドレスとパスワードでログインできるようになります。心当たりがない場合は、このメールを無視してください。`,
    });
    return c.json({ verification_required: true as const });
  }
  let linked;
  try {
    linked = await linkUserAccount(db, user.id, email, password);
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw new HTTPException(409, { message: "このメールアドレスは登録済みです" });
    }
    throw e;
  }
  const token = await issueSession(c, db, linked.id);
  return c.json({
    user: {
      id: linked.id,
      email: linked.email,
      totp_enabled: linked.totpEnabled,
      anonymous: false,
    },
    token,
  });
};
