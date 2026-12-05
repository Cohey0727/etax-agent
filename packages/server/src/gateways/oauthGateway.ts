/**
 * oauthGateway.ts — OAuth プロバイダ（Google / GitHub）の外部 API 接続点（gateways）。
 *
 * トークン交換とプロフィール取得の fetch はここに閉じ、応答は全て
 * zod で検証してから返す。検証に失敗した場合は理由を添えた Error を
 * 投げ、呼び出し側（usecases/authOAuth）がログイン失敗として扱う。
 */
import { z } from "@hono/zod-openapi";

/** OAuth プロバイダへの各リクエストの上限時間。 */
const OAUTH_REQUEST_TIMEOUT_MS = 15_000;

export type OAuthProviderName = "google" | "github";

const TOKEN_URLS: Record<OAuthProviderName, string> = {
  google: "https://oauth2.googleapis.com/token",
  github: "https://github.com/login/oauth/access_token",
};

const GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
const GITHUB_USER_URL = "https://api.github.com/user";
const GITHUB_EMAILS_URL = "https://api.github.com/user/emails";

const tokenResponseSchema = z.object({ access_token: z.string().min(1) });

const googleUserinfoSchema = z.object({
  sub: z.string().min(1),
  email: z.string().min(1),
  email_verified: z.boolean(),
});

const githubUserSchema = z.object({ id: z.number() });

const githubEmailsSchema = z.array(
  z.object({ email: z.string().min(1), primary: z.boolean(), verified: z.boolean() }),
);

export interface OAuthProfile {
  providerUserId: string;
  email: string;
}

/** 認可コードをアクセストークンへ交換する。失敗したら理由つきで投げる。 */
export async function exchangeOAuthCode(
  provider: OAuthProviderName,
  input: { clientId: string; clientSecret: string; code: string; redirectUri: string },
): Promise<string> {
  const res = await fetch(TOKEN_URLS[provider], {
    method: "POST",
    signal: AbortSignal.timeout(OAUTH_REQUEST_TIMEOUT_MS),
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      client_id: input.clientId,
      client_secret: input.clientSecret,
      code: input.code,
      redirect_uri: input.redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new Error(`token exchange failed: ${res.status}`);
  const parsed = tokenResponseSchema.safeParse(await res.json().catch(() => null));
  if (!parsed.success) throw new Error("access_token が返りませんでした");
  return parsed.data.access_token;
}

/** アクセストークンでプロフィール（外部IDと検証済みメール）を引く。 */
export async function fetchOAuthProfile(
  provider: OAuthProviderName,
  accessToken: string,
): Promise<OAuthProfile> {
  const headers = { Authorization: `Bearer ${accessToken}`, Accept: "application/json" };
  if (provider === "google") {
    const res = await fetch(GOOGLE_USERINFO_URL, {
      headers,
      signal: AbortSignal.timeout(OAUTH_REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`userinfo failed: ${res.status}`);
    const parsed = googleUserinfoSchema.safeParse(await res.json().catch(() => null));
    if (!parsed.success || parsed.data.email_verified !== true) {
      throw new Error("検証済みのメールアドレスが取得できませんでした");
    }
    return { providerUserId: parsed.data.sub, email: parsed.data.email.toLowerCase() };
  }
  const userRes = await fetch(GITHUB_USER_URL, {
    headers,
    signal: AbortSignal.timeout(OAUTH_REQUEST_TIMEOUT_MS),
  });
  if (!userRes.ok) throw new Error(`github user failed: ${userRes.status}`);
  const user = githubUserSchema.safeParse(await userRes.json().catch(() => null));
  if (!user.success) throw new Error("GitHub のユーザーIDが取得できませんでした");
  const emailsRes = await fetch(GITHUB_EMAILS_URL, {
    headers,
    signal: AbortSignal.timeout(OAUTH_REQUEST_TIMEOUT_MS),
  });
  if (!emailsRes.ok) throw new Error(`github emails failed: ${emailsRes.status}`);
  const emails = githubEmailsSchema.safeParse(await emailsRes.json().catch(() => null));
  const primary = emails.success
    ? (emails.data.find((e) => e.primary && e.verified) ?? emails.data.find((e) => e.verified))
    : undefined;
  if (!primary) throw new Error("検証済みのメールアドレスが取得できませんでした");
  return { providerUserId: String(user.data.id), email: primary.email.toLowerCase() };
}
