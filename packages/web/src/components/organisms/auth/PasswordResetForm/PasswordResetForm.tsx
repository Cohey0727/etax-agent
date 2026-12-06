import { FormEvent } from "react";
import { Button, Col, LoadingCircle } from "@components/atoms";
import { PasswordField } from "@components/molecules";
import styles from "./PasswordResetForm.css";

export interface PasswordResetFormProps {
  secret: string;
  busy: boolean;
  onSecretChange: (value: string) => void;
  onSubmit: () => void;
}

/**
 * PasswordResetForm — メールリンクから開く新しいパスワードの設定フォーム（organisms/auth）。
 */
export const PasswordResetForm = ({
  secret,
  busy,
  onSecretChange,
  onSubmit,
}: PasswordResetFormProps) => {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };
  return (
    <form onSubmit={handleSubmit}>
      <Col gap="md">
        <PasswordField
          id="auth-reset-password"
          label="新しいパスワード"
          size="lg"
          placeholder="8文字以上"
          value={secret}
          onChange={(e) => onSecretChange(e.target.value)}
          autoComplete="new-password"
        />
        <Button
          type="submit"
          size="md"
          className={styles.submit}
          disabled={busy || secret.length < 8}
          disabledReason={
            busy ? "処理中です" : secret.length < 8 ? "8文字以上で入力してください" : undefined
          }
        >
          {busy ? (
            <>
              <LoadingCircle />
              設定中…
            </>
          ) : (
            "パスワードを再設定する"
          )}
        </Button>
      </Col>
    </form>
  );
};
