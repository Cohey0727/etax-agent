/**
 * AppSidebarNav.utils.ts — 年度セレクタの選択肢。
 */

/**
 * 年度セレクタの選択肢。表示中の年度は取引が無くても必ず含める（一致する選択肢が無いと、
 * select は先頭の「年度を追加」を選んだ表示になり、それを選んでも変更として届かない）。
 * 追加の選択肢は、並んだ年度の最大＋1と最小−1。
 */
export const yearSelectOptions = (
  years: readonly number[],
  selectedYear: number,
): { years: number[]; nextYear: number; prevYear: number } => {
  const listed = [...new Set([...years, selectedYear])].sort((a, b) => b - a);
  return {
    years: listed,
    nextYear: (listed[0] ?? selectedYear) + 1,
    prevYear: (listed[listed.length - 1] ?? selectedYear) - 1,
  };
};
