import { useEffect, useRef, useState } from "react";
import { OAuthProviderKey } from "@components/organisms/auth";
import { AuthConfig, LoginMode, LoginResponse } from "@types";
import {
  consumeMagicLink,
  consumePasswordReset,
  loginAccount,
  loginWithTotp,
  oauthStartUrl,
  registerAccount,
  requestMagicLink,
  requestPasswordReset,
  stashInitialApiKey,
  startAnonymousSession,
  verifyEmailAccount,
} from "@utils";

/** 起動時に捕捉した認証系クエリの値（AppPage 経由で渡される）。 */
export interface LoginFlowTokens {
  magic: string | null;
  authError: string | null;
  verify: string | null;
  reset: string | null;
  totpChallenge: string | null;
}

/**
 * useLoginFlow.ts — ログイン画面の状態と認証の配線（LoginPage 用フック）。
 *
 * モード・入力値・送信処理を持ち、画面側は表示の切り替えだけを行う。
 * メールのリンク（?magic= / ?verify=）で開かれた場合は、初回描画後に
 * トークンを消費してログインする。
 */
export const useLoginFlow = (
  config: AuthConfig,
  tokens: LoginFlowTokens,
  onAuthenticated: () => void,
) => {
  // AppPage が起動時に捕捉した値を優先する（URLは同期でパスだけに書き換え済みのことがある）。
  const [initialAuth] = useState(() => {
    const params =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search)
        : new URLSearchParams();
    return {
      magicToken: tokens.magic ?? params.get("magic"),
      authErrorValue: tokens.authError ?? params.get("auth_error"),
      verifyToken: tokens.verify ?? params.get("verify"),
      resetToken: tokens.reset ?? params.get("reset"),
      challengeValue: tokens.totpChallenge ?? params.get("totp_challenge"),
    };
  });
  const [mode, setMode] = useState<LoginMode>(() => {
    if (initialAuth.authErrorValue) return "login";
    if (initialAuth.challengeValue) return "totp";
    if (initialAuth.resetToken) return "reset";
    return "login";
  });
  const [email, setEmail] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState(() =>
    !initialAuth.authErrorValue && initialAuth.challengeValue ? initialAuth.challengeValue : "",
  );
  const [busy, setBusy] = useState(
    () =>
      !initialAuth.authErrorValue &&
      !initialAuth.challengeValue &&
      Boolean(initialAuth.verifyToken || initialAuth.magicToken),
  );
  const [error, setError] = useState<string | null>(() =>
    initialAuth.authErrorValue ? "外部ログインに失敗しました。もう一度お試しください。" : null,
  );
  const consumedRef = useRef(false);

  // メールのリンクから開かれた場合: トークンを消費してログインする。
  useEffect(() => {
    if (consumedRef.current) return;
    consumedRef.current = true;
    const { magicToken, authErrorValue, verifyToken, challengeValue } = initialAuth;
    if (authErrorValue || challengeValue) return;
    // ログイン結果を受ける共通処理（TOTP 有効ならコード入力へ）
    const acceptLogin = (result: LoginResponse) => {
      stashFromLoginResult(result);
      if ("totp_required" in result) {
        setChallenge(result.challenge);
        setMode("totp");
        return;
      }
      onAuthenticated();
    };
    if (verifyToken) {
      verifyEmailAccount(verifyToken)
        .then(acceptLogin)
        .catch(() => {
          setError("確認リンクが無効か期限切れです。お手数ですが、もう一度登録してください。");
        })
        .finally(() => setBusy(false));
      return;
    }
    if (!magicToken) return;
    consumeMagicLink(magicToken)
      .then(acceptLogin)
      .catch(() => {
        setError("ログインリンクが無効か期限切れです。新しいリンクを送ってください。");
        setMode("magic");
      })
      .finally(() => setBusy(false));
  }, [initialAuth, onAuthenticated]);

  const handlePasswordSubmit = async () => {
    setBusy(true);
    setError(null);
    try {
      const result =
        mode === "register"
          ? await registerAccount(email, secret)
          : await loginAccount(email, secret);
      if ("verification_required" in result) {
        setMode("verifySent");
        return;
      }
      stashFromLoginResult(result);
      if ("totp_required" in result) {
        setChallenge(result.challenge);
        setMode("totp");
        return;
      }
      onAuthenticated();
    } catch (e) {
      setError(e instanceof Error ? e.message : "ログインに失敗しました");
    } finally {
      setBusy(false);
    }
  };

  const handleTotpSubmit = async () => {
    setBusy(true);
    setError(null);
    try {
      await loginWithTotp(challenge, code);
      onAuthenticated();
    } catch (e) {
      setError(e instanceof Error ? e.message : "コードの確認に失敗しました");
    } finally {
      setBusy(false);
    }
  };

  const handleAnonymousStart = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await startAnonymousSession();
      stashFromLoginResult(result);
      onAuthenticated();
    } catch (e) {
      setError(e instanceof Error ? e.message : "匿名利用を開始できませんでした");
    } finally {
      setBusy(false);
    }
  };

  const handleMagicSubmit = async () => {
    setBusy(true);
    setError(null);
    try {
      await requestMagicLink(email);
      setMode("magicSent");
    } catch (e) {
      setError(e instanceof Error ? e.message : "送信に失敗しました");
    } finally {
      setBusy(false);
    }
  };

  const handleForgotSubmit = async () => {
    setBusy(true);
    setError(null);
    try {
      await requestPasswordReset(email);
      setMode("forgotSent");
    } catch (e) {
      setError(e instanceof Error ? e.message : "送信に失敗しました");
    } finally {
      setBusy(false);
    }
  };

  const handleResetSubmit = async () => {
    const token = initialAuth.resetToken;
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await consumePasswordReset(token, secret);
      setSecret("");
      setMode("login");
    } catch (e) {
      setError(e instanceof Error ? e.message : "再設定に失敗しました");
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchMode = (next: "login" | "register") => {
    setMode(next);
    setError(null);
  };

  const handleOAuthSelect = (key: OAuthProviderKey) => {
    window.location.href = oauthStartUrl(key);
  };

  const oauthProviders: readonly { key: "google" | "github"; label: string }[] = [
    ...(config.methods.google ? [{ key: "google" as const, label: "Google でログイン" }] : []),
    ...(config.methods.github ? [{ key: "github" as const, label: "GitHub でログイン" }] : []),
  ];

  return {
    mode,
    email,
    secret,
    code,
    busy,
    error,
    oauthProviders,
    setEmail,
    setSecret,
    setCode,
    goToLogin: () => setMode("login"),
    goToMagic: () => setMode("magic"),
    goToForgot: () => setMode("forgot"),
    handleSwitchMode,
    handlePasswordSubmit,
    handleTotpSubmit,
    handleAnonymousStart,
    handleMagicSubmit,
    handleForgotSubmit,
    handleResetSubmit,
    handleOAuthSelect,
  };
};

/**
 * サインアップ完了の応答に初回 API キーが含まれていれば、初回到達時の
 * MCP セットアップ表示用に預ける（平文はこの応答でしか受け取れない）。
 */
function stashFromLoginResult(result: LoginResponse): void {
  if ("user" in result && result.initial_api_key) {
    stashInitialApiKey(result.user.id, result.initial_api_key);
  }
}
