/**
 * receiptRepository.ts — 証憑（領収書画像）と取引の紐付け（repositories）。
 *
 * 画像そのものはストレージにあり、本テーブルはファイルID・解析結果・
 * 紐付け先の取引を持つ。解析のたびに fileId で upsert し、紐付けは
 * link / unlink で付け替える。行 → API 形式への変換もここで行う。
 */
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { Db, DbOrTx } from "../lib/db";
import { currentUserId, ownerIdForWrite } from "../lib/tenantContext";
import {
  AnalyzeReceiptResponse,
  ReceiptHistoryEntryResponse,
  ReceiptResponse,
  ReceiptSchema,
} from "../schemas/receipt";
import {
  ReceiptHistoryRow,
  receiptHistoryTable,
  ReceiptRow,
  receiptsTable,
  transactionsTable,
} from "./schema";
import { getTransactionRow } from "./transactionRepository";

/** DB行を API レスポンス形式（snake_case）に変換する。 */
/** 証憑の中身を取得する URL（GET /api/receipts/{fileId}/content）。 */
function receiptContentUrl(fileId: string): string {
  return `/api/receipts/${encodeURIComponent(fileId)}/content`;
}

export function receiptToApi(row: ReceiptRow): ReceiptResponse {
  return {
    id: row.id,
    file_id: row.fileId,
    mime_type: row.mimeType,
    extracted: (row.extracted as AnalyzeReceiptResponse | null) ?? null,
    transaction_id: row.transactionId,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
    content_url: receiptContentUrl(row.fileId),
  };
}

/** 変更履歴に保存したスナップショット。取得 URL は読み出すときに付け直す。 */
const receiptSnapshotSchema = ReceiptSchema.omit({ content_url: true });

/** 保存したスナップショットを API 形式に戻す。形が崩れていれば例外にする。 */
function receiptSnapshotToApi(value: unknown): ReceiptResponse | null {
  if (value === null || value === undefined) return null;
  const snapshot = receiptSnapshotSchema.parse(value);
  return { ...snapshot, content_url: receiptContentUrl(snapshot.file_id) };
}

/** 変更履歴の DB 行を API レスポンス形式に変換する。 */
export function receiptHistoryToApi(row: ReceiptHistoryRow): ReceiptHistoryEntryResponse {
  return {
    id: row.id,
    receipt_id: row.receiptId,
    action: row.action,
    before: receiptSnapshotToApi(row.before),
    after: receiptSnapshotToApi(row.after),
    created_at: row.createdAt.toISOString(),
  };
}

/** 証憑の変更履歴を1行残す。呼び出し側の実行単位（トランザクション）の中で呼ぶ。 */
async function recordReceiptHistory(
  executor: DbOrTx,
  receiptId: number,
  action: "created" | "updated" | "linked" | "unlinked",
  before: ReceiptResponse | null,
  after: ReceiptResponse | null,
): Promise<void> {
  await executor.insert(receiptHistoryTable).values({ receiptId, action, before, after });
}

/** 証憑を ID で取得する（現在のテナントのものだけ。他テナントの証憑は null）。 */
export async function getReceiptRow(db: DbOrTx, id: number): Promise<ReceiptRow | null> {
  const rows = await db.select().from(receiptsTable).where(eq(receiptsTable.id, id));
  const row = rows[0] ?? null;
  if (!row || !isReceiptAccessible(row)) return null;
  return row;
}

/** 証憑の変更履歴を新しい順に返す（現在のテナントが所有しない証憑は空配列）。 */
export async function listReceiptHistoryRows(
  db: Db,
  receiptId: number,
): Promise<ReceiptHistoryRow[]> {
  const receipt = await getReceiptRow(db, receiptId);
  if (!receipt) return [];
  return db
    .select()
    .from(receiptHistoryTable)
    .where(eq(receiptHistoryTable.receiptId, receiptId))
    .orderBy(desc(receiptHistoryTable.id));
}

/** fileId の行を所有者を問わず取得する（所有権判定専用。通常の読み取りには使わない）。 */
async function getReceiptRowByFileIdUnscoped(
  db: DbOrTx,
  fileId: string,
  options?: { forUpdate?: boolean },
): Promise<ReceiptRow | null> {
  const query = db.select().from(receiptsTable).where(eq(receiptsTable.fileId, fileId));
  const rows = await (options?.forUpdate ? query.for("update") : query);
  return rows[0] ?? null;
}

/**
 * その fileId を現在のテナントが扱えるか。他テナントの証憑は存在しない
 * ものとして扱う（IDOR 防止）。文脈が無い（認証オフ）場合は常に対象。
 */
function isReceiptAccessible(row: ReceiptRow): boolean {
  const owner = currentUserId();
  return owner === undefined || row.ownerUserId === owner;
}

/** 解析結果を fileId で upsert する（紐付けは保持する）。変更履歴も同じ実行単位で残す。 */
export async function upsertReceiptExtraction(
  db: Db,
  fileId: string,
  mimeType: string,
  extracted: AnalyzeReceiptResponse,
): Promise<ReceiptRow | null> {
  return db.transaction(async (tx) => {
    const existing = await getReceiptRowByFileIdUnscoped(tx, fileId, { forUpdate: true });
    if (existing) {
      // 他テナントの証憑は上書きしない（解析結果の横取り・改竄を防ぐ）。
      if (!isReceiptAccessible(existing)) return null;
      const updated = await tx
        .update(receiptsTable)
        .set({ mimeType, extracted, updatedAt: new Date() })
        .where(
          and(
            eq(receiptsTable.fileId, fileId),
            eq(receiptsTable.ownerUserId, existing.ownerUserId),
          ),
        )
        .returning();
      const row = updated[0] ?? null;
      if (row) {
        await recordReceiptHistory(
          tx,
          row.id,
          "updated",
          receiptToApi(existing),
          receiptToApi(row),
        );
      }
      return row;
    }
    const inserted = await tx
      .insert(receiptsTable)
      .values({ fileId, mimeType, extracted, ownerUserId: ownerIdForWrite() })
      .returning();
    const row = inserted[0] ?? null;
    if (row) {
      await recordReceiptHistory(tx, row.id, "created", null, receiptToApi(row));
    }
    return row;
  });
}

export async function getReceiptRowByFileId(db: Db, fileId: string): Promise<ReceiptRow | null> {
  const row = await getReceiptRowByFileIdUnscoped(db, fileId);
  if (!row || !isReceiptAccessible(row)) return null;
  return row;
}

/**
 * 指定 fileId の証憑が他テナント所有であるか判定する（IDOR 防止）。
 * 未登録の fileId（アップロード直後の初回解析前）や自テナント所有は false。
 */
export async function isReceiptFileOwnedByAnotherTenant(db: Db, fileId: string): Promise<boolean> {
  const row = await getReceiptRowByFileIdUnscoped(db, fileId);
  return row !== null && !isReceiptAccessible(row);
}

/** ILIKE の部分一致検索でワイルドカード文字をリテラル一致へエスケープする。 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/** 証憑の検索条件（解析結果の日付・金額・取引先で絞り込む）。 */
export interface ReceiptSearchFilter {
  dateFrom?: string;
  dateTo?: string;
  amountMin?: number;
  amountMax?: number;
  payee?: string;
}

export async function listReceiptRows(
  db: Db,
  filter: ReceiptSearchFilter = {},
): Promise<ReceiptRow[]> {
  const owner = currentUserId();
  const conditions = [];
  if (owner !== undefined) conditions.push(eq(receiptsTable.ownerUserId, owner));
  // 検索は解析結果（extracted）の項目に対して行う。解析結果の無い証憑は
  // 条件に一致しない（NULL との比較は真にならない）ため、絞り込み時は返らない。
  // 金額は非数値文字列が入っていてもキャストエラーにならないよう数値形式のときだけ評価する。
  const numericAmount = sql`CASE WHEN (${receiptsTable.extracted}->>'amount') ~ '^-?[0-9]+(\\.[0-9]+)?$' THEN (${receiptsTable.extracted}->>'amount')::numeric END`;
  if (filter.dateFrom) {
    conditions.push(sql`${receiptsTable.extracted}->>'date' >= ${filter.dateFrom}`);
  }
  if (filter.dateTo) {
    conditions.push(sql`${receiptsTable.extracted}->>'date' <= ${filter.dateTo}`);
  }
  if (filter.amountMin !== undefined) {
    conditions.push(sql`${numericAmount} >= ${filter.amountMin}`);
  }
  if (filter.amountMax !== undefined) {
    conditions.push(sql`${numericAmount} <= ${filter.amountMax}`);
  }
  if (filter.payee) {
    conditions.push(
      sql`${receiptsTable.extracted}->>'payee' ilike ${`%${escapeLikePattern(filter.payee)}%`} escape '\\'`,
    );
  }
  const query = db.select().from(receiptsTable);
  const scoped = conditions.length > 0 ? query.where(and(...conditions)) : query;
  return scoped.orderBy(desc(receiptsTable.createdAt));
}

export async function listReceiptRowsForTransaction(
  db: Db,
  transactionId: number,
): Promise<ReceiptRow[]> {
  const owner = currentUserId();
  const conditions = [
    eq(receiptsTable.transactionId, transactionId),
    isNull(transactionsTable.deletedAt),
  ];
  if (owner !== undefined) {
    conditions.push(eq(receiptsTable.ownerUserId, owner));
    conditions.push(eq(transactionsTable.ownerUserId, owner));
  }
  const rows = await db
    .select({ receipt: receiptsTable })
    .from(receiptsTable)
    .innerJoin(transactionsTable, eq(receiptsTable.transactionId, transactionsTable.id))
    .where(and(...conditions))
    .orderBy(desc(receiptsTable.createdAt));
  return rows.map((r) => r.receipt);
}

/**
 * 証憑を取引へ紐付ける（executor 版）。呼び出し側のトランザクション内で使う。
 * 証憑レコードが無ければ作り、変更履歴も同じ実行単位で残す。
 * 紐付け先は現在のテナントの削除されていない取引に限り、それ以外は null。
 */
export async function linkReceiptRowWith(
  executor: DbOrTx,
  fileId: string,
  transactionId: number,
): Promise<ReceiptRow | null> {
  if (!(await getTransactionRow(executor, transactionId))) return null;
  const existing = await getReceiptRowByFileIdUnscoped(executor, fileId, { forUpdate: true });
  if (!existing) {
    const inserted = await executor
      .insert(receiptsTable)
      .values({ fileId, transactionId, ownerUserId: ownerIdForWrite() })
      .returning();
    const row = inserted[0] ?? null;
    if (row) {
      await recordReceiptHistory(executor, row.id, "created", null, receiptToApi(row));
    }
    return row;
  }
  // 他テナントの証憑は紐付け直さない。
  if (!isReceiptAccessible(existing)) return null;
  const updated = await executor
    .update(receiptsTable)
    .set({ transactionId, updatedAt: new Date() })
    .where(
      and(eq(receiptsTable.fileId, fileId), eq(receiptsTable.ownerUserId, existing.ownerUserId)),
    )
    .returning();
  const row = updated[0] ?? null;
  if (row) {
    await recordReceiptHistory(
      executor,
      row.id,
      "linked",
      receiptToApi(existing),
      receiptToApi(row),
    );
  }
  return row;
}

/** 証憑を取引へ紐付ける。更新と変更履歴の記録を1トランザクションで行う。 */
export async function linkReceiptRow(
  db: Db,
  fileId: string,
  transactionId: number,
): Promise<ReceiptRow | null> {
  return db.transaction((tx) => linkReceiptRowWith(tx, fileId, transactionId));
}

/** 紐付けを外す。証憑レコードが無ければ null。他テナントの証憑も null。変更履歴も残す。 */
export async function unlinkReceiptRow(db: Db, fileId: string): Promise<ReceiptRow | null> {
  return db.transaction(async (tx) => {
    const existing = await getReceiptRowByFileIdUnscoped(tx, fileId, { forUpdate: true });
    if (!existing || !isReceiptAccessible(existing)) return null;
    const updated = await tx
      .update(receiptsTable)
      .set({ transactionId: null, updatedAt: new Date() })
      .where(
        and(eq(receiptsTable.fileId, fileId), eq(receiptsTable.ownerUserId, existing.ownerUserId)),
      )
      .returning();
    const row = updated[0] ?? null;
    if (row) {
      await recordReceiptHistory(tx, row.id, "unlinked", receiptToApi(existing), receiptToApi(row));
    }
    return row;
  });
}
