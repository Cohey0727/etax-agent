import { FormEvent } from "react";
import { Button, Col, Icon, LoadingCircle } from "@components/atoms";
import { FormField } from "@components/molecules";
import styles from "./PasswordResetRequestForm.css";

export interface PasswordResetRequestFormProps {
  email: string;
  busy: boolean;
  onEmailChange: (value: string) => void;
  onSubmit: () => void;
  onBack: () => void;
}

/**
 * PasswordResetRequestForm — パスワード再設定リンクの送信フォーム（organisms/auth）。
 */
export const PasswordResetRequestForm = ({
  email,
  busy,
  onEmailChange,
  onSubmit,
  onBack,
}: PasswordResetRequestFormProps) => {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };
  return (
    <form onSubmit={handleSubmit}>
      <Col gap="md">
        <FormField
          id="auth-reset-email"
          label="メールアドレス"
          icon="mail"
          size="lg"
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          autoComplete="email"
        />
        <Button
          type="submit"
          size="md"
          className={styles.submit}
          disabled={busy || !email}
          disabledReason={
            busy ? "送信中です" : !email ? "メールアドレスを入力してください" : undefined
          }
        >
          {busy ? (
            <>
              <LoadingCircle />
              送信中…
            </>
          ) : (
            <>
              <Icon name="send" size={16} />
              再設定リンクを送る
            </>
          )}
        </Button>
        <Button type="button" appearance="outline" tone="neutral" size="sm" onClick={onBack}>
          パスワードでログイン
        </Button>
      </Col>
    </form>
  );
};
