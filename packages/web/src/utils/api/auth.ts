/**
 * auth.ts — 認証・課金の API 呼び出し。
 */
import * as sdk from "@etax/api-client";
import { AuthOAuthStartData } from "@etax/api-client";
import { client } from "@etax/api-client/client";
import { AuthConfig, AuthUser, BillingPlan, LoginResponse } from "@types";
import { ApiError, dataOf, errorMessageOf } from "./apiResult";

/** 認証の公開設定（必須かどうか・利用可能なログイン方法）。 */
export async function fetchAuthConfig(): Promise<AuthConfig> {
  return dataOf(sdk.authConfig());
}

/** ログイン中のユーザー。未ログインなら null。 */
export async function fetchMe(): Promise<AuthUser | null> {
  const result = await sdk.authMe();
  if (result.response?.status === 401) return null;
  const data = await dataOf(Promise.resolve(result));
  return data.user;
}

/** 登録せずに匿名利用を開始する（無料プラン）。セッションが発行される。 */
export async function startAnonymousSession(): Promise<LoginResponse> {
  return dataOf(sdk.authAnonymous());
}

export async function loginAccount(email: string, secret: string): Promise<LoginResponse> {
  return dataOf(sdk.authLogin({ body: { email, password: secret } }));
}

export async function registerAccount(email: string, secret: string): Promise<LoginResponse> {
  return dataOf(sdk.authRegister({ body: { email, password: secret } }));
}

/** 匿名アカウントにメールアドレスとパスワードを連携する（データはそのまま引き継がれる）。 */
export async function linkAccount(email: string, secret: string): Promise<LoginResponse> {
  return dataOf(sdk.authLinkAccount({ body: { email, password: secret } }));
}

export async function logoutAccount(): Promise<void> {
  const { error, response } = await sdk.authLogout();
  const status = response?.status ?? 0;
  if (!response?.ok && status !== 401) {
    throw new ApiError(status, errorMessageOf(error) ?? "ログアウトに失敗しました");
  }
}

/** TOTP の2段階目（ログイン時のコード検証）。 */
export async function loginWithTotp(challenge: string, code: string): Promise<LoginResponse> {
  return dataOf(sdk.authLoginTotp({ body: { challenge, code } }));
}

/** マジックリンクの送信を依頼する。 */
export async function requestMagicLink(email: string): Promise<void> {
  await dataOf(sdk.authMagicLinkRequest({ body: { email } }));
}

/** メールで受け取ったマジックリンクのトークンを消費してログインする。 */
export async function consumeMagicLink(token: string): Promise<LoginResponse> {
  return dataOf(sdk.authMagicLinkConsume({ body: { token } }));
}

/** パスワード再設定リンクの送信を依頼する。 */
export async function requestPasswordReset(email: string): Promise<void> {
  await dataOf(sdk.authPasswordResetRequest({ body: { email } }));
}

/** パスワード再設定リンクのトークンを消費して新しいパスワードを設定する。 */
export async function consumePasswordReset(token: string, secret: string): Promise<void> {
  await dataOf(sdk.authPasswordResetConsume({ body: { token, password: secret } }));
}

/** 登録時の確認メールのトークンを消費してメール確認とログインを行う。 */
export async function verifyEmailAccount(token: string): Promise<LoginResponse> {
  return dataOf(sdk.authVerifyEmail({ body: { token } }));
}

/** TOTP 設定の開始（秘密と otpauth URL を受け取る）。 */
export async function setupTotp(): Promise<{ otpauth_url: string; secret: string }> {
  return dataOf(sdk.authTotpSetup());
}

/** TOTP を有効化する（アプリのコードで確認）。 */
export async function enableTotp(code: string): Promise<void> {
  await dataOf(sdk.authTotpEnable({ body: { code } }));
}

/** TOTP を無効化する（アプリのコードで確認）。 */
export async function disableTotp(code: string): Promise<void> {
  await dataOf(sdk.authTotpDisable({ body: { code } }));
}

/** 課金の状態（未設定なら billing_enabled=false）。 */
export async function fetchBillingPlan(): Promise<BillingPlan> {
  return dataOf(sdk.getBillingPlan());
}

/** Stripe Checkout の URL を作る。 */
export async function createBillingCheckout(): Promise<{ url: string }> {
  return dataOf(
    sdk.createBillingCheckout({
      body: {
        success_url: `${window.location.origin}/settings?billing=success`,
        cancel_url: `${window.location.origin}/settings?billing=cancel`,
      },
    }),
  );
}

/** 外部ログインの開始 URL（画面ごと遷移する。呼び出しではない）。 */
export function oauthStartUrl(provider: AuthOAuthStartData["path"]["provider"]): string {
  return client.buildUrl<AuthOAuthStartData>({
    url: "/api/auth/oauth/{provider}/start",
    path: { provider },
  });
}
