/**
 * oauthGateway.test.ts — OAuth プロバイダ応答の zod 検証の検証。
 * ネットワーク境界（fetch）だけを差し替え、gateway の実実装が
 * 検証済みの値だけを返し、不正な応答を Error にすることを確認する。
 */
import { describe, expect, spyOn, test } from "bun:test";
import { exchangeOAuthCode, fetchOAuthProfile } from "../src/gateways/oauthGateway";

async function withFetch<T>(handler: (url: string) => Response, run: () => Promise<T>): Promise<T> {
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (input: unknown) =>
    handler(String(input))) as typeof fetch);
  try {
    return await run();
  } finally {
    fetchSpy.mockRestore();
  }
}

const exchangeInput = {
  clientId: "client-id",
  clientSecret: "client-secret",
  code: "auth-code",
  redirectUri: "https://example.test/api/auth/oauth/google/callback",
};

describe("exchangeOAuthCode", () => {
  test("access_token が返れば検証して返す", async () => {
    const token = await withFetch(
      () => Response.json({ access_token: "ya29.token", token_type: "Bearer" }),
      () => exchangeOAuthCode("google", exchangeInput),
    );
    expect(token).toBe("ya29.token");
  });

  test("access_token のない応答は Error になる", async () => {
    await expect(
      withFetch(
        () => Response.json({ error: "invalid_grant" }),
        () => exchangeOAuthCode("google", exchangeInput),
      ),
    ).rejects.toThrow("access_token が返りませんでした");
  });

  test("HTTP エラーはステータスつきの Error になる", async () => {
    await expect(
      withFetch(
        () => new Response("bad request", { status: 400 }),
        () => exchangeOAuthCode("github", exchangeInput),
      ),
    ).rejects.toThrow("token exchange failed: 400");
  });
});

describe("fetchOAuthProfile", () => {
  test("Google: 検証済みメールなら sub とメールを返す", async () => {
    const profile = await withFetch(
      () =>
        Response.json({ sub: "12345", email: "User@Example.com", email_verified: true }),
      () => fetchOAuthProfile("google", "token"),
    );
    expect(profile).toEqual({ providerUserId: "12345", email: "user@example.com" });
  });

  test("Google: メール未検証なら Error になる", async () => {
    await expect(
      withFetch(
        () => Response.json({ sub: "12345", email: "user@example.com", email_verified: false }),
        () => fetchOAuthProfile("google", "token"),
      ),
    ).rejects.toThrow("検証済みのメールアドレスが取得できませんでした");
  });

  test("Google: 形式の壊れた応答は Error になる", async () => {
    await expect(
      withFetch(
        () => Response.json({ sub: 42, email: null }),
        () => fetchOAuthProfile("google", "token"),
      ),
    ).rejects.toThrow("検証済みのメールアドレスが取得できませんでした");
  });

  test("GitHub: 検証済みのプライマリメールを選ぶ", async () => {
    const profile = await withFetch(
      (url) =>
        url.endsWith("/user/emails")
          ? Response.json([
              { email: "sub@example.com", primary: false, verified: true },
              { email: "Main@Example.com", primary: true, verified: true },
            ])
          : Response.json({ id: 777, login: "octocat" }),
      () => fetchOAuthProfile("github", "token"),
    );
    expect(profile).toEqual({ providerUserId: "777", email: "main@example.com" });
  });

  test("GitHub: 検証済みメールがなければ Error になる", async () => {
    await expect(
      withFetch(
        (url) =>
          url.endsWith("/user/emails")
            ? Response.json([{ email: "main@example.com", primary: true, verified: false }])
            : Response.json({ id: 777 }),
        () => fetchOAuthProfile("github", "token"),
      ),
    ).rejects.toThrow("検証済みのメールアドレスが取得できませんでした");
  });
});
