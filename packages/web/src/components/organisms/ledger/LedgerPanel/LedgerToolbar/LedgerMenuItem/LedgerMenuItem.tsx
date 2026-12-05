import { ReactNode } from "react";
import { Icon, IconName, Row } from "@components/atoms";
import styles from "./LedgerMenuItem.css";

export interface LedgerMenuItemProps {
  icon: IconName;
  onSelect: () => void;
  children: ReactNode;
}

/** 帳簿のツールバーのドロップダウンメニューの項目（アイコン＋ラベル）。 */
export const LedgerMenuItem = ({ icon, onSelect, children }: LedgerMenuItemProps) => (
  <Row
    as="button"
    gap="sm"
    align="center"
    wrap="never"
    type="button"
    role="menuitem"
    className={styles.menuItem}
    onClick={onSelect}
  >
    <Icon name={icon} size={16} />
    {children}
  </Row>
);
