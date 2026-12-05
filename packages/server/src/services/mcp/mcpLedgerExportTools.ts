/**
 * mcpLedgerExportTools.ts — 帳簿DBの取引から申告書類を出力する MCP 専用ツール
 * （services/mcp）。
 *
 * REST の XTX 出力・申告書 PDF は取引の一覧を引数で受ける純粋な出力だが、
 * こちらは帳簿DBの指定年の取引を読んで同じ計算・生成を行う（MCP のクライアントが
 * 取引の一覧を持ち回らずに済む）。OpenAPI に対応するオペレーションは無いため
 * MCP 専用ツールとして手書きし、契約テストの専用リストに固定している。
 * 計算は @etax/shared、生成は REST と同じ services/etax・services/pdf を使う。
 */
import { xtxSupportedYears } from "@etax/shared";
import { generateIncomeTaxXtx } from "../etax/generateIncomeTaxXtx";
import { depreciationFromLedger } from "../etax/xtxInputs";
import { buildReturnPdfExport } from "../pdf/formPdfExports";
import { incomeTaxReturnFromArgs } from "./mcpCalcTools";
import {
  McpToolModule,
  filingTypeProperty,
  realEstateScaleProperty,
  requireDb,
  textResult,
  yearProperty,
} from "./mcpToolKit";

export const mcpLedgerExportTools: McpToolModule = {
  tools: [
    {
      name: "export_ledger_xtx",
      description: `帳簿DBの指定年の取引から（REST の export_xtx と違い、取引は帳簿から読む）、e-Tax ソフト/WEB版に組み込める申告等データ（XTX）を生成する。対応年分は${xtxSupportedYears()[0]}〜${xtxSupportedYears().at(-1)}。計算は income_tax と同じ。固定資産台帳の減価償却明細を決算書に載せる。REST の XTX 出力と同じ公式 XSD の検証を行い、違反ならエラー、検証できなければ理由を xsd_warning に入れて返す。生成物は署名なしの下書きで、送信は e-Tax 側で本人が行う。`,
      inputSchema: {
        type: "object",
        properties: {
          year: yearProperty,
          amendment: { type: "boolean", description: "修正申告なら true（既定 false）" },
          submission_date: { type: "string", description: "提出日（YYYY-MM-DD、任意）" },
          taxpayer: {
            type: "object",
            description:
              "納税者情報（snake_case）: name, name_kana, zip_code, address, birth_date が主な項目。my_number 等は任意。省略時は対象年の保存済みプロフィールを使う。",
          },
          deductions: { type: "object", description: "所得控除の入力（任意）" },
          tax_credits: { type: "object", description: "税額控除の入力（任意）" },
          misc_income: {
            type: "object",
            description:
              "雑所得の入力（任意）: revenue/income/kubun（その他）, pensionRevenue（公的年金等の収入金額）/pensionOver65（65歳以上か）, businessRevenue/businessIncome/businessKubun（業務）",
          },
          salary_income: {
            type: "object",
            description:
              "給与所得の入力（任意）: revenue（給与等の収入金額）, adjustmentEligible（所得金額調整控除の対象か）。所得金額は給与所得控除と調整控除で自動計算する",
          },
          expanded_income: {
            type: "object",
            description:
              "配当・一時・株式等譲渡の入力（任意、camelCase）: temp{revenue,expenses}、dividend{listedRevenue,listedTrustRevenue,listedWithholding,listedMode(comprehensive/separate/none),generalRevenue,generalTrustRevenue,generalWithholding,interestExpense}、stocks{general/listed{revenue,otherRevenue,acquisitionCost,transferFees,otherExpenses},listedWithholding,specialAccounts[{brokerName,branchName,withholdingAccount,revenue,cost,withholding}]}。申告分離課税がある場合は第三表、株式等譲渡がある場合は計算明細書（KOC080）を添付する。源泉徴収税額は拡張分を自動加算する",
          },
          agriculture: {
            type: "object",
            description:
              "農業所得の入力（任意、camelCase）: farmName、salesAmount（販売金額）、householdConsumption（家事消費・事業消費金額）、miscRevenue（雑収入）、produceOpeningInventory/produceClosingInventory（農産物の棚卸高）、otherOpeningInventory/otherClosingInventory（農産物以外の棚卸高）、expenseTotals（科目名→金額の合計。支出は正の金額）、familyWorkerSalary（専従者給与・青色）、familyWorkerDeduction（専従者控除・白色）、badDebtProvisionIn/badDebtProvisionBack（貸倒引当金）、cultivationCostDeduction（育成費用）、beefCattleExemptionAmount（肉用牛特例金額・表示のみ）。指定すると農業所得用の決算書（青色はKOA240、白色はKOA120）を添付し、申告書の農業欄と合計所得へ反映する。農業分は一般用の決算書には混ぜない",
          },
          filing_type: filingTypeProperty,
          real_estate_business_scale: realEstateScaleProperty,
          withholding_tax: { type: "number", description: "源泉徴収税額（任意）" },
          prepaid_tax: { type: "number", description: "予定納税額（任意）" },
          original_third_period_tax: {
            type: "number",
            description: "修正申告のときの修正前の税額（任意）",
          },
          balance_sheet: {
            type: "object",
            description:
              "貸借対照表の入力（任意。BalanceSheetInput 形式: {opening, closing, extra_asset?, extra_liability1?, extra_liability2?, owner_loan, owner_borrowing}）",
          },
        },
        required: ["year"],
      },
    },
    {
      name: "export_ledger_return_pdf",
      description:
        "帳簿DBの取引から申告書の紙イメージ PDF を生成し、{filename, pdf_base64} を返す。計算は export_ledger_xtx / income_tax と同じ（帳簿＋控除＋拡張所得）。taxpayer は省略でき、省略時は対象年の保存済みプロフィールを使う。生成物は確認用で、提出データは export_ledger_xtx を使う。配当・一時行の印字と第三表の描画は未対応（税額・合計には反映される）。",
      inputSchema: {
        type: "object",
        properties: {
          year: { type: "integer" },
          taxpayer: {
            type: "object",
            description: "納税者プロフィール（省略時は保存済みの値を使う）",
          },
          filing_type: filingTypeProperty,
          real_estate_business_scale: realEstateScaleProperty,
          deductions: { type: "object", description: "所得控除の入力（任意）" },
          tax_credits: { type: "object", description: "税額控除の入力（任意）" },
          misc_income: { type: "object", description: "雑所得の入力（任意）" },
          salary_income: { type: "object", description: "給与所得の入力（任意）" },
          expanded_income: {
            type: "object",
            description: "配当・一時・株式等譲渡の入力（任意、income_tax と同じ形）",
          },
          agriculture: { type: "object", description: "農業所得の入力（任意）" },
          balance_sheet: {
            type: "object",
            description: "貸借対照表の入力（任意。BalanceSheetInput 形式）",
          },
          withholding_tax: { type: "number", description: "源泉徴収税額（任意）" },
          prepaid_tax: { type: "number", description: "予定納税額（任意）" },
          original_third_period_tax: {
            type: "number",
            description: "修正申告時の当初の第3期分の税額（任意）",
          },
          amendment: { type: "boolean", description: "修正申告か（任意）" },
          submission_date: { type: "string", description: "提出日（YYYY-MM-DD、任意）" },
        },
        required: ["year"],
      },
    },
  ],
  handlers: {
    export_ledger_xtx: async (args) => {
      const db = requireDb();
      const request = await incomeTaxReturnFromArgs(db, args);
      const generated = await generateIncomeTaxXtx({
        ...request,
        depreciation: await depreciationFromLedger(db, request.filing.year),
      });
      return textResult({
        filename: generated.filename,
        xsd_warning: generated.xsdWarning,
        xtx: generated.xtx,
      });
    },
    export_ledger_return_pdf: async (args) => {
      const db = requireDb();
      return textResult(await buildReturnPdfExport(await incomeTaxReturnFromArgs(db, args)));
    },
  },
};
