/**
 * LoginPage.tsx — ログイン画面（pages）。
 * メール＋パスワード（TOTP 2段階つき）、マジックリンク、パスワード再設定、
 * Google / GitHub の OAuth に対応する。利用できる方法は /api/auth/config の
 * 応答で出し分ける。状態と認証の配線は hooks/useLoginFlow が持ち、この
 * ファイルはモードごとの表示の切り替えだけを行う。
 * 見た目は organisms/auth の部品に委ねる。
 */
import { ReactNode } from "react";
import { Button, Col, Icon } from "@components/atoms";
import {
  AuthModeTabs,
  AuthSentNotice,
  LoginBrandPanel,
  LoginFormPanel,
  MagicLinkForm,
  OAuthButtons,
  PasswordAuthForm,
  PasswordResetForm,
  PasswordResetRequestForm,
  TotpAuthForm,
} from "@components/organisms/auth";
import { AuthConfig } from "@types";
import { useLoginFlow } from "./hooks/useLoginFlow";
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
  /** 起動時に捕捉したパスワード再設定トークン（?reset= の値）。 */
  reset?: string | null;
  /** 起動時に捕捉した OAuth 後の TOTP チャレンジ（?totp_challenge= の値）。 */
  totpChallenge?: string | null;
}

export const LoginPage = ({
  config,
  onAuthenticated,
  magic,
  authError,
  verify,
  reset,
  totpChallenge,
}: LoginPageProps) => {
  const flow = useLoginFlow(
    config,
    {
      magic: magic ?? null,
      authError: authError ?? null,
      verify: verify ?? null,
      reset: reset ?? null,
      totpChallenge: totpChallenge ?? null,
    },
    onAuthenticated,
  );
  const { mode, busy, error } = flow;

  let content: ReactNode;
  switch (mode) {
    case "login":
    case "register":
      content = (
        <Col gap="md">
          <AuthModeTabs mode={mode} onChange={flow.handleSwitchMode} />
          <PasswordAuthForm
            mode={mode}
            email={flow.email}
            secret={flow.secret}
            busy={busy}
            onEmailChange={flow.setEmail}
            onSecretChange={flow.setSecret}
            onSubmit={flow.handlePasswordSubmit}
          />
          <OAuthButtons providers={flow.oauthProviders} onSelect={flow.handleOAuthSelect} />
          {config.methods.magic_link ? (
            <Button appearance="outline" tone="neutral" size="sm" onClick={flow.goToMagic}>
              <Icon name="mail" size={15} />
              メールリンクでログイン
            </Button>
          ) : null}
          {config.methods.magic_link && mode === "login" ? (
            <Button appearance="outline" tone="neutral" size="sm" onClick={flow.goToForgot}>
              パスワードを忘れた場合
            </Button>
          ) : null}
          {config.methods.anonymous && mode === "login" ? (
            <Button
              appearance="outline"
              tone="neutral"
              size="sm"
              disabled={busy}
              onClick={() => void flow.handleAnonymousStart()}
            >
              登録せずに使う（匿名・無料）
            </Button>
          ) : null}
        </Col>
      );
      break;
    case "totp":
      content = (
        <TotpAuthForm
          code={flow.code}
          busy={busy}
          onCodeChange={flow.setCode}
          onSubmit={flow.handleTotpSubmit}
          onRestart={flow.goToLogin}
        />
      );
      break;
    case "magic":
      content = (
        <MagicLinkForm
          email={flow.email}
          busy={busy}
          onEmailChange={flow.setEmail}
          onSubmit={flow.handleMagicSubmit}
          onBack={flow.goToLogin}
        />
      );
      break;
    case "magicSent":
      content = <AuthSentNotice variant="magicSent" onBack={flow.goToLogin} />;
      break;
    case "verifySent":
      content = <AuthSentNotice variant="verifySent" onBack={flow.goToLogin} />;
      break;
    case "forgot":
      content = (
        <PasswordResetRequestForm
          email={flow.email}
          busy={busy}
          onEmailChange={flow.setEmail}
          onSubmit={flow.handleForgotSubmit}
          onBack={flow.goToLogin}
        />
      );
      break;
    case "forgotSent":
      content = <AuthSentNotice variant="forgotSent" onBack={flow.goToLogin} />;
      break;
    case "reset":
      content = (
        <PasswordResetForm
          secret={flow.secret}
          busy={busy}
          onSecretChange={flow.setSecret}
          onSubmit={flow.handleResetSubmit}
        />
      );
      break;
    default: {
      const unreachable: never = mode;
      content = unreachable;
    }
  }

  return (
    <div className={styles.root}>
      <LoginBrandPanel />
      <LoginFormPanel mode={mode} error={error}>
        {content}
      </LoginFormPanel>
    </div>
  );
};
