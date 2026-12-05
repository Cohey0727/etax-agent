/**
 * ledgerCsv.test.ts — 帳簿の CSV 書き出しと収入区分の表示名の検証。
 */
import { describe, expect, test } from "bun:test";
import { buildLedgerCsv, LedgerCsvRow, ledgerIncomeTypeLabel } from "../src/ledgerCsv";

const row = (partial: Partial<LedgerCsvRow>): LedgerCsvRow => ({
  date: "2025-04-01",
  fiscal_year: 2025,
  description: "サーバー利用料",
  counterparty: "",
  amount: -1200,
  category: "通信費",
  income_type: "business",
  tax_category: "課税仕入10%",
  account: "カード",
  ...partial,
});

const lines = (csv: string) => csv.replace(/^﻿/, "").split("\r\n");

describe("buildLedgerCsv", () => {
  test("BOM と見出しを付け、区分は表示名で書く", () => {
    const csv = buildLedgerCsv([row({})]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(lines(csv)).toEqual([
      "日付,年度,摘要,取引先,金額,勘定科目,区分,税区分,出所",
      "2025-04-01,2025,サーバー利用料,,-1200,通信費,事業,課税仕入10%,カード",
    ]);
  });

  test("カンマ・引用符・改行を含むセルは引用する", () => {
    const csv = buildLedgerCsv([row({ description: 'A,"B"\nC' })]);
    expect(csv).toContain('"A,""B""\nC"');
  });

  test("CR だけを含むセルも引用する", () => {
    expect(buildLedgerCsv([row({ description: "A\rB" })])).toContain('"A\rB"');
  });

  test("数式として評価される文字で始まる文字列のセルは「'」を前に付ける。金額の数値はそのまま", () => {
    const csv = buildLedgerCsv([
      row({
        description: '=HYPERLINK("http://example.com","x")',
        account: "@口座",
        category: "+科目",
      }),
    ]);
    const [, line] = lines(csv);
    expect(line).toBe(
      `2025-04-01,2025,"'=HYPERLINK(""http://example.com"",""x"")",,-1200,'+科目,事業,課税仕入10%,'@口座`,
    );
  });
});

describe("ledgerIncomeTypeLabel", () => {
  test("その他区分は対象外、未知の値はそのまま", () => {
    expect(ledgerIncomeTypeLabel("other")).toBe("対象外");
    expect(ledgerIncomeTypeLabel("agriculture")).toBe("agriculture");
  });
});
