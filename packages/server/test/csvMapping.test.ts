/**
 * csvMapping.test.ts — キーワード・ヒューリスティクスによる列マッピングと、
 * そのマッピングで取り込んだ金額の符号の検証。
 * 銀行・カード明細の見出しの表記ゆれで、入金と出金が入れ替わったり、
 * 入金行が無言で落ちたりしないことを担保する。
 */
import { describe, expect, test } from "bun:test";
import { parseCsv } from "@etax/shared";
import { CsvMapping } from "../src/schemas/importCsv";
import { heuristicMapping, validateManualMapping } from "../src/services/csvImport/csvMapping";
import { parseWithMapping } from "../src/services/csvImport/csvParsing";

function importAmounts(csv: string): { amounts: number[]; skipped: number } {
  const rows = parseCsv(csv);
  const headers = (rows[0] ?? []).map((h) => h.trim());
  const mapping = heuristicMapping(headers, rows.slice(1));
  const parsed = parseWithMapping(rows, mapping, "テスト銀行");
  return { amounts: parsed.transactions.map((t) => t.amount), skipped: parsed.skippedRows };
}

describe("heuristicMapping", () => {
  test("入出金を符号付きの1列で持つ形式は、金額列としてそのまま使う", () => {
    const csv =
      "取引日,入出金(円),取引後残高(円),入出金内容\n" +
      "20250105,300000,1300000,振込 カ）テストショウジ\n" +
      "20250110,-5000,1295000,デビット AWS\n";
    const rows = parseCsv(csv);
    const mapping = heuristicMapping(rows[0] ?? [], rows.slice(1));
    expect(mapping).toMatchObject({
      amountColumn: "入出金(円)",
      debitColumn: null,
      creditColumn: null,
      descriptionColumn: "入出金内容",
      amountSign: "as-is",
    });
    expect(importAmounts(csv).amounts).toEqual([300000, -5000]);
  });

  test("「預かり金額」（お なし）を入金列として読む", () => {
    const csv =
      "日付,摘要,摘要内容,支払い金額,預かり金額,差引残高\n" +
      "2025/1/5,振込,カ）テスト,,300000,1300000\n" +
      "2025/1/10,カード,AWS,5000,,1295000\n";
    expect(importAmounts(csv)).toEqual({ amounts: [300000, -5000], skipped: 0 });
  });

  test("出金列と入金列がある形式で、出金列に負数で入っていても出金として扱う", () => {
    const csv = "日付,摘要,出金,入金\n2025/1/10,AWS,-5000,\n2025/1/11,売上,,300000\n";
    expect(importAmounts(csv).amounts).toEqual([-5000, 300000]);
  });

  test("利用金額だけのカード明細では、負数（返品・返金）を収入として扱う", () => {
    const csv = "利用日,利用店名,利用金額\n2025/1/10,書店,1500\n2025/1/12,書店（返品）,-1500\n";
    expect(importAmounts(csv).amounts).toEqual([-1500, 1500]);
  });
});

describe("validateManualMapping", () => {
  const headers = ["日付", "摘要", "出金", "入金", "残高"];
  const dataRows = [["2025/03/01", "NTT 通信料", "5000", "", "100000"]];
  const base: CsvMapping = {
    dateColumn: "日付",
    descriptionColumn: "摘要",
    amountColumn: null,
    debitColumn: "出金",
    creditColumn: "入金",
    balanceColumn: "残高",
    accountColumn: null,
    categoryColumn: null,
    incomeTypeColumn: null,
    taxCategoryColumn: null,
    counterpartyColumn: null,
    dateFormat: "",
    amountSign: "as-is",
  };

  test("出金/入金の2列指定は split に正規化し、日付書式は実データから補完する", () => {
    const mapping = validateManualMapping(base, headers, dataRows);
    expect(mapping.amountSign).toBe("split");
    expect(mapping.dateFormat).toBe("YYYY/MM/DD");
    expect(mapping.dateColumn).toBe("日付");
  });

  test("ヘッダーに無い列の指定はエラーにする（黙って読み替えない）", () => {
    expect(() =>
      validateManualMapping({ ...base, dateColumn: "取引日" }, headers, dataRows),
    ).toThrow("ヘッダーにありません");
  });

  test("日付列が無ければエラーにする", () => {
    expect(() => validateManualMapping({ ...base, dateColumn: null }, headers, dataRows)).toThrow(
      "日付列の指定が必要です",
    );
  });

  test("金額列がどれも無ければエラーにする", () => {
    expect(() =>
      validateManualMapping({ ...base, debitColumn: null, creditColumn: null }, headers, dataRows),
    ).toThrow("金額列");
  });

  test("符号つき金額1列の指定では amountSign を保持する", () => {
    const mapping = validateManualMapping(
      {
        ...base,
        amountColumn: "出金",
        debitColumn: null,
        creditColumn: null,
        amountSign: "inverted",
      },
      headers,
      dataRows,
    );
    expect(mapping.amountSign).toBe("inverted");
    expect(mapping.amountColumn).toBe("出金");
  });
});
