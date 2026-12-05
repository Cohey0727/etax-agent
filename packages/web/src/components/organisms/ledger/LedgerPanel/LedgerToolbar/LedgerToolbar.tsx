import { clsx } from "clsx";
import { useEffect, useState } from "react";
import { Button, Col, Icon, Input, Row, Text } from "@components/atoms";
import { AppView } from "@types";
import { formatYen } from "@utils/format";
import { LedgerFilterChip } from "../LedgerFilterChip";
import { LedgerFilterChipInput } from "../LedgerFilterChipInput";
import {
  filterFieldLabels,
  filterFields,
  LedgerFilter,
  LedgerFilterField,
} from "@utils/ledgerFilters";
import styles from "./LedgerToolbar.css";
import { LedgerStatCard } from "./LedgerStatCard";

export interface LedgerToolbarProps {
  /** 表示中（絞り込み後）の取引の件数と、収入・支出の合計 */
  summary: { count: number; income: number; expense: number };
  downloading: boolean;
  query: string;
  filters: readonly LedgerFilter[];
  periodFilter: LedgerFilter | undefined;
  otherFilters: readonly LedgerFilter[];
  yearOptions: readonly number[];
  categoryOptions: readonly string[];
  onDownloadPdf: () => void;
  onDownloadCsv: () => void;
  onOpenHistory: () => void;
  onIntakeNavigate: (view: AppView) => void;
  onManualAdd: () => void;
  onQueryChange: (query: string) => void;
  onFilterChange: (next: LedgerFilter) => void;
  onFilterRemove: (field: LedgerFilterField) => void;
  onAddFilter: (field: LedgerFilterField) => void;
  onClearFilters: () => void;
}

/**
 * LedgerToolbar.tsx — 帳簿画面の見出し・集計・検索・フィルター行。
 * ドロップダウンメニューの開閉はこの部品の中で閉じる（表示だけの状態）。
 */
export const LedgerToolbar = ({
  summary,
  downloading,
  query,
  filters,
  periodFilter,
  otherFilters,
  yearOptions,
  categoryOptions,
  onDownloadPdf,
  onDownloadCsv,
  onOpenHistory,
  onIntakeNavigate,
  onManualAdd,
  onQueryChange,
  onFilterChange,
  onFilterRemove,
  onAddFilter,
  onClearFilters,
}: LedgerToolbarProps) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen && !downloadMenuOpen && !filterMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenuOpen(false);
      setDownloadMenuOpen(false);
      setFilterMenuOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [menuOpen, downloadMenuOpen, filterMenuOpen]);

  return (
    <Col gap="md">
      <Row gap="md" align="center" justify="spaceBetween">
        <Text variant="sectionTitle">帳簿</Text>
        <Row gap="md" align="center">
          <Button appearance="outline" tone="neutral" size="sm" onClick={onOpenHistory}>
            訂正・削除履歴
          </Button>
          <div className={styles.addMenuWrap}>
            <Button
              appearance="outline"
              tone="neutral"
              size="sm"
              disabled={downloading}
              disabledReason="ダウンロード中です"
              aria-haspopup="menu"
              aria-expanded={downloadMenuOpen}
              onClick={() => {
                setMenuOpen(false);
                setDownloadMenuOpen((open) => !open);
              }}
            >
              ダウンロード
              <Icon name="chevronDown" size={15} />
            </Button>
            {downloadMenuOpen ? (
              <>
                <div
                  className={styles.menuBackdrop}
                  aria-hidden="true"
                  onClick={() => setDownloadMenuOpen(false)}
                />
                <div className={styles.addMenu} role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuItem}
                    onClick={() => {
                      setDownloadMenuOpen(false);
                      onDownloadPdf();
                    }}
                  >
                    <Icon name="bill" size={16} />
                    PDFでダウンロード
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuItem}
                    onClick={() => {
                      setDownloadMenuOpen(false);
                      onDownloadCsv();
                    }}
                  >
                    <Icon name="grid" size={16} />
                    CSVでダウンロード
                  </button>
                </div>
              </>
            ) : null}
          </div>
          <div className={styles.addMenuWrap}>
            <Button
              size="sm"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => {
                setDownloadMenuOpen(false);
                setMenuOpen((open) => !open);
              }}
            >
              <Icon name="plus" size={15} />
              追加
              <Icon name="chevronDown" size={15} />
            </Button>
            {menuOpen ? (
              <>
                <div
                  className={styles.menuBackdrop}
                  aria-hidden="true"
                  onClick={() => setMenuOpen(false)}
                />
                <div className={styles.addMenu} role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuItem}
                    onClick={() => {
                      setMenuOpen(false);
                      onIntakeNavigate(AppView.Receipt);
                    }}
                  >
                    <Icon name="receipt" size={16} />
                    写真から
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuItem}
                    onClick={() => {
                      setMenuOpen(false);
                      onIntakeNavigate(AppView.Import);
                    }}
                  >
                    <Icon name="import" size={16} />
                    CSVから
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuItem}
                    onClick={() => {
                      setMenuOpen(false);
                      onManualAdd();
                    }}
                  >
                    <Icon name="plus" size={16} />
                    手動
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </Row>
      </Row>
      <div className={styles.statGrid}>
        <LedgerStatCard label="取引件数">{summary.count}件</LedgerStatCard>
        <LedgerStatCard label="収入">{formatYen(summary.income)}</LedgerStatCard>
        <LedgerStatCard label="支出">{formatYen(summary.expense)}</LedgerStatCard>
        <LedgerStatCard label="差引">{formatYen(summary.income - summary.expense)}</LedgerStatCard>
      </div>
      <Row gap="sm" align="center" justify="spaceBetween" wrap>
        <Row gap="sm" align="center" wrap>
          {periodFilter ? (
            <Row gap="xs" align="center" wrap className={styles.filterBare}>
              <LedgerFilterChipInput
                filter={periodFilter}
                years={yearOptions}
                categories={categoryOptions}
                onChange={onFilterChange}
              />
            </Row>
          ) : null}
          <div className={styles.searchWrap}>
            <Row as="span" gap="none" align="stretch" className={styles.searchIcon}>
              <Icon name="search" size={16} />
            </Row>
            <Input
              className={styles.searchInput}
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="取引先・摘要・科目・出所で検索"
              aria-label="取引を検索"
            />
          </div>
        </Row>
        {/* クリアは常時表示。条件が無ければ押しても何も起きない。 */}
        <Button appearance="outline" tone="neutral" size="sm" onClick={onClearFilters}>
          クリア
        </Button>
      </Row>
      <Row gap="sm" align="center" wrap>
        {otherFilters.map((filter) => (
          <LedgerFilterChip
            key={filter.field}
            filter={filter}
            years={yearOptions}
            categories={categoryOptions}
            onChange={onFilterChange}
            onRemove={() => onFilterRemove(filter.field)}
          />
        ))}
        <div className={styles.addMenuWrap}>
          <Button
            appearance="outline"
            tone="neutral"
            size="sm"
            className={styles.rowButton}
            aria-haspopup="menu"
            aria-expanded={filterMenuOpen}
            onClick={() => setFilterMenuOpen((open) => !open)}
          >
            <Icon name="plus" size={14} />
            フィルター
          </Button>
          {filterMenuOpen ? (
            <>
              <div
                className={styles.menuBackdrop}
                aria-hidden="true"
                onClick={() => setFilterMenuOpen(false)}
              />
              <div className={clsx(styles.addMenu, styles.addMenuLeft)} role="menu">
                {filterFields
                  .filter((field) => !filters.some((f) => f.field === field))
                  .map((field) => (
                    <button
                      key={field}
                      type="button"
                      role="menuitem"
                      className={styles.menuItem}
                      onClick={() => {
                        setFilterMenuOpen(false);
                        onAddFilter(field);
                      }}
                    >
                      {filterFieldLabels[field]}
                    </button>
                  ))}
                {filters.length === filterFields.length ? (
                  <Text variant="muted" className={styles.menuNote}>
                    すべての項目を追加済みです
                  </Text>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </Row>
    </Col>
  );
};
