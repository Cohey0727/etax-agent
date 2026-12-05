import { Fragment } from "react";
import { Button, Col, Icon, IconName, Logo, Row, Select, Text } from "@components/atoms";
import { AppView } from "@types";
import styles from "./AppSidebarNav.css";
import { yearSelectOptions } from "./AppSidebarNav.utils";

export interface AppSidebarNavProps<NavChildKey extends string> {
  /** true ならブランド・年度・子項目まで出す展開表示、false ならアイコンだけのレール。 */
  expanded: boolean;
  /** サイドバーに出す画面。 */
  views: readonly { id: AppView; label: string; icon: IconName }[];
  activeView: AppView;
  years: readonly number[];
  selectedYear: number;
  onYearChange: (year: number) => void;
  /** 取引がまだ無い年度を追加する（追加と同時にその年度へ切り替わる）。 */
  onAddYear?: (year: number) => void;
  dataSource: string;
  transactionCount: number;
  onViewChange: (view: AppView) => void;
  /** 画面にぶら下がる子項目（確定申告のタブなど）。 */
  navChildren?: readonly { view: AppView; key: NavChildKey; label: string }[];
  /** 選択中の子項目の key。親画面がアクティブなときだけハイライトする。 */
  activeNavChildKey?: NavChildKey | null;
  onNavChildSelect: (view: AppView, key: NavChildKey) => void;
}

/** アプリ枠の左サイドバーの中身（ブランド・画面ナビ・対象年・表示中のデータ）。 */
export const AppSidebarNav = <NavChildKey extends string>({
  expanded,
  views,
  activeView,
  years,
  selectedYear,
  onYearChange,
  onAddYear,
  dataSource,
  transactionCount,
  onViewChange,
  navChildren,
  activeNavChildKey,
  onNavChildSelect,
}: AppSidebarNavProps<NavChildKey>) => {
  // 年度の追加はセレクタの中の選択肢で行う（最大年度+1 / 最小年度-1）。
  const yearOptions = yearSelectOptions(years, selectedYear);
  const handleYearSelect = (raw: string) => {
    if (raw.startsWith("add:")) {
      onAddYear?.(Number(raw.slice("add:".length)));
    } else {
      onYearChange(Number(raw));
    }
  };
  if (!expanded) {
    return (
      <Col gap="lg" align="center" className={styles.railInner}>
        <Row gap="none" align="center" justify="center" className={styles.brandMark}>
          <Logo variant="icon" size={40} />
        </Row>
        <nav aria-label="メインナビゲーション">
          <Col gap="sm" align="center">
            {views.map((view) => (
              <Button
                key={view.id}
                appearance={view.id === activeView ? "filled" : "plain"}
                tone={view.id === activeView ? "accent" : "whiteSubtle"}
                block
                size="sm"
                onClick={() => onViewChange(view.id)}
                title={view.label}
                aria-label={view.label}
                aria-current={view.id === activeView ? "page" : undefined}
              >
                <Icon name={view.icon} size={19} />
              </Button>
            ))}
          </Col>
        </nav>
      </Col>
    );
  }
  return (
    <Col gap="lg" className={styles.sidebarInner}>
      <Row gap="sm" align="center">
        <Row gap="none" align="center" justify="center" className={styles.brandMark}>
          <Logo variant="icon" size={40} />
        </Row>
        <Col gap="none">
          <Text variant="sectionTitle" className={styles.brandTitle}>
            eTaxAgent
          </Text>
          <Text variant="caption" className={styles.brandCaption}>
            確定申告 準備ツール
          </Text>
        </Col>
      </Row>
      <nav aria-label="メインナビゲーション">
        <Col gap="sm">
          {views.map((view) => {
            const children = (navChildren ?? []).filter((child) => child.view === view.id);
            return (
              <Fragment key={view.id}>
                {view.id === AppView.Filing ? (
                  <Col gap="sm">
                    <Text variant="statLabel" className={styles.dataLabel}>
                      対象年
                    </Text>
                    <Select
                      className={styles.yearSelect}
                      value={selectedYear}
                      onChange={(e) => handleYearSelect(e.target.value)}
                      aria-label="対象年"
                    >
                      {onAddYear ? (
                        <option value={`add:${yearOptions.nextYear}`}>
                          {yearOptions.nextYear}年分を追加
                        </option>
                      ) : null}
                      {yearOptions.years.map((year) => (
                        <option key={year} value={year}>
                          {year}年分
                        </option>
                      ))}
                      {onAddYear ? (
                        <option value={`add:${yearOptions.prevYear}`}>
                          {yearOptions.prevYear}年分を追加
                        </option>
                      ) : null}
                    </Select>
                  </Col>
                ) : null}
                <Button
                  appearance={view.id === activeView ? "filled" : "plain"}
                  tone={view.id === activeView ? "accent" : "whiteSubtle"}
                  block
                  size="md"
                  aria-current={view.id === activeView ? "page" : undefined}
                  onClick={() => onViewChange(view.id)}
                >
                  <Icon name={view.icon} />
                  {view.label}
                </Button>
                {children.length > 0 ? (
                  <div className={styles.navChildren}>
                    <Col gap="sm">
                      {children.map((child) => {
                        const childActive =
                          view.id === activeView && child.key === activeNavChildKey;
                        return (
                          <Button
                            key={child.key}
                            appearance={childActive ? "filled" : "plain"}
                            tone={childActive ? "accent" : "whiteSubtle"}
                            block
                            size="sm"
                            aria-current={childActive ? "page" : undefined}
                            onClick={() => onNavChildSelect(view.id, child.key)}
                          >
                            {child.label}
                          </Button>
                        );
                      })}
                    </Col>
                  </div>
                ) : null}
              </Fragment>
            );
          })}
        </Col>
      </nav>
      <div className={styles.spacer} />
      <div className={styles.dataPanel}>
        <Col gap="sm">
          <Text variant="statLabel" className={styles.dataLabel}>
            表示中のデータ
          </Text>
          <Text variant="body" className={styles.dataText}>
            {dataSource}（{transactionCount}件）
          </Text>
        </Col>
      </div>
    </Col>
  );
};
