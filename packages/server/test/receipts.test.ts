/**
 * receipts.test.ts — 証憑と取引の紐付けリポジトリの検証。
 * テスト用 PostgreSQL で検証する。
 */
import { describe, expect, test } from "bun:test";
import { createTestDb } from "./testDb";
import { Db } from "../src/lib/db";
import {
  linkReceiptRow,
  listReceiptHistoryRows,
  listReceiptRows,
  listReceiptRowsForTransaction,
  receiptHistoryToApi,
  receiptToApi,
  unlinkReceiptRow,
  upsertReceiptExtraction,
} from "../src/repositories/receiptRepository";
import { insertTransactionRow } from "../src/repositories/transactionRepository";

/** 紐付け先の取引を1件作り、そのIDを返す（FK があるため実在の取引が要る）。 */
async function createTransactionId(db: Db): Promise<number> {
  const row = await insertTransactionRow(db, {
    date: "2026-11-01",
    fiscalYear: 2026,
    description: "コンビニ 消耗品",
    amount: -5500,
    account: "現金",
    category: "消耗品費",
    incomeType: "business",
    taxCategory: "",
    businessRatioPercent: 100,
    businessRatioBasis: "",
  });
  return row!.id;
}

const sampleExtracted = {
  date: "2026-11-01",
  amount: 5500,
  payee: "コンビニ",
  description: "消耗品",
  classification: {
    account: "消耗品費",
    confidence: null,
    source: "rules" as const,
    candidates: [],
  },
};

describe("証憑リポジトリ", () => {
  test("解析結果の upsert は紐付けを保持し、内容を更新する", async () => {
    const db = await createTestDb();
    const transactionId = await createTransactionId(db);
    const fileId = "123e4567-e89b-12d3-a456-426614174000";
    await upsertReceiptExtraction(db, fileId, "image/jpeg", sampleExtracted);
    await linkReceiptRow(db, fileId, transactionId);
    const updated = await upsertReceiptExtraction(db, fileId, "image/jpeg", {
      ...sampleExtracted,
      amount: 6600,
    });
    expect(updated?.transactionId).toBe(transactionId);
    expect(receiptToApi(updated!).extracted?.amount).toBe(6600);
    expect((await listReceiptRows(db)).length).toBe(1);
  });

  test("取引ごとの証憑一覧と紐付け解除", async () => {
    const db = await createTestDb();
    const transactionId = await createTransactionId(db);
    const fileId = "123e4567-e89b-12d3-a456-426614174001";
    // レコードが無くても紐付けで作られる
    const linked = await linkReceiptRow(db, fileId, transactionId);
    expect(linked?.transactionId).toBe(transactionId);
    expect((await listReceiptRowsForTransaction(db, transactionId)).length).toBe(1);
    const unlinked = await unlinkReceiptRow(db, fileId);
    expect(unlinked?.transactionId).toBeNull();
    expect((await listReceiptRowsForTransaction(db, transactionId)).length).toBe(0);
    expect(await unlinkReceiptRow(db, "unknown-file")).toBeNull();
  });
  test("変更履歴が登録・更新・紐付け・解除の順に残る", async () => {
    const db = await createTestDb();
    const transactionId = await createTransactionId(db);
    const fileId = "123e4567-e89b-12d3-a456-426614174002";
    const created = await upsertReceiptExtraction(db, fileId, "image/jpeg", sampleExtracted);
    await upsertReceiptExtraction(db, fileId, "image/jpeg", { ...sampleExtracted, amount: 6600 });
    await linkReceiptRow(db, fileId, transactionId);
    await unlinkReceiptRow(db, fileId);

    const history = (await listReceiptHistoryRows(db, created!.id)).map(receiptHistoryToApi);
    expect(history.map((h) => h.action)).toEqual(["unlinked", "linked", "updated", "created"]);
    expect(history[3]!.before).toBeNull();
    expect(history[3]!.after?.extracted?.amount).toBe(5500);
    expect(history[2]!.before?.extracted?.amount).toBe(5500);
    expect(history[2]!.after?.extracted?.amount).toBe(6600);
    expect(history[1]!.after?.transaction_id).toBe(transactionId);
    expect(history[0]!.after?.transaction_id).toBeNull();
  });

  test("紐付けで新規作成された証憑にも登録の履歴が残る", async () => {
    const db = await createTestDb();
    const transactionId = await createTransactionId(db);
    const fileId = "123e4567-e89b-12d3-a456-426614174003";
    const linked = await linkReceiptRow(db, fileId, transactionId);
    const history = (await listReceiptHistoryRows(db, linked!.id)).map(receiptHistoryToApi);
    expect(history.map((h) => h.action)).toEqual(["created"]);
    expect(history[0]!.after?.transaction_id).toBe(transactionId);
  });

  test("解析結果の日付・金額・取引先で検索できる（範囲と組合せ）", async () => {
    const db = await createTestDb();
    await upsertReceiptExtraction(db, "123e4567-e89b-12d3-a456-426614174010", "image/jpeg", {
      ...sampleExtracted,
      date: "2026-11-05",
      amount: 5500,
      payee: "コンビニA",
    });
    await upsertReceiptExtraction(db, "123e4567-e89b-12d3-a456-426614174011", "image/jpeg", {
      ...sampleExtracted,
      date: "2026-11-20",
      amount: 22000,
      payee: "スーパーB",
    });

    expect((await listReceiptRows(db)).length).toBe(2);
    expect((await listReceiptRows(db, { payee: "コンビニ" })).length).toBe(1);
    expect((await listReceiptRows(db, { dateFrom: "2026-11-10" })).length).toBe(1);
    expect((await listReceiptRows(db, { dateTo: "2026-11-10" })).length).toBe(1);
    expect((await listReceiptRows(db, { amountMin: 10000 })).length).toBe(1);
    expect((await listReceiptRows(db, { amountMax: 10000 })).length).toBe(1);
    const combined = await listReceiptRows(db, {
      dateFrom: "2026-11-01",
      dateTo: "2026-11-30",
      amountMin: 1000,
      payee: "スーパー",
    });
    expect(combined.length).toBe(1);
    expect(receiptToApi(combined[0]!).extracted?.payee).toBe("スーパーB");
    expect((await listReceiptRows(db, { payee: "存在しない" })).length).toBe(0);
  });
});
