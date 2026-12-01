import { Transaction } from "@etax/shared";
import { useCallback, useMemo, useState } from "react";

/**
 * useYearSelection.ts — 年度選択の状態（AppPage 用フック）。
 * 選択中の年度はメモリ内にだけ持ち、再読み込みすると取引のある
 * 最新の年度に戻る。取引がまだ無い年度も、年度セレクタの
 * 「YYYY年度を追加」で足せる。
 */
export function useYearSelection(transactions: Transaction[], initialYear: number | undefined) {
  const [selectedYear, setSelectedYear] = useState<number>(() => initialYear ?? 0);
  const [extraYears, setExtraYears] = useState<number[]>([]);
  const years = useMemo(
    () => [...new Set([...transactions.map((t) => t.year), ...extraYears])].sort((a, b) => b - a),
    [transactions, extraYears],
  );

  const handleYearChange = useCallback((nextYear: number) => {
    setSelectedYear(nextYear);
  }, []);

  const handleAddYear = useCallback(
    (nextYear: number) => {
      if (!extraYears.includes(nextYear)) {
        setExtraYears([...extraYears, nextYear]);
      }
      handleYearChange(nextYear);
    },
    [extraYears, handleYearChange],
  );

  // 選択中の年がデータに無い場合は、描画時点で最新の年に詰める
  const year = years.includes(selectedYear) ? selectedYear : (years[0] ?? new Date().getFullYear());

  return { years, year, selectedYear, handleYearChange, handleAddYear };
}
