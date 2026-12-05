/**
 * oauthFlow.ts — Google / GitHub の OAuth ログインの共通部品（services/auth）。
 * クライアントID/シークレットが環境変数に揃ったプロバイダだけ有効になる
 * （未設定なら開始時点で 503、画面側も設定 API を見てボタンを出さない）。
 */
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { OAuthProviderName, exchangeOAuthCode } from "../../gateways/oauthGateway";
import { publicBaseUrl } from "../../lib/publicUrl";

/**
 * OAuth state を発行したブラウザに紐付ける Cookie。state は署名つきだが
 * それだけでは他人のブラウザで開始したフローを踏ませるログイン CSRF が
 * 成立するため、開始時に Cookie へ同じ値を置き、callback で一致を必須にする。
 */
export const OAUTH_STATE_COOKIE = "etax_oauth_state";

/** OAuth state（とその Cookie）の有効期間。開始から callback までに許す時間。 */
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

/**
 * ネイティブアプリから開始したフローの戻り先。アプリはカスタムスキームで
 * 結果（セッショントークン / TOTP チャレンジ / エラー）を受け取る。戻り先は
 * この固定値と完全一致する場合だけ許可し、任意の URL は受け付けない
 * （オープンリダイレクト防止）。開始時に Cookie へ印を置き、callback で読む。
 */
export const NATIVE_APP_RETURN_URL = "etaxagent://auth-callback";
export const OAUTH_APP_RETURN_COOKIE = "etax_oauth_app_return";

interface ProviderConfig {
  clientIdEnv: string;
  clientSecretEnv: string;
  authorizeUrl: string;
  scope: string;
}

/** プロバイダごとの認可エンドポイントと資格情報の環境変数名。 */
export const oauthProviders: Record<OAuthProviderName, ProviderConfig> = {
  google: {
    clientIdEnv: "GOOGLE_CLIENT_ID",
    clientSecretEnv: "GOOGLE_CLIENT_SECRET",
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    scope: "openid email profile",
  },
  github: {
    clientIdEnv: "GITHUB_CLIENT_ID",
    clientSecretEnv: "GITHUB_CLIENT_SECRET",
    authorizeUrl: "https://github.com/login/oauth/authorize",
    scope: "read:user user:email",
  },
};

/** クライアントID/シークレットが環境変数に揃っているか。 */
export function oauthConfigured(provider: OAuthProviderName): boolean {
  const config = oauthProviders[provider];
  return Boolean(process.env[config.clientIdEnv] && process.env[config.clientSecretEnv]);
}

/** パスの :provider を対応プロバイダに絞る。未対応は 404。 */
export function providerFromParam(c: Context): OAuthProviderName {
  const provider = c.req.param("provider");
  if (provider === "google" || provider === "github") return provider;
  throw new HTTPException(404, { message: "不明なプロバイダです" });
}

/**
 * redirect_uri の組み立てには設定済みの公開オリジンだけを使う。
 * Host / Origin ヘッダは汚染され得るため使わない。
 * 未設定なら安全な redirect_uri を作れないので null を返す。
 */
export function redirectUri(provider: OAuthProviderName): string | null {
  const base = publicBaseUrl();
  return base ? `${base}/api/auth/oauth/${provider}/callback` : null;
}

/** 認可コードをアクセストークンに交換する。 */
export async function exchangeCode(provider: OAuthProviderName, code: string): Promise<string> {
  const config = oauthProviders[provider];
  const uri = redirectUri(provider);
  if (!uri) throw new Error("公開オリジンが設定されていません");
  return exchangeOAuthCode(provider, {
    clientId: process.env[config.clientIdEnv] as string,
    clientSecret: process.env[config.clientSecretEnv] as string,
    code,
    redirectUri: uri,
  });
}
