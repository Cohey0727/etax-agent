/**
 * generateIncomeTaxXtx.test.ts — 所得税 XTX 生成の入力エラー変換と
 * 電帳法検索パターンエスケープの検証（DB 不要）。
 */
import { describe, expect, test } from "bun:test";
import {
  EMPTY_DEDUCTION_INPUTS,
  EMPTY_MISC_INCOME,
  EMPTY_SALARY_INCOME,
  EMPTY_TAX_CREDIT_INPUTS,
  XtxTaxpayer,
} from "@etax/shared";
import { generateIncomeTaxXtx } from "../src/services/etax/generateIncomeTaxXtx";
import { XtxInputError } from "../src/services/etax/xtxInputs";
import { escapeLikePattern } from "../src/repositories/receiptRepository";

const TAXPAYER: XtxTaxpayer = {
  name: "テスト太郎",
  nameKana: "テストタロウ",
  zipCode: "7220062",
  address: "広島県尾道市向東町3567-1",
  addressLine2: "",
  birthDate: "1980-04-01",
  phone: "080-2500-7879",
  taxOfficeName: "尾道",
  taxOfficeCode: "08121",
  myNumber: "",
  userId: "1234567890123456",
  occupation: "システムエンジニア",
  shopName: "",
  jan1Address: "",
};

describe("generateIncomeTaxXtx の入力エラー変換", () => {
  test("未定義年度（計算段階のエラー）は 500 でなく XtxInputError（400相当）になる", async () => {
    const request = {
      filing: {
        year: 2022,
        transactions: [],
        salaryIncome: EMPTY_SALARY_INCOME,
        miscIncome: EMPTY_MISC_INCOME,
        deductions: EMPTY_DEDUCTION_INPUTS,
        taxCredits: EMPTY_TAX_CREDIT_INPUTS,
      },
      amendment: false,
      submissionDate: "2026-03-10",
      taxpayer: TAXPAYER,
      withholdingTax: 0,
      prepaidTax: 0,
      originalThirdPeriodTax: null,
    };
    await expect(generateIncomeTaxXtx(request)).rejects.toBeInstanceOf(XtxInputError);
  });
});

describe("escapeLikePattern", () => {
  test("ILIKE のワイルドカード文字（%・_・\\）をリテラル一致へエスケープする", () => {
    expect(escapeLikePattern("100%_A\\B")).toBe("100\\%\\_A\\\\B");
    expect(escapeLikePattern("コンビニ")).toBe("コンビニ");
  });
});
