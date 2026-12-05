/**
 * reconciliationRepository.ts — 入金消込テーブルへのデータアクセス（repositories）。
 *
 * 消込の作成は「入金の充当＋差額調整の取引生成＋過入金の預り金生成」を
 * 1トランザクションで行う。帳簿は入金額そのものを収入として持ち、請求書の
 * 発行では売上を計上しないため、差額は入金額に含まれていない:
 * - 振込手数料: 差額分の売上高（正額）と支払手数料（負額）を対で自動生成し、
 *   その分も消込済みに数える
 * - 売上値引: 差額分の売上高（正額）と売上値引（負額）を対で自動生成し、
 *   その分も消込済みに数える
 *   （対の合計は 0 なので、帳簿の合計は入金額のまま変わらない）
 * - 過入金: 充当しきれない分を預り金の取引（負額）として自動生成し、
 *   入金取引を使い切る（消込済み額には数えない）
 * 解除時は、自動生成した調整取引も一緒に論理削除し、帳簿に残骸を残さない
 * （入金取引そのものは利用者の記録なので消さない）。
 */
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { computeInvoiceSettlement, InvoicePaymentKind, InvoiceSettlement } from "@etax/shared";
import { Db, DbOrTx } from "../lib/db";
import { currentUserId, ownerIdForWrite } from "../lib/tenantContext";
import {
  InvoicePaymentResponse,
  InvoicePaymentsResponse,
  InvoiceSettlementResponse,
} from "../schemas/reconciliation";
import {
  DocumentRow,
  InvoicePaymentRow,
  invoicePaymentsTable,
  TransactionRow,
  transactionsTable,
} from "./schema";
import {
  BULK_INSERT_CHUNK_SIZE,
  chunkArray,
  deleteTransactionRowWith,
  getTransactionRow,
  insertTransactionRowWith,
  transactionToApi,
} from "./transactionRepository";

function paymentOwnerCondition() {
  const owner = currentUserId();
  return owner !== undefined ? eq(invoicePaymentsTable.ownerUserId, owner) : undefined;
}

/**
 * 消込レコードのうち、紐付く取引（および差額調整・過入金の対になる取引）が
 * 論理削除されていないものだけを返す条件。
 */
function activePaymentCondition() {
  return and(
    isNull(transactionsTable.deletedAt),
    sql`(${invoicePaymentsTable.adjustmentTransactionId} IS NULL OR EXISTS (SELECT 1 FROM transactions t_adj WHERE t_adj.id = ${invoicePaymentsTable.adjustmentTransactionId} AND t_adj.deleted_at IS NULL))`,
  );
}

/** 請求書の消込レコードと紐付く取引を1クエリで作成順に取得する（削除済み取引分は除く）。 */
async function listInvoicePaymentRowsWithTransaction(
  db: Db,
  documentId: number,
): Promise<{ payment: InvoicePaymentRow; transaction: TransactionRow }[]> {
  const conditions = [eq(invoicePaymentsTable.documentId, documentId), activePaymentCondition()];
  const ownerCondition = paymentOwnerCondition();
  if (ownerCondition) conditions.push(ownerCondition);
  return db
    .select({ payment: invoicePaymentsTable, transaction: transactionsTable })
    .from(invoicePaymentsTable)
    .innerJoin(transactionsTable, eq(invoicePaymentsTable.transactionId, transactionsTable.id))
    .where(and(...conditions))
    .orderBy(invoicePaymentsTable.id);
}

/** 請求書の消込レコードを作成順に取得する（削除済み取引に紐付く分は除く）。 */
export async function listInvoicePaymentRows(
  db: Db,
  documentId: number,
): Promise<InvoicePaymentRow[]> {
  const rows = await listInvoicePaymentRowsWithTransaction(db, documentId);
  return rows.map((row) => row.payment);
}

function mapPaymentToApi(
  row: InvoicePaymentRow,
  transaction: TransactionRow | null,
): InvoicePaymentResponse {
  return {
    id: row.id,
    document_id: row.documentId,
    transaction_id: row.transactionId,
    adjustment_transaction_id: row.adjustmentTransactionId,
    kind: row.kind as InvoicePaymentKind,
    amount: row.amount,
    transaction: transaction ? transactionToApi(transaction) : null,
    created_at: row.createdAt.toISOString(),
  };
}

/** 消込レコードを API 形式へ変換する（紐付く取引を添える）。 */
export async function paymentToApi(
  db: Db,
  row: InvoicePaymentRow,
): Promise<InvoicePaymentResponse> {
  const transaction = await getTransactionRow(db, row.transactionId);
  return mapPaymentToApi(row, transaction);
}

/** 請求書の消込一覧＋サマリの API レスポンスを組み立てる（結合結果を使い N+1 クエリを発生させない）。 */
export async function fetchPaymentsResponse(
  db: Db,
  document: DocumentRow,
): Promise<InvoicePaymentsResponse> {
  const rows = await listInvoicePaymentRowsWithTransaction(db, document.id);
  const payments = rows.map(({ payment, transaction }) => mapPaymentToApi(payment, transaction));
  const settlement = computeInvoiceSettlement(
    document.totalAmount,
    rows.map(({ payment }) => ({
      kind: payment.kind as InvoicePaymentKind,
      amount: payment.amount,
    })),
  );
  return { payments, settlement: settlementToApi(document.totalAmount, settlement) };
}

export function settlementToApi(
  totalAmount: number,
  settlement: InvoiceSettlement,
): InvoiceSettlementResponse {
  return {
    total_amount: totalAmount,
    settled_amount: settlement.settledAmount,
    remaining_amount: settlement.remainingAmount,
    overpaid_amount: settlement.overpaidAmount,
    status: settlement.status,
  };
}

/**
 * 複数請求書の消込サマリをまとめて計算する（請求書一覧の表示用）。
 * totals は documentId → 税込合計。
 */
export async function settlementSummaries(
  db: DbOrTx,
  totals: ReadonlyMap<number, number>,
): Promise<Map<number, InvoiceSettlement>> {
  const result = new Map<number, InvoiceSettlement>();
  const documentIds = [...totals.keys()];
  if (documentIds.length === 0) return result;
  const ownerCondition = paymentOwnerCondition();
  const rows: InvoicePaymentRow[] = [];
  for (const idChunk of chunkArray(documentIds, BULK_INSERT_CHUNK_SIZE)) {
    const conditions = [
      inArray(invoicePaymentsTable.documentId, idChunk),
      activePaymentCondition(),
    ];
    if (ownerCondition) conditions.push(ownerCondition);
    const joined = await db
      .select({ payment: invoicePaymentsTable })
      .from(invoicePaymentsTable)
      .innerJoin(transactionsTable, eq(invoicePaymentsTable.transactionId, transactionsTable.id))
      .where(and(...conditions));
    for (const row of joined) rows.push(row.payment);
  }
  const byDocument = new Map<number, InvoicePaymentRow[]>();
  for (const row of rows) {
    const list = byDocument.get(row.documentId) ?? [];
    list.push(row);
    byDocument.set(row.documentId, list);
  }
  for (const [documentId, total] of totals) {
    const entries = (byDocument.get(documentId) ?? []).map((row) => ({
      kind: row.kind as InvoicePaymentKind,
      amount: row.amount,
    }));
    result.set(documentId, computeInvoiceSettlement(total, entries));
  }
  return result;
}

/** 取引ごとに、すでに消し込まれた額（充当＋過入金で使い切った分）を集計する。 */
export async function appliedAmountsByTransaction(
  db: DbOrTx,
  transactionIds: readonly number[],
): Promise<Map<number, number>> {
  const result = new Map<number, number>();
  if (transactionIds.length === 0) return result;
  const ownerCondition = paymentOwnerCondition();
  const rows: InvoicePaymentRow[] = [];
  for (const idChunk of chunkArray(transactionIds, BULK_INSERT_CHUNK_SIZE)) {
    const conditions = [
      inArray(invoicePaymentsTable.transactionId, idChunk),
      activePaymentCondition(),
    ];
    if (ownerCondition) conditions.push(ownerCondition);
    const joined = await db
      .select({ payment: invoicePaymentsTable })
      .from(invoicePaymentsTable)
      .innerJoin(transactionsTable, eq(invoicePaymentsTable.transactionId, transactionsTable.id))
      .where(and(...conditions));
    for (const row of joined) rows.push(row.payment);
  }
  for (const row of rows) {
    // 入金取引を使い切るのは payment（充当）と overpayment（預り金化）の2種。
    // fee / discount の transaction_id は自動生成取引で、入金取引とは別物。
    if (row.kind !== InvoicePaymentKind.Payment && row.kind !== InvoicePaymentKind.Overpayment) {
      continue;
    }
    result.set(row.transactionId, (result.get(row.transactionId) ?? 0) + row.amount);
  }
  return result;
}

export interface ReconciliationInput {
  document: DocumentRow;
  paymentTransaction: TransactionRow;
  /** 入金取引から充当する額。 */
  amount: number;
  /** 振込手数料として差額調整する額（0なら調整しない）。 */
  feeAmount: number;
  /** 売上値引として差額調整する額（0なら調整しない）。 */
  discountAmount: number;
  /** 過入金として預り金処理する額（0なら処理しない）。 */
  excessAsDeposit: number;
}

/** 差額調整の自動生成取引の共通項目（入金取引の日付・口座・区分を引き継ぐ）。 */
function adjustmentValues(
  input: ReconciliationInput,
  amount: number,
  category: string,
  description: string,
) {
  const source = input.paymentTransaction;
  return {
    date: source.date,
    fiscalYear: source.fiscalYear || Number(source.date.slice(0, 4)) || 0,
    description,
    amount,
    account: source.account,
    category,
    incomeType: source.incomeType,
    taxCategory: "",
    businessRatioPercent: 100,
    businessRatioBasis: "",
    counterparty: "",
  };
}

/**
 * 消込対象の入金取引（削除されていない自分の取引）を行ロックして取得する。
 * 同じ入金を同時に充当するリクエストを直列にし、未消込額の検証から記録
 * までの間に他の充当が割り込まないようにする。無ければ null。
 */
export async function lockPaymentTransactionRow(
  tx: DbOrTx,
  id: number,
): Promise<TransactionRow | null> {
  const owner = currentUserId();
  const conditions = [eq(transactionsTable.id, id), isNull(transactionsTable.deletedAt)];
  if (owner !== undefined) conditions.push(eq(transactionsTable.ownerUserId, owner));
  const [row] = await tx
    .select()
    .from(transactionsTable)
    .where(and(...conditions))
    .for("update");
  return row ?? null;
}

/**
 * 消込を1件作成する。充当・差額調整・預り金の生成を1トランザクションで
 * 行い、作成した消込レコードを返す。金額の妥当性（残額・未消込額の範囲）は
 * 呼び出し側が、同じトランザクション内で請求書と入金取引をロックしたうえで
 * 検証済みである前提。
 */
export async function insertReconciliation(
  executor: DbOrTx,
  input: ReconciliationInput,
): Promise<InvoicePaymentRow[]> {
  const label = input.document.documentNumber ?? `#${input.document.id}`;
  return executor.transaction(async (tx) => {
    const created: InvoicePaymentRow[] = [];
    const insertRow = async (
      values: Omit<InvoicePaymentRow, "id" | "createdAt" | "ownerUserId">,
    ) => {
      const [row] = await tx
        .insert(invoicePaymentsTable)
        .values({ ...values, ownerUserId: ownerIdForWrite() })
        .returning();
      if (row) created.push(row);
    };
    /**
     * 差額調整の対（差額分の売上高と、支払手数料／売上値引）を作り、消込
     * レコードに紐付ける。transaction_id は負額の調整取引、
     * adjustment_transaction_id は対の売上高の取引。
     */
    const insertAdjustmentPair = async (
      kind: InvoicePaymentKind,
      amount: number,
      category: string,
      description: string,
      revenueDescription: string,
    ) => {
      const revenueTx = await insertTransactionRowWith(
        tx,
        adjustmentValues(input, amount, "売上高", revenueDescription),
      );
      const adjustmentTx = await insertTransactionRowWith(
        tx,
        adjustmentValues(input, -amount, category, description),
      );
      if (!adjustmentTx) return;
      await insertRow({
        documentId: input.document.id,
        transactionId: adjustmentTx.id,
        adjustmentTransactionId: revenueTx?.id ?? null,
        kind,
        amount,
      });
    };
    await insertRow({
      documentId: input.document.id,
      transactionId: input.paymentTransaction.id,
      adjustmentTransactionId: null,
      kind: InvoicePaymentKind.Payment,
      amount: input.amount,
    });
    if (input.feeAmount > 0) {
      await insertAdjustmentPair(
        InvoicePaymentKind.Fee,
        input.feeAmount,
        "支払手数料",
        `振込手数料（請求書 ${label} の差額調整）`,
        `請求書 ${label} の売上（振込手数料の差額調整）`,
      );
    }
    if (input.discountAmount > 0) {
      await insertAdjustmentPair(
        InvoicePaymentKind.Discount,
        input.discountAmount,
        "売上値引",
        `売上値引（請求書 ${label}）`,
        `請求書 ${label} の売上（売上値引の差額調整）`,
      );
    }
    if (input.excessAsDeposit > 0) {
      const depositTx = await insertTransactionRowWith(
        tx,
        adjustmentValues(
          input,
          -input.excessAsDeposit,
          "預り金",
          `過入金の預り金（請求書 ${label}）`,
        ),
      );
      await insertRow({
        documentId: input.document.id,
        transactionId: input.paymentTransaction.id,
        adjustmentTransactionId: depositTx?.id ?? null,
        kind: InvoicePaymentKind.Overpayment,
        amount: input.excessAsDeposit,
      });
    }
    return created;
  });
}

/**
 * 消込を解除する。自動生成した差額調整の対・預り金の取引は一緒に論理削除する。
 * 対象が無ければ false。
 */
export async function deleteReconciliation(
  db: Db,
  documentId: number,
  paymentId: number,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const conditions = [
      eq(invoicePaymentsTable.id, paymentId),
      eq(invoicePaymentsTable.documentId, documentId),
    ];
    const ownerCondition = paymentOwnerCondition();
    if (ownerCondition) conditions.push(ownerCondition);
    const [row] = await tx
      .delete(invoicePaymentsTable)
      .where(and(...conditions))
      .returning();
    if (!row) return false;
    if (
      (row.kind === InvoicePaymentKind.Fee || row.kind === InvoicePaymentKind.Discount) &&
      row.transactionId
    ) {
      await deleteTransactionRowWith(tx, row.transactionId);
    }
    if (row.adjustmentTransactionId) {
      await deleteTransactionRowWith(tx, row.adjustmentTransactionId);
    }
    return true;
  });
}
