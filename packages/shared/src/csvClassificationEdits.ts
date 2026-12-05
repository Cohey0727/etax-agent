/**
 * csvClassificationEdits.ts — 取込プレビューで付け直した科目を帳簿の行へ反映する。
 */
import { Transaction } from "./types";

/** 取込分との対応付けと科目の反映に使う、帳簿の行の項目。 */
export interface ClassifiableLedgerRow {
  date: string;
  amount: number;
  description: string;
  account: string;
  category: string;
  income_type: string;
}

/**
 * 取込プレビューで付け直した科目（科目判定の確定）を、サーバーから読み直した
 * 帳簿の行へ反映する。日付・金額・摘要・口座が一致する行を対応付け（同じ組み合わせは
 * 複数行ありうるので、対応付けた行は再利用しない）、科目・収入区分が変わった行だけを
 * saveRow で保存する。保存に失敗した行も、返す行は編集後の値にする。
 */
export async function applyCsvClassificationEdits<R extends ClassifiableLedgerRow>(
  rows: readonly R[],
  imported: readonly Transaction[],
  saveRow: (edited: R) => Promise<R>,
): Promise<R[]> {
  const result = [...rows];
  // 日付・金額・摘要・口座ごとのインデックスを O(N) で構築し、同一キーは出現順に消費する。
  const indexBuckets = new Map<string, number[]>();
  const keyOf = (
    item: Pick<ClassifiableLedgerRow, "date" | "amount" | "description" | "account">,
  ) => `${item.date}\0${item.amount}\0${item.description}\0${item.account}`;
  for (let i = 0; i < result.length; i++) {
    const row = result[i];
    if (!row) continue;
    const key = keyOf(row);
    const bucket = indexBuckets.get(key);
    if (bucket) bucket.push(i);
    else indexBuckets.set(key, [i]);
  }
  const bucketOffsets = new Map<string, number>();
  for (const tx of imported) {
    const key = keyOf(tx);
    const bucket = indexBuckets.get(key);
    if (!bucket) continue;
    const offset = bucketOffsets.get(key) ?? 0;
    const index = bucket[offset];
    if (index === undefined) continue;
    bucketOffsets.set(key, offset + 1);
    const row = result[index];
    if (row === undefined) continue;
    if (row.category === tx.category && row.income_type === tx.income_type) continue;
    const edited: R = { ...row, category: tx.category, income_type: tx.income_type };
    result[index] = edited;
    try {
      result[index] = await saveRow(edited);
    } catch {
      // 帳簿への保存に失敗しても、画面表示は編集後の値で続ける
    }
  }
  return result;
}
