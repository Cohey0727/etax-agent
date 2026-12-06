/**
 * routing.test.ts — URLルーティングと認証クエリ捕捉の検証。
 * メールリンク（?magic=）や外部ログインの
 * 戻り（?auth_error=）は、アプリのURL同期でクエリが消える前に
 * parseAuthQuery で捕捉できなければならない。
 */
import { describe, expect, test } from "bun:test";
import { parseAuthQuery, parsePath, pathForView } from "../src/utils/routing";
import { AppView } from "../src/types";

const emptyAuthQuery = {
  magic: null,
  authError: null,
  verify: null,
  reset: null,
  totpChallenge: null,
};

describe("parseAuthQuery（認証クエリの捕捉）", () => {
  test("メールリンクのトークンを取り出す", () => {
    expect(parseAuthQuery("?magic=tok-123")).toEqual({ ...emptyAuthQuery, magic: "tok-123" });
  });

  test("外部ログイン失敗の戻りを取り出す", () => {
    expect(parseAuthQuery("?auth_error=access_denied")).toEqual({
      ...emptyAuthQuery,
      authError: "access_denied",
    });
  });

  test("両方ある場合は両方取り出す", () => {
    expect(parseAuthQuery("?magic=tok&auth_error=failed")).toEqual({
      ...emptyAuthQuery,
      magic: "tok",
      authError: "failed",
    });
  });

  test("メール確認トークンと OAuth 後の TOTP チャレンジを取り出す", () => {
    expect(parseAuthQuery("?verify=vtok")).toEqual({ ...emptyAuthQuery, verify: "vtok" });
    expect(parseAuthQuery("?totp_challenge=chal")).toEqual({
      ...emptyAuthQuery,
      totpChallenge: "chal",
    });
  });

  test("パスワード再設定トークンを取り出す", () => {
    expect(parseAuthQuery("?reset=rtok")).toEqual({ ...emptyAuthQuery, reset: "rtok" });
  });

  test("クエリが無ければすべて null", () => {
    expect(parseAuthQuery("")).toEqual(emptyAuthQuery);
    expect(parseAuthQuery("?filters=year")).toEqual(emptyAuthQuery);
  });

  test("URLエンコードされたトークンを復号して取り出す", () => {
    expect(parseAuthQuery("?magic=a%2Fb%3Dc").magic).toBe("a/b=c");
  });
});

describe("pathForView / parsePath", () => {
  test("画面と年度からパスを作り、読み戻せる", () => {
    const path = pathForView(AppView.Filing, 2025, "balance");
    expect(path).toBe("/accounts/2025/final-tax/balance");
    expect(parsePath(path)).toEqual({ view: AppView.Filing, year: 2025, filingTab: "balance" });
  });

  test("ルートパスは未知のパスとして null", () => {
    expect(parsePath("/")).toBeNull();
  });

  test("年非依存の /receipt は領収書画面として読める（PWAショートカットの着地先）", () => {
    expect(parsePath("/receipt")).toEqual({ view: AppView.Receipt, year: null, filingTab: null });
  });

  test("年度つきの領収書パスも読める", () => {
    expect(parsePath("/accounts/2026/receipt")).toEqual({
      view: AppView.Receipt,
      year: 2026,
      filingTab: null,
    });
    expect(pathForView(AppView.Receipt, 2026)).toBe("/accounts/2026/receipt");
  });
});
