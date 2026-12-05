import { categoryBreakdown, filterYear, Transaction } from "@etax/shared";
import { useMemo } from "react";
import { Card, Col, Text } from "@components/atoms";
import styles from "./BreakdownPanel.css";
import { BreakdownColumn } from "./BreakdownColumn";

export interface BreakdownPanelProps {
  transactions: Transaction[];
  /** 左上の年度切替で選ばれている年 */
  year: number;
}

/**
 * 収入の内訳・支出の内訳（勘定科目ごとの円グラフ）。
 * 選択中の年の取引を科目で集計し、金額の大きい順にドーナツ＋凡例で並べる。
 * 集計範囲は確定申告画面と合わせて事業＋不動産だけにする。口座の生の出入り
 * （チャージ・振替・投資・カード決済などの「その他」区分＝資金の移動）は
 * 収支ではないので混ぜず、無視する（申告の数字と食い違うため）。
 * その年の取引が無い年は表示しない。
 */
export const BreakdownPanel = ({ transactions, year }: BreakdownPanelProps) => {
  const yearTransactions = useMemo(() => filterYear(transactions, year), [transactions, year]);
  // 金額は事業分（家事按分後）で集計し、申告画面の内訳と揃える。
  const income = useMemo(() => categoryBreakdown(yearTransactions, "income"), [yearTransactions]);
  const expenses = useMemo(
    () => categoryBreakdown(yearTransactions, "expense"),
    [yearTransactions],
  );
  if (yearTransactions.length === 0) return null;

  return (
    <Card>
      <Col gap="md">
        <Text variant="sectionTitle">収入・支出の内訳 — {year}年</Text>
        <div className={styles.grid}>
          <BreakdownColumn title="収入の内訳" breakdown={income} />
          <BreakdownColumn title="支出の内訳" breakdown={expenses} />
        </div>
      </Col>
    </Card>
  );
};
