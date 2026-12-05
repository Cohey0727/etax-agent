/**
 * mcpSupportTools.ts — OpenAPI に対応するオペレーションが無い MCP 専用ツール
 * （services/mcp）。
 *
 * REST の呼び出しに写せない、帳簿DBの読み取りと補助だけをここに置く。
 *   - get_transaction / list_account_master / monthly_breakdown: 読み取りの補助
 *   - get_trial_balance: 帳簿から前年分つきの残高試算表を組み立てる（REST は取引を引数で受ける）
 *   - upload_file: ファイルの実体（Base64）を署名付き URL の受け口へ渡し、file_id を返す
 *     （REST の署名付き URL の発行と PUT を 1 回で行う。続けて attach_* / analyze_receipt 等に渡す）
 * ツール名と引数は契約テストの専用リストに固定している。
 */
import {
  AgricultureInput,
  DeductionState,
  XtxBalanceSheetInput,
  accountCriteria,
  aggregateIncome,
  buildTrialBalance,
  isAgricultureEmpty,
  parseDeductionState,
} from "@etax/shared";
import { Db } from "../../lib/db";
import { getFilingInputRow } from "../../repositories/filingInputRepository";
import {
  getTransactionRow,
  listTransactionRows,
  transactionToApi,
} from "../../repositories/transactionRepository";
import { BalanceSheetInputSchema } from "../../schemas/etax";
import { balanceSheetFromWire } from "../etax/xtxInputs";
import { uploadFileThroughRest } from "./uploadFile";
import {
  McpToolModule,
  filingOptionsArg,
  filingTypeProperty,
  idArg,
  ledgerTransactions,
  realEstateScaleProperty,
  requireDb,
  rowsToTransactions,
  textResult,
  yearArg,
  yearProperty,
} from "./mcpToolKit";

/** 対象年の保存済みの申告入力にある農業所得の入力。無い・空なら undefined。 */
async function savedAgriculture(db: Db, year: number): Promise<AgricultureInput | undefined> {
  const row = await getFilingInputRow(db, year);
  if (!row) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(row.state);
  } catch {
    return undefined;
  }
  if (typeof parsed !== "object" || parsed === null) return undefined;
  const { agriculture } = parseDeductionState(parsed as Partial<DeductionState>);
  return isAgricultureEmpty(agriculture) ? undefined : agriculture;
}

export const mcpSupportTools: McpToolModule = {
  tools: [
    {
      name: "get_transaction",
      description: "帳簿DBの取引を1件返す（論理削除済みは含まない）。",
      inputSchema: {
        type: "object",
        properties: { id: { type: "integer", description: "取引ID" } },
        required: ["id"],
      },
    },
    {
      name: "list_account_master",
      description:
        "勘定科目マスタ（科目名と判定基準の一覧）を返す。取引の category に指定できる科目の正典。",
      inputSchema: { type: "object", properties: {} },
    },
    {
      name: "monthly_breakdown",
      description:
        "指定年の帳簿取引を月別に集計する（事業・不動産ごとの収入/経費/所得と件数）。ダッシュボードの月次推移と同じ数字。",
      inputSchema: {
        type: "object",
        properties: { year: yearProperty },
        required: ["year"],
      },
    },
    {
      name: "get_trial_balance",
      description:
        "帳簿の取引から残高試算表（損益計算書＋貸借対照表）を組み立てて返す。前年分も previous に含む（レポート画面の試算表と同じ集計）。当年の青色申告特別控除の配分には、保存済みの申告入力の農業所得を使う。貸借対照表セクションは balance_sheet（期首・期末の残高入力）を渡したときだけ付く。",
      inputSchema: {
        type: "object",
        properties: {
          year: yearProperty,
          filing_type: filingTypeProperty,
          real_estate_business_scale: realEstateScaleProperty,
          balance_sheet: {
            type: "object",
            description:
              "貸借対照表の入力（任意）: {opening: {科目キー: 期首残高}, closing: {科目キー: 期末残高}, extra_asset / extra_liability1 / extra_liability2: {name, opening, closing}, owner_loan, owner_borrowing}",
          },
        },
        required: ["year"],
      },
    },
    {
      name: "upload_file",
      description:
        "ファイル（領収書画像・固定資産の画像・受信通知PDF）の実体を Base64 でアップロードし、file_id を返す。続けて register_receipt / analyze_receipt / attach_fixed_asset_image / attach_filing_receipt などに file_id を渡す。purpose は領収書なら省略、固定資産の画像は fixed_asset、受信通知PDFは filing_receipt。",
      inputSchema: {
        type: "object",
        properties: {
          content_base64: {
            type: "string",
            description: "ファイルの Base64 エンコード済み内容（data: プレフィックスなし）",
          },
          content_type: {
            type: "string",
            description:
              "MIME タイプ（image/jpeg、image/png、image/webp、image/gif、受信通知は application/pdf）",
          },
          purpose: {
            type: "string",
            enum: ["receipt", "fixed_asset", "filing_receipt"],
            description: "用途（省略時は receipt）",
          },
        },
        required: ["content_base64", "content_type"],
      },
    },
  ],
  handlers: {
    get_transaction: async (args) => {
      const db = requireDb();
      const id = idArg(args, "id");
      const row = await getTransactionRow(db, id);
      if (!row) throw new Error(`取引が見つかりません: id=${id}`);
      return textResult({ transaction: transactionToApi(row) });
    },
    list_account_master: async () => {
      return textResult({
        accounts: accountCriteria.map((c) => ({ account: c.account, criteria: c.criteria })),
      });
    },
    monthly_breakdown: async (args) => {
      const db = requireDb();
      const year = yearArg(args);
      const tx = await ledgerTransactions(db, year);
      const months = [];
      for (let month = 1; month <= 12; month++) {
        const inMonth = tx.filter((t) => Number(t.date.slice(5, 7)) === month);
        const b = aggregateIncome(inMonth);
        months.push({
          month,
          count: inMonth.length,
          business_revenue: b.businessRevenue,
          business_expenses: b.businessExpenses,
          business_income: b.businessIncome,
          real_estate_revenue: b.realEstateRevenue,
          real_estate_expenses: b.realEstateExpenses,
          real_estate_income: b.realEstateIncome,
          other_revenue: b.otherRevenue,
          other_expenses: b.otherExpenses,
        });
      }
      return textResult({ year, months });
    },
    get_trial_balance: async (args) => {
      const db = requireDb();
      const year = yearArg(args);
      let balanceSheet: XtxBalanceSheetInput | undefined;
      if (args["balance_sheet"] !== undefined) {
        const parsed = BalanceSheetInputSchema.safeParse(args["balance_sheet"]);
        if (!parsed.success) throw new Error("balance_sheet の形式が正しくありません");
        balanceSheet = balanceSheetFromWire({ balance_sheet: parsed.data });
      }
      const currentRows = await listTransactionRows(db, undefined, year);
      const previousRows = await listTransactionRows(db, undefined, year - 1);
      const transactions = [
        ...rowsToTransactions(currentRows, year),
        ...rowsToTransactions(previousRows, year - 1),
      ];
      const options = filingOptionsArg(args);
      const current = buildTrialBalance(transactions, year, {
        ...options,
        balanceSheet,
        agriculture: await savedAgriculture(db, year),
      });
      const previous = buildTrialBalance(transactions, year - 1, options);
      return textResult({ ...current, previous });
    },
    upload_file: async (args) => {
      const contentBase64 = args["content_base64"];
      const contentType = args["content_type"];
      if (typeof contentBase64 !== "string" || contentBase64 === "") {
        throw new Error("content_base64（ファイルの Base64）が必要です");
      }
      if (typeof contentType !== "string" || contentType === "") {
        throw new Error("content_type（MIME タイプ）が必要です");
      }
      const bytes = Buffer.from(contentBase64, "base64");
      if (bytes.length === 0) throw new Error("content_base64 がデコードできません");
      const purpose = typeof args["purpose"] === "string" ? args["purpose"] : undefined;
      return textResult(await uploadFileThroughRest(bytes, contentType, purpose));
    },
  },
};
