import { ReactNode } from "react";
import { Col, Row, Text } from "@components/atoms";
import { AlertBox } from "@components/molecules";
import { LoginMode } from "@types";
import styles from "./LoginFormPanel.css";

export interface LoginFormPanelProps {
  mode: LoginMode;
  error: string | null;
  children: ReactNode;
}

// モードごとの見出し。列挙分岐はこのマッピング表に寄せる。
const modeHeadings: Record<LoginMode, { title: string; caption: string }> = {
  login: { title: "ログイン", caption: "おかえりなさい。続きから始められます。" },
  register: { title: "アカウント作成", caption: "メールアドレスとパスワードで登録できます。" },
  totp: {
    title: "2段階認証",
    caption: "Authenticator アプリに表示される6桁のコードを入力してください。",
  },
  magic: {
    title: "メールリンクでログイン",
    caption: "パスワードなしで、メールに届くリンクからログインできます。",
  },
  magicSent: { title: "メールを送りました", caption: "受信トレイを確認してください。" },
  verifySent: { title: "確認メールを送りました", caption: "受信トレイを確認してください。" },
  forgot: {
    title: "パスワードの再設定",
    caption: "登録メールアドレスに再設定リンクを送ります。",
  },
  forgotSent: { title: "メールを送りました", caption: "受信トレイを確認してください。" },
  reset: { title: "新しいパスワード", caption: "新しいパスワードを設定してください。" },
};

/**
 * LoginFormPanel — ログイン画面の右側フォームパネル（organisms/auth）。
 * 白カードに見出し・エラー・モード別の中身・フッター注記を収める。
 * 中身はモード切替のたびに弾んで入れ替わる。
 */
export const LoginFormPanel = ({ mode, error, children }: LoginFormPanelProps) => {
  const heading = modeHeadings[mode];
  return (
    <Row as="section" gap="none" align="center" justify="center" className={styles.root}>
      <div className={styles.card}>
        <Col gap="lg">
          <Col gap="sm">
            <Text variant="title">{heading.title}</Text>
            <Text variant="caption" className={styles.caption}>
              {heading.caption}
            </Text>
          </Col>
          {error ? (
            <div className={styles.errorWrap}>
              <AlertBox variant="error">{error}</AlertBox>
            </div>
          ) : null}
          <div key={mode} className={styles.modeContent}>
            {children}
          </div>
        </Col>
      </div>
    </Row>
  );
};
