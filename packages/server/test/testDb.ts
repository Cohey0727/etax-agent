/**
 * testDb.ts — テスト用 PostgreSQL の接続ヘルパー。
 *
 * TEST_DATABASE_URL（既定: postgres://etax:etax@127.0.0.1:5432/etaxagent_test）
 * が指す専用テストDBに、本番と同じ DDL（applySchema）で全テーブルを用意する。
 * createTestDb の呼び出しごとに全テーブルを空にして返すため、各テストは
 * 空の DB から始められる（旧インメモリ SQLite の置き換え）。
 * テストDBは使い捨て前提で、実データのDBを指してはいけない。
 */
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { applySchema, Db } from "../src/lib/db";
import * as schema from "../src/repositories/schema";

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://etax:etax@127.0.0.1:5432/etaxagent_test";

/** TRUNCATE 対象（全テーブル）。 */
const allTables = [
  "transaction_history",
  "receipt_history",
  "receipts",
  "transactions",
  "imports",
  "sessions",
  "api_keys",
  "magic_link_tokens",
  "email_verification_tokens",
  "user_identities",
  "user_agent_settings",
  "users",
  "filing_status",
  "filing_submission_history",
  "filing_submissions",
  "invoice_payments",
  "document_lines",
  "documents",
  "taxpayer_profiles",
  "filing_snapshots",
  "filing_inputs",
  "business_start_inputs",
  "fixed_asset_images",
  "fixed_assets",
  "subscriptions",
  "stripe_webhook_events",
  "knowledge_docs",
];

let shared: Db | null = null;

/** テスト DB のリセットを直列化する advisory lock のキー。 */
const RESET_LOCK_KEY = 727_002;
/** リセットの最大試行回数。 */
const RESET_MAX_ATTEMPTS = 5;

/** PostgreSQL のデッドロック（SQLSTATE 40P01）かどうかを判定する。 */
const isDeadlock = (err: unknown): boolean => {
  let current: unknown = err;
  while (current instanceof Error) {
    const code = (current as { code?: unknown }).code;
    if (code === "40P01" || current.message.includes("deadlock detected")) {
      return true;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return false;
};

/**
 * 全テーブルを空にする。テストファイルは別プロセスで並行に走り、同じ
 * テスト DB を共有するため、リセット同士は advisory lock で直列化する。
 * 実行中のテストのトランザクションと TRUNCATE のロックが循環して
 * デッドロックになることがあるため、その場合は間隔を空けて再試行する
 * （相手のトランザクションが終わればロックは解ける）。
 */
const resetTables = async (db: Db): Promise<void> => {
  for (let attempt = 1; ; attempt++) {
    try {
      await db.transaction(async (tx) => {
        await tx.execute(sql.raw(`SELECT pg_advisory_xact_lock(${RESET_LOCK_KEY})`));
        await tx.execute(
          sql.raw(`TRUNCATE ${allTables.join(", ")} RESTART IDENTITY CASCADE`),
        );
      });
      return;
    } catch (err) {
      if (!isDeadlock(err) || attempt >= RESET_MAX_ATTEMPTS) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 100 * attempt));
    }
  }
};

/** テスト用 DB を返す。スキーマを用意し、毎回全テーブルを空にして返す。 */
export async function createTestDb(): Promise<Db> {
  if (!shared) {
    const pool = new Pool({ connectionString: testDatabaseUrl });
    shared = drizzle(pool, { schema });
    await applySchema(shared);
  }
  // 初回も必ず空にする。前回実行がクラッシュして残ったデータが
  // 次の実行を不安定にしないため（Issue #14）。
  await resetTables(shared);
  return shared;
}
