/**
 * 選択肢に現在の値が無ければ末尾に足す。一致する option が無い select は先頭の選択肢を
 * 選んだ表示になり、保存される値と食い違ううえ、その先頭の選択肢へ選び直せない。
 */
export const withCurrentOption = (options: readonly string[], current: string): string[] =>
  options.includes(current) ? [...options] : [...options, current];

/** 有・無・未選択の選択肢の値 → 様式の「有無」欄の値。 */
const nullableBoolByOption: Readonly<Record<string, boolean | null>> = {
  "": null,
  yes: true,
  no: false,
};

/** 有・無・未選択の選択肢の値を、様式の「有無」欄の値（未選択は null）へ変換する。 */
export const nullableBoolOfOption = (option: string): boolean | null =>
  nullableBoolByOption[option] ?? null;

/** 様式の「有無」欄の値を、有・無・未選択の選択肢の値へ変換する。 */
export const optionOfNullableBool = (value: boolean | null): string => {
  if (value === null) return "";
  return value ? "yes" : "no";
};
