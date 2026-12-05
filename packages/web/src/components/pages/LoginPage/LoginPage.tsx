/**
 * LoginPage.tsx — ログイン画面（pages）。
 * メール＋パスワード（TOTP 2段階つき）、マジックリンク、Google / GitHub の
 * OAuth に対応する。利用できる方法は /api/auth/config の応答で出し分ける。
 * メール内のリンク（?magic=<token>）で開かれた場合はトークンを消費して
 * そのままログインする。ログインできたら onAuthenticated を呼ぶ。
 * 見た目は organisms/auth の部品に委ね、このファイルは状態と認証の配線だけを持つ。
 */
import { useEffect, useRef, useState } from "react";
import { Button, Col, Icon, Text } from "@components/atoms";
import {
  AuthModeTabs,
  AuthSentNotice,
  LoginBrandPanel,
  LoginFormPanel,
  MagicLinkForm,
  OAuthButtons,
  OAuthProviderKey,
  PasswordAuthForm,
  TotpAuthForm,
} from "@components/organisms/auth";
import { AuthConfig, LoginMode, LoginResponse } from "@types";
import {
  consumeMagicLink,
  loginAccount,
  loginWithTotp,
  registerAccount,
  requestMagicLink,
  stashInitialApiKey,
  startAnonymousSession,
  verifyEmailAccount,
} from "@utils";
import styles from "./LoginPage.css";

export interface LoginPageProps {
  config: AuthConfig;
  onAuthenticated: () => void;
  /** 起動時に捕捉したメールリンクのトークン（URL同期で消える前に AppPage が保持した値）。 */
  magic?: string | null;
  /** 起動時に捕捉した外部ログイン失敗の戻り（?auth_error= の値）。 */
  authError?: string | null;
  /** 起動時に捕捉したメール確認トークン（?verify= の値）。 */
  verify?: string | null;
  /** 起動時に捕捉した OAuth 後の TOTP チャレンジ（?totp_challenge= の値）。 */
  totpChallenge?: string | null;
}

export const LoginPage = ({
  config,
  onAuthenticated,
  magic,
  authError,
  verify,
  totpChallenge,
}: LoginPageProps) => {
  // AppPage が起動時に捕捉した値を優先する（URLは同期でパスだけに書き換え済みのことがある）。
  const [initialAuth] = useState(() => {
    const params =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search)
        : new URLSearchParams();
    return {
      magicToken: magic ?? params.get("magic"),
      authErrorValue: authError ?? params.get("auth_error"),
      verifyToken: verify ?? params.get("verify"),
      challengeValue: totpChallenge ?? params.get("totp_challenge"),
    };
  });
  const [mode, setMode] = useState<LoginMode>(() =>
    !initialAuth.authErrorValue && initialAuth.challengeValue ? "totp" : "login",
  );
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
      if (result.totp_required && result.challenge) {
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
      if (result.verification_required) {
        setMode("verifySent");
        return;
      }
      stashFromLoginResult(result);
      if (result.totp_required && result.challenge) {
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

  const handleSwitchMode = (next: "login" | "register") => {
    setMode(next);
    setError(null);
  };

  const handleOAuthSelect = (key: OAuthProviderKey) => {
    window.location.href = `/api/auth/oauth/${key}/start`;
  };

  const oauthProviders: readonly { key: "google" | "github"; label: string }[] = [
    ...(config.methods.google ? [{ key: "google" as const, label: "Google でログイン" }] : []),
    ...(config.methods.github ? [{ key: "github" as const, label: "GitHub でログイン" }] : []),
  ];

  return (
    <div className={styles.root}>
      <LoginBrandPanel />
      <LoginFormPanel mode={mode} error={error}>
        {mode === "login" || mode === "register" ? (
          <Col gap="md">
            <AuthModeTabs mode={mode} onChange={handleSwitchMode} />
            <PasswordAuthForm
              mode={mode}
              email={email}
              secret={secret}
              busy={busy}
              onEmailChange={setEmail}
              onSecretChange={setSecret}
              onSubmit={handlePasswordSubmit}
            />
            <OAuthButtons providers={oauthProviders} onSelect={handleOAuthSelect} />
            {config.methods.magic_link ? (
              <Button
                appearance="outline"
                tone="neutral"
                size="sm"
                onClick={() => setMode("magic")}
              >
                <Icon name="mail" size={15} />
                メールリンクでログイン
              </Button>
            ) : null}
            {config.methods.anonymous && mode === "login" ? (
              <>
                <Button
                  appearance="outline"
                  tone="neutral"
                  size="sm"
                  disabled={busy}
                  onClick={() => void handleAnonymousStart()}
                >
                  登録せずに使う（匿名・無料）
                </Button>
                <Text variant="caption">
                  匿名利用ではAI機能（AIチャット・画像の自動判定）は使えません（画像アップロード・MCP・申告データの生成は利用できます）
                </Text>
              </>
            ) : null}
          </Col>
        ) : null}

        {mode === "totp" ? (
          <TotpAuthForm
            code={code}
            busy={busy}
            onCodeChange={setCode}
            onSubmit={handleTotpSubmit}
            onRestart={() => setMode("login")}
          />
        ) : null}

        {mode === "magic" ? (
          <MagicLinkForm
            email={email}
            busy={busy}
            onEmailChange={setEmail}
            onSubmit={handleMagicSubmit}
            onBack={() => setMode("login")}
          />
        ) : null}

        {mode === "magicSent" ? (
          <AuthSentNotice variant="magicSent" onBack={() => setMode("login")} />
        ) : null}

        {mode === "verifySent" ? (
          <AuthSentNotice variant="verifySent" onBack={() => setMode("login")} />
        ) : null}
      </LoginFormPanel>
    </div>
  );
};

/**
 * サインアップ完了の応答に初回 API キーが含まれていれば、初回到達時の
 * MCP セットアップ表示用に預ける（平文はこの応答でしか受け取れない）。
 */
function stashFromLoginResult(result: LoginResponse): void {
  if (result.initial_api_key && result.user) {
    stashInitialApiKey(result.user.id, result.initial_api_key);
  }
}
