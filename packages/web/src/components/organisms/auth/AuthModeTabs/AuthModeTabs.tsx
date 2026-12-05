import { Button, Row } from "@components/atoms";
import { PasswordAuthMode } from "@components/organisms/auth/PasswordAuthForm";
import styles from "./AuthModeTabs.css";

export interface AuthModeTabsProps {
  mode: PasswordAuthMode;
  onChange: (mode: PasswordAuthMode) => void;
}

const authModeTabs: readonly { key: PasswordAuthMode; label: string }[] = [
  { key: "login", label: "ログイン" },
  { key: "register", label: "新規登録" },
];

/**
 * AuthModeTabs — ログイン／新規登録の切り替えピル（organisms/auth）。
 * 選択中はアクセントで満たされ、切り替えのたびに小さく弾む（Button の tab 系バリアント）。
 */
export const AuthModeTabs = ({ mode, onChange }: AuthModeTabsProps) => {
  return (
    <Row gap="none" className={styles.root} role="tablist">
      {authModeTabs.map((tab) => (
        <Button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={mode === tab.key}
          appearance={mode === tab.key ? "filled" : "plain"}
          tone={mode === tab.key ? "accent" : "muted"}
          shape="pill"
          size="md"
          className={styles.tab}
          onClick={() => onChange(tab.key)}
        >
          {tab.label}
        </Button>
      ))}
    </Row>
  );
};
