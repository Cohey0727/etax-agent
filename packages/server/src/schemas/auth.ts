/**
 * auth.ts — 認証（登録・ログイン・セッション・APIキー）のスキーマ（schemas）。
 */
import { z } from "@hono/zod-openapi";
import { IdSchema } from "./common";

export const RegisterRequestSchema = z
  .object({
    email: z.string().email().openapi({ description: "メールアドレス" }),
    password: z.string().min(8).max(1024).openapi({ description: "パスワード（8〜1024文字）" }),
  })
  .openapi("RegisterRequest");

export const LinkAccountRequestSchema = z
  .object({
    email: z.string().email().openapi({ description: "連携するメールアドレス" }),
    password: z.string().min(8).openapi({ description: "パスワード（8文字以上）" }),
  })
  .openapi("LinkAccountRequest");

export const LoginRequestSchema = z
  .object({
    email: z.string().email().openapi({ description: "メールアドレス" }),
    password: z.string().min(1).max(1024).openapi({ description: "パスワード" }),
  })
  .openapi("LoginRequest");

/** プラン・使い方ごとの利用可否（画面の出し分け用。API 側でも同じ判定でゲートする）。 */
export const AccessCapabilitiesSchema = z
  .object({
    image_upload: z.boolean(),
    agent_chat: z.boolean(),
    csv_auto_mapping: z.boolean(),
    image_auto_analysis: z.boolean(),
  })
  .openapi("AccessCapabilities");

/** 認証ユーザーの基本情報。 */
export const AuthUserSchema = z
  .object({
    id: z.number(),
    email: z.string(),
    totp_enabled: z.boolean().optional(),
    /** 匿名ユーザー（登録なし利用）か */
    anonymous: z.boolean().optional(),
    /** 利用可否（/api/auth/me が返す） */
    capabilities: AccessCapabilitiesSchema.optional(),
  })
  .openapi("AuthUser");

export const AuthSessionResponseSchema = z
  .object({
    user: AuthUserSchema,
    /** セッショントークン（Cookie にも同じ値を設定する） */
    token: z.string(),
    /**
     * サインアップ完了時に自動発行した初回 API キーの平文。
     * 初回セットアップ画面を閉じる（dismiss）まで暗号化して一時保持し、
     * 閉じた時点で消去する（以後は再表示できない）。
     */
    initial_api_key: z.string().optional(),
  })
  .openapi("AuthSessionResponse");

/** ログイン中ユーザー情報（GET /api/auth/me）の応答。 */
export const AuthMeResponseSchema = z
  .object({
    user: AuthUserSchema,
  })
  .openapi("AuthMeResponse");

/** TOTP の有効化／無効化の応答。 */
export const TotpStatusResponseSchema = z
  .object({
    user: z.object({
      id: z.number(),
      email: z.string(),
      totp_enabled: z.boolean(),
    }),
  })
  .openapi("TotpStatusResponse");

/** 空の JSON オブジェクト応答（ログアウト・ログインリンク送信等）。 */
export const EmptyObjectResponseSchema = z.object({}).openapi("EmptyObjectResponse");

/** API キー失効のパスパラメータ。 */
export const ApiKeyIdParamSchema = z
  .object({
    id: IdSchema,
  })
  .openapi("ApiKeyIdParam");

/** API キー失効の応答。 */
export const RevokeApiKeyResponseSchema = z
  .object({
    revoked: z.boolean(),
  })
  .openapi("RevokeApiKeyResponse");

/** 登録直後の応答（SaaS 運用ではメール確認が済むまでセッションを発行しない）。 */
export const EmailVerificationPendingResponseSchema = z
  .object({
    verification_required: z.literal(true),
  })
  .openapi("EmailVerificationPendingResponse");

export const VerifyEmailRequestSchema = z
  .object({
    token: z.string().openapi({ description: "確認メールで受け取ったトークン" }),
  })
  .openapi("VerifyEmailRequest");

/** ログインで TOTP が必要なときの応答（セッションはまだ発行しない）。 */
export const TotpChallengeResponseSchema = z
  .object({
    totp_required: z.literal(true),
    /** 2段階目の検証に渡す短期チャレンジ */
    challenge: z.string(),
  })
  .openapi("TotpChallengeResponse");

export const LoginTotpRequestSchema = z
  .object({
    challenge: z.string().openapi({ description: "ログイン応答のチャレンジ" }),
    code: z.string().openapi({ description: "Authenticator アプリの6桁コード" }),
  })
  .openapi("LoginTotpRequest");

export const TotpCodeRequestSchema = z
  .object({
    code: z.string().openapi({ description: "Authenticator アプリの6桁コード" }),
  })
  .openapi("TotpCodeRequest");

export const TotpSetupResponseSchema = z
  .object({
    /** 登録用 otpauth URL（QRコード化してアプリで読み取る） */
    otpauth_url: z.string(),
    /** 手入力用の秘密（Base32） */
    secret: z.string(),
  })
  .openapi("TotpSetupResponse");

export const MagicLinkRequestSchema = z
  .object({
    email: z.string().email().openapi({ description: "メールアドレス" }),
  })
  .openapi("MagicLinkRequest");

export const MagicLinkConsumeRequestSchema = z
  .object({
    token: z.string().openapi({ description: "メールで受け取ったトークン" }),
  })
  .openapi("MagicLinkConsumeRequest");

export const PasswordResetRequestSchema = z
  .object({
    email: z.string().email().openapi({ description: "メールアドレス" }),
  })
  .openapi("PasswordResetRequest");

export const PasswordResetConsumeRequestSchema = z
  .object({
    token: z.string().openapi({ description: "メールで受け取ったトークン" }),
    password: z
      .string()
      .min(8)
      .max(1024)
      .openapi({ description: "新しいパスワード（8〜1024文字）" }),
  })
  .openapi("PasswordResetConsumeRequest");

/** 認証まわりの公開設定（画面が表示方法を決めるために使う）。 */
export const AuthConfigResponseSchema = z
  .object({
    /** ETAX_AUTH_MODE=required か（true ならログイン必須） */
    required: z.boolean(),
    methods: z.object({
      password: z.boolean(),
      magic_link: z.boolean(),
      totp: z.boolean(),
      passkey: z.boolean(),
      google: z.boolean(),
      github: z.boolean(),
      /** 登録なしの匿名利用（無料）ができるか */
      anonymous: z.boolean(),
    }),
  })
  .openapi("AuthConfigResponse");

export const CreateApiKeyRequestSchema = z
  .object({
    name: z.string().max(100).default("").openapi({ description: "キーの名前（用途メモ）" }),
    /** MCP の操作範囲。read は読み取り専用、write は読み書き。未指定は write。 */
    scope: z
      .enum(["read", "write"])
      .default("write")
      .openapi({ description: "MCP の操作範囲（read = 読み取り専用 / write = 読み書き）" }),
    /** 有効期限（ISO 8601）。null・未指定は無期限。過去日時は受け付けない。 */
    expires_at: z
      .string()
      .nullable()
      .optional()
      .openapi({ description: "有効期限（ISO 8601文字列）。null は無期限" }),
  })
  .openapi("CreateApiKeyRequest");

export const ApiKeyResponseSchema = z
  .object({
    id: z.number(),
    name: z.string(),
    key_prefix: z.string(),
    /** 発行時のみ平文キーを返す */
    key: z.string().optional(),
    last_used_at: z.string().nullable(),
    /** 有効期限。null は無期限 */
    expires_at: z.string().nullable(),
    /** 失効日時。null は失効していない */
    revoked_at: z.string().nullable(),
    /** 状態: active（有効）/ revoked（失効）/ expired（期限切れ） */
    status: z.enum(["active", "revoked", "expired"]),
    /** MCP の操作範囲。null は範囲未指定（スコープ導入前のキー。MCP 操作は不可） */
    scope: z.enum(["read", "write"]).nullable(),
    created_at: z.string(),
  })
  .openapi("ApiKeyResponse");

/**
 * 初回 API キーの提示終了（dismiss）の応答。提示済みの記録が完了したか。
 */
export const DismissInitialApiKeyResponseSchema = z
  .object({
    dismissed: z.boolean(),
  })
  .openapi("DismissInitialApiKeyResponse");

/**
 * 初回 API キーの提示（claim）の応答。提示できる場合だけ平文つきのキーが入り、
 * 提示済み・有効なキー保有済みの場合は null（画面はオンボーディングを出さない）。
 */
export const ClaimInitialApiKeyResponseSchema = z
  .object({
    api_key: z.union([ApiKeyResponseSchema, z.null()]),
  })
  .openapi("ClaimInitialApiKeyResponse");

export const McpToolInfoSchema = z
  .object({
    name: z.string(),
    description: z.string(),
  })
  .openapi("McpToolInfo");

export const McpInfoResponseSchema = z
  .object({
    /** MCP エンドポイントのパス（オリジンはクライアント側で補う） */
    endpoint_path: z.string(),
    /** 公開している MCP ツールの件数 */
    tool_count: z.number(),
    tools: z.array(McpToolInfoSchema),
  })
  .openapi("McpInfoResponse");

/** OAuth のプロバイダ（パス）。 */
export const OAuthProviderParamSchema = z
  .object({ provider: z.enum(["google", "github"]) })
  .openapi("OAuthProviderParam");

/** OAuth 開始のクエリ。native_return はネイティブアプリの戻り先（固定値のみ受ける）。 */
export const OAuthStartQuerySchema = z
  .object({ native_return: z.string().optional() })
  .openapi("OAuthStartQuery");

/** OAuth コールバックのクエリ（プロバイダが付ける認可コードと state）。 */
export const OAuthCallbackQuerySchema = z
  .object({ code: z.string().optional(), state: z.string().optional() })
  .openapi("OAuthCallbackQuery");
