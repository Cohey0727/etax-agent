/**
 * csvImportPlan.test.ts — CSV 取込の列マッピングとプランの関係の検証。
 *
 * SaaS（認証必須＋課金有効）では、サーバー側の自動判定（AI・キーワード）は
 * Pro（有効なプラン）かトークン持ち込み（自分の API キーを保存済み）の
 * ときだけ使える。どちらも無い無料利用では、マッピング未指定の取込は
 * CsvMappingRequiredError になり、明示指定すれば取り込めることを担保する。
 */
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { createTestDb } from "./testDb";
import { Db } from "../src/lib/db";
import { runWithTenant } from "../src/lib/tenantContext";
import { saveAgentSettings } from "../src/repositories/agentSettingsRepository";
import { upsertSubscriptionRow } from "../src/repositories/subscriptionRepository";
import { createUser } from "../src/repositories/userRepository";
import { CsvMapping } from "../src/schemas/importCsv";
import { CsvMappingRequiredError, importCsvText } from "../src/services/csvImport/importCsvText";

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://etax:etax@127.0.0.1:5432/etaxagent_test";
process.env.DATABASE_URL = testDatabaseUrl;
process.env.ETAX_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

const savedEnv = {
  ETAX_AUTH_MODE: process.env.ETAX_AUTH_MODE,
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
  STRIPE_PRICE_ID: process.env.STRIPE_PRICE_ID,
  AGENT_API_KEY: process.env.AGENT_API_KEY,
};
// SaaS（認証必須＋課金有効）の運用形態にする。サーバー側のキー自体は
// あっても、無料利用の自動判定には使われないことが前提。
process.env.ETAX_AUTH_MODE = "required";
process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
process.env.STRIPE_PRICE_ID = "price_dummy";
delete process.env.AGENT_API_KEY;

afterAll(() => {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

const csv = ["日付,摘要,金額", "2025/03/01,NTT 通信料,-5000", "2025/03/02,A社 売上,50000"].join(
  "\n",
);
const input = { text: csv, encoding: "utf-8", filename: "bank.csv", sourceName: "" };

const manualMapping: CsvMapping = {
  dateColumn: "日付",
  descriptionColumn: "摘要",
  amountColumn: "金額",
  debitColumn: null,
  creditColumn: null,
  balanceColumn: null,
  accountColumn: null,
  categoryColumn: null,
  incomeTypeColumn: null,
  taxCategoryColumn: null,
  counterpartyColumn: null,
  dateFormat: "",
  amountSign: "as-is",
};

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

describe("SaaS での CSV 取込とプラン", () => {
  test("無料利用（プランなし・キー持ち込みなし）はマッピング未指定で指定要求エラー", async () => {
    const user = await createUser(db, "free-csv@example.com", "password-123");
    const err = await runWithTenant(user.id, () => importCsvText(db, input)).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(CsvMappingRequiredError);
    expect((err as CsvMappingRequiredError).headers).toEqual(["日付", "摘要", "金額"]);
  });

  test("無料利用でもマッピングを明示指定すれば取り込める", async () => {
    const user = await createUser(db, "free-csv-manual@example.com", "password-123");
    const result = await runWithTenant(user.id, () =>
      importCsvText(db, { ...input, mapping: manualMapping }),
    );
    expect(result.mappingSource).toBe("manual");
    expect(result.count).toBe(2);
    expect(result.persisted).toBe(true);
  });

  test("Pro（有効なプラン）はマッピング未指定でも自動判定で取り込める", async () => {
    const user = await createUser(db, "pro-csv@example.com", "password-123");
    await upsertSubscriptionRow(db, user.id, { status: "active" });
    const result = await runWithTenant(user.id, () => importCsvText(db, input));
    expect(result.mappingSource).toBe("heuristic");
    expect(result.count).toBe(2);
  });

  test("トークン持ち込み（自分のキーを保存済み）は自動判定で取り込める", async () => {
    const user = await createUser(db, "byok-csv@example.com", "password-123");
    // 接続先は実在するが LLM 応答を返さないホストにする。AIマッピングが
    // 失敗してもヒューリスティクスへ落ちて取り込めることまで含めて検証する。
    await runWithTenant(user.id, () =>
      saveAgentSettings(db, { apiKey: "user-key", baseUrl: "https://example.com" }, user.id),
    );
    const result = await runWithTenant(user.id, () => importCsvText(db, input));
    expect(result.count).toBe(2);
  });

  test("匿名利用はマッピング未指定で指定要求エラー", async () => {
    const user = await createUser(db, "anon-csv@example.com", "password-123");
    const err = await runWithTenant(user.id, () => importCsvText(db, input), {
      anonymous: true,
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(CsvMappingRequiredError);
  });
});
