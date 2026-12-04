/**
 * dbSchemaIntegrity.test.ts — スキーマ DDL の整合性（外部キー・一意制約・インデックス）の検証。
 */
import { describe, expect, test } from "bun:test";
import { schemaDdl } from "../src/lib/db";
import { CreateFixedAssetRequestSchema } from "../src/schemas/fixedAsset";
import { InvoiceLineInputSchema } from "../src/schemas/invoice";
import { CreateInvoicePaymentRequestSchema } from "../src/schemas/reconciliation";
import { parseAmountCell } from "../src/services/csvImport/csvCellParsing";

describe("schemaDdl のデータモデリング整合性", () => {
  const allDdl = schemaDdl.join("\n");

  test("user_agent_settings はローカル認証オフ運用で壊れないよう users(id) への FK を持たず、既存制約を DROP する", () => {
    const createStmt = schemaDdl.find((s) =>
      s.includes("CREATE TABLE IF NOT EXISTS user_agent_settings"),
    );
    expect(createStmt).toBeDefined();
    expect(createStmt).not.toContain("REFERENCES users");
    expect(allDdl).toContain(
      "ALTER TABLE user_agent_settings DROP CONSTRAINT IF EXISTS user_agent_settings_owner_user_id_fkey",
    );
  });

  test("発行済み請求書番号のテナント内一意制約（部分一意インデックス）を持つ", () => {
    expect(allDdl).toContain("CREATE UNIQUE INDEX IF NOT EXISTS documents_owner_number_uidx");
    expect(allDdl).toContain("ON documents (owner_user_id, document_number)");
    expect(allDdl).toContain("WHERE document_number IS NOT NULL");
  });

  test("履歴・証憑・添付・期限切れ認証トークン掃除・起動時バックフィル用のインデックスを持つ", () => {
    const expectedIndexes = [
      "documents_owner_corrects_idx",
      "receipts_owner_created_idx",
      "receipt_history_receipt_id_idx",
      "filing_submission_history_owner_year_idx",
      "fixed_asset_images_asset_idx",
      "api_keys_user_id_idx",
      "sessions_expires_at_idx",
      "magic_link_tokens_expires_at_idx",
      "email_verification_tokens_expires_at_idx",
      "transactions_fiscal_year_zero_idx",
    ];
    for (const name of expectedIndexes) {
      expect(allDdl).toContain(name);
    }
  });
});

describe("INT4 範囲検証（integer オーバーフロー防止）", () => {
  test("固定資産・請求書明細・消込のスキーマが INT4 上限を超える金額や ID を拒否する", () => {
    expect(
      CreateFixedAssetRequestSchema.safeParse({
        name: "テスト資産",
        acquisition_date: "2025-01-01",
        cost: 3_000_000_000,
        useful_life_years: 5,
      }).success,
    ).toBe(false);
    expect(
      InvoiceLineInputSchema.safeParse({
        item_name: "テスト",
        quantity: 1,
        unit_price: 3_000_000_000,
        tax_rate_percent: 10,
      }).success,
    ).toBe(false);
    expect(
      CreateInvoicePaymentRequestSchema.safeParse({
        transaction_id: 3_000_000_000,
      }).success,
    ).toBe(false);
  });

  test("parseAmountCell は INT4 の範囲を超える金額セルを null にする", () => {
    expect(parseAmountCell("3000000000")).toBeNull();
    expect(parseAmountCell("-3000000000")).toBeNull();
    expect(parseAmountCell("2147483647")).toBe(2_147_483_647);
  });
});
