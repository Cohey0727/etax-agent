/**
 * filingSubmissionRepository.ts — 提出の記録（受付番号・受信通知PDF）への
 * データアクセス（repositories）。
 *
 * 変更はすべて filing_submission_history へ変更前後のスナップショットと
 * ともに記録する（電子帳簿保存法の訂正・削除履歴に相当する仕組みで、
 * 取引の transaction_history と同じ方式）。行 → API 形式への変換もここ。
 */
import { and, asc, desc, eq } from "drizzle-orm";
import { Db, DbOrTx } from "../lib/db";
import { currentUserId, ownerIdForWrite } from "../lib/tenantContext";
import { z } from "@hono/zod-openapi";
import {
  FilingSubmissionHistoryEntryResponse,
  FilingSubmissionKind,
  FilingSubmissionResponse,
  FilingSubmissionSchema,
} from "../schemas/filingSubmission";
import {
  FilingSubmissionHistoryRow,
  FilingSubmissionRow,
  filingSubmissionHistoryTable,
  filingSubmissionsTable,
} from "./schema";

/** DB行を API レスポンス形式（snake_case）に変換する。 */
/** 受信通知PDFを取得する URL（GET /api/filing-submissions/{year}/{kind}/receipt/content）。 */
function filingReceiptContentUrl(year: number, kind: string): string {
  return `/api/filing-submissions/${year}/${encodeURIComponent(kind)}/receipt/content`;
}

export function filingSubmissionToApi(row: FilingSubmissionRow): FilingSubmissionResponse {
  return {
    year: row.year,
    kind: row.kind as FilingSubmissionKind,
    acceptance_number: row.acceptanceNumber,
    submitted_date: row.submittedDate,
    receipt: row.receiptFileId
      ? {
          file_id: row.receiptFileId,
          mime_type: row.receiptMimeType,
          content_url: filingReceiptContentUrl(row.year, row.kind),
        }
      : null,
    updated_at: row.updatedAt.toISOString(),
  };
}

/** 変更履歴に保存したスナップショット。受信通知の取得 URL は読み出すときに付け直す。 */
const filingSubmissionSnapshotSchema = FilingSubmissionSchema.extend({
  receipt: z.object({ file_id: z.string(), mime_type: z.string() }).nullable(),
});

/** 保存したスナップショットを API 形式に戻す。形が崩れていれば例外にする。 */
function filingSubmissionSnapshotToApi(value: unknown): FilingSubmissionResponse | null {
  if (value === null || value === undefined) return null;
  const snapshot = filingSubmissionSnapshotSchema.parse(value);
  return {
    ...snapshot,
    receipt: snapshot.receipt
      ? {
          ...snapshot.receipt,
          content_url: filingReceiptContentUrl(snapshot.year, snapshot.kind),
        }
      : null,
  };
}

/** 変更履歴の DB 行を API レスポンス形式に変換する。 */
export function filingSubmissionHistoryToApi(
  row: FilingSubmissionHistoryRow,
): FilingSubmissionHistoryEntryResponse {
  return {
    id: row.id,
    year: row.year,
    kind: row.kind as FilingSubmissionKind,
    action: row.action,
    before: filingSubmissionSnapshotToApi(row.before),
    after: filingSubmissionSnapshotToApi(row.after),
    created_at: row.createdAt.toISOString(),
  };
}

/** 対象年の提出の記録の変更履歴を新しい順に取得する。 */
export async function listFilingSubmissionHistoryRows(
  db: DbOrTx,
  year: number,
): Promise<FilingSubmissionHistoryRow[]> {
  const owner = currentUserId();
  const conditions = [eq(filingSubmissionHistoryTable.year, year)];
  if (owner !== undefined) {
    conditions.push(eq(filingSubmissionHistoryTable.ownerUserId, owner));
  }
  return db
    .select()
    .from(filingSubmissionHistoryTable)
    .where(and(...conditions))
    .orderBy(desc(filingSubmissionHistoryTable.id));
}

/** 現在のテナントで対象（年度×税目）の行を引く条件。 */
function targetConditions(year: number, kind: FilingSubmissionKind) {
  const owner = currentUserId();
  const conditions = [eq(filingSubmissionsTable.year, year), eq(filingSubmissionsTable.kind, kind)];
  if (owner !== undefined) conditions.push(eq(filingSubmissionsTable.ownerUserId, owner));
  return and(...conditions);
}

/** 対象（年度×税目）の提出記録を取得する。無ければ null。 */
export async function getFilingSubmissionRow(
  db: DbOrTx,
  year: number,
  kind: FilingSubmissionKind,
  options?: { forUpdate?: boolean },
): Promise<FilingSubmissionRow | null> {
  const query = db.select().from(filingSubmissionsTable).where(targetConditions(year, kind));
  const rows = await (options?.forUpdate ? query.for("update") : query);
  return rows[0] ?? null;
}

/** fileId で受信通知が添付された行を取得する（自テナント内の重複添付検出用）。 */
export async function getFilingSubmissionRowByFileId(
  db: DbOrTx,
  fileId: string,
): Promise<FilingSubmissionRow | null> {
  const owner = currentUserId();
  const conditions = [eq(filingSubmissionsTable.receiptFileId, fileId)];
  if (owner !== undefined) conditions.push(eq(filingSubmissionsTable.ownerUserId, owner));
  const rows = await db
    .select()
    .from(filingSubmissionsTable)
    .where(and(...conditions));
  return rows[0] ?? null;
}

/** 対象年の提出記録を税目順で取得する。 */
export async function listFilingSubmissionRows(
  db: DbOrTx,
  year: number,
): Promise<FilingSubmissionRow[]> {
  const owner = currentUserId();
  const conditions = [eq(filingSubmissionsTable.year, year)];
  if (owner !== undefined) conditions.push(eq(filingSubmissionsTable.ownerUserId, owner));
  return db
    .select()
    .from(filingSubmissionsTable)
    .where(and(...conditions))
    .orderBy(asc(filingSubmissionsTable.kind));
}

export interface FilingSubmissionPatch {
  acceptanceNumber?: string;
  submittedDate?: string | null;
  receiptFileId?: string | null;
  receiptMimeType?: string;
}

/**
 * 提出記録を作成または部分更新し、変更履歴を1行残す（executor 版）。
 * 変更前の行も返すため、呼び出し側が差し替え前の添付ファイルIDを安全に参照できる。
 */
export async function upsertFilingSubmissionRowWith(
  tx: DbOrTx,
  year: number,
  kind: FilingSubmissionKind,
  patch: FilingSubmissionPatch,
): Promise<{ row: FilingSubmissionRow; before: FilingSubmissionRow | null }> {
  const before = await getFilingSubmissionRow(tx, year, kind, { forUpdate: true });
  const now = new Date();
  const [row] = await tx
    .insert(filingSubmissionsTable)
    .values({
      year,
      kind,
      ownerUserId: ownerIdForWrite(),
      acceptanceNumber: patch.acceptanceNumber ?? "",
      submittedDate: patch.submittedDate ?? null,
      receiptFileId: patch.receiptFileId ?? null,
      receiptMimeType: patch.receiptMimeType ?? "",
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [
        filingSubmissionsTable.ownerUserId,
        filingSubmissionsTable.year,
        filingSubmissionsTable.kind,
      ],
      set: {
        ...(patch.acceptanceNumber !== undefined
          ? { acceptanceNumber: patch.acceptanceNumber }
          : {}),
        ...(patch.submittedDate !== undefined ? { submittedDate: patch.submittedDate } : {}),
        ...(patch.receiptFileId !== undefined ? { receiptFileId: patch.receiptFileId } : {}),
        ...(patch.receiptMimeType !== undefined ? { receiptMimeType: patch.receiptMimeType } : {}),
        updatedAt: now,
      },
    })
    .returning();
  await tx.insert(filingSubmissionHistoryTable).values({
    year,
    kind,
    ownerUserId: ownerIdForWrite(),
    action: before ? "updated" : "created",
    before: before ? filingSubmissionToApi(before) : null,
    after: row ? filingSubmissionToApi(row) : null,
    createdAt: now,
  });
  return { row: row!, before };
}

/**
 * 提出記録を作成または部分更新し、変更履歴を1行残す。
 * patch で指定された項目だけを書き換える。
 */
export async function upsertFilingSubmissionRow(
  db: Db,
  year: number,
  kind: FilingSubmissionKind,
  patch: FilingSubmissionPatch,
): Promise<FilingSubmissionRow> {
  const { row } = await db.transaction((tx) =>
    upsertFilingSubmissionRowWith(tx, year, kind, patch),
  );
  return row;
}

/**
 * 提出記録を削除し、変更履歴を1行残す。削除した行を返す
 * （無ければ null）。受信通知の実体の削除は呼び出し側で行う。
 */
export async function deleteFilingSubmissionRow(
  db: Db,
  year: number,
  kind: FilingSubmissionKind,
): Promise<FilingSubmissionRow | null> {
  return db.transaction(async (tx) => {
    const [before] = await tx
      .delete(filingSubmissionsTable)
      .where(targetConditions(year, kind))
      .returning();
    if (!before) return null;
    await tx.insert(filingSubmissionHistoryTable).values({
      year,
      kind,
      ownerUserId: ownerIdForWrite(),
      action: "deleted" as const,
      before: filingSubmissionToApi(before),
      after: null,
      createdAt: new Date(),
    });
    return before;
  });
}
