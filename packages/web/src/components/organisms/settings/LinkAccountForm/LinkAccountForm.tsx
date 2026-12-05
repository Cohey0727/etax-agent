/**
 * LinkAccountForm.tsx — 匿名アカウントへのアカウント連携フォーム（organisms/settings）。
 * メールアドレスとパスワードを紐付けると、匿名ユーザーのデータそのままで
 * ログインできるようになる。SaaS 運用では確認メールが送られ、リンクを
 * 開くまで連携は完了しない。
 */
import { useState } from "react";
import { Button, Col, Input, Row, Text } from "@components/atoms";
import { PasswordField } from "@components/molecules";
import { linkAccount } from "@utils";

type LinkAccountFormProps = {
  /** 連携が即時に完了したとき（自己ホスト運用）。アカウント表示の再読み込み用。 */
  onLinked: () => void;
  /** 確認メール送信など、利用者に出す文言ができたとき。 */
  onMessage: (message: string) => void;
};

export const LinkAccountForm = ({ onLinked, onMessage }: LinkAccountFormProps) => {
  const [email, setEmail] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);

  const handleLink = async () => {
    setBusy(true);
    try {
      const res = await linkAccount(email, secret);
      if ("verification_required" in res) {
        onMessage("確認メールを送信しました。メール内のリンクを開くと連携が完了します");
      } else {
        onMessage("アカウントを連携しました");
        onLinked();
      }
    } catch (e) {
      onMessage(e instanceof Error ? e.message : "アカウント連携に失敗しました");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Col gap="sm">
      <Text variant="statLabel">アカウント連携</Text>
      <Text variant="caption">
        メールアドレスとパスワードを連携すると、これまでのデータそのままでログインできるようになります。2要素認証も設定できるようになります。
      </Text>
      <Input
        type="email"
        placeholder="メールアドレス"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <PasswordField
        label="パスワード"
        placeholder="8文字以上"
        value={secret}
        onChange={(e) => setSecret(e.target.value)}
      />
      <Row gap="sm">
        <Button
          size="sm"
          onClick={handleLink}
          disabled={busy || !email.includes("@") || secret.length < 8}
          disabledReason={
            busy ? "処理中です" : "メールアドレスと8文字以上のパスワードを入力してください"
          }
        >
          連携する
        </Button>
      </Row>
    </Col>
  );
};
