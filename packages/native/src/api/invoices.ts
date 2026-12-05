/**
 * invoices.ts — 請求書と消込のAPI。
 */
import * as sdk from "@etax/api-client";
import { File } from "expo-file-system";
import { ApiResult, dataOf, dataOrNull, longRequest } from "./client";
import { saveApiFile } from "./files";
import {
  CreateInvoicePaymentInput,
  InvoiceInput,
  InvoicePaymentsResult,
  InvoiceRecord,
  InvoiceSearchFilters,
  ReconciliationCandidateRecord,
} from "./types";

/** 請求書の一覧を取得する（検索条件つき）。DB未接続の場合は null。 */
export async function fetchInvoices(
  filters: InvoiceSearchFilters = {},
): Promise<InvoiceRecord[] | null> {
  const data = await dataOrNull(
    sdk.listInvoices({
      query: {
        q: filters.q || undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
        min_total: filters.min_total,
        max_total: filters.max_total,
        status: filters.status || undefined,
      },
    }),
  );
  return data?.invoices ?? null;
}

/** 請求書の応答から請求書を取り出す。無ければ message で失敗する。 */
async function invoiceOf(
  pending: Promise<ApiResult<{ invoice: InvoiceRecord | null }>>,
  message: string,
): Promise<InvoiceRecord> {
  const data = await dataOf(pending);
  if (!data.invoice) throw new Error(message);
  return data.invoice;
}

/** 請求書（下書き）を作成する。 */
export async function createInvoice(input: InvoiceInput): Promise<InvoiceRecord> {
  return invoiceOf(sdk.createInvoice({ body: input }), "請求書の作成に失敗しました");
}

/** 請求書（下書き）を更新する。 */
export async function updateInvoice(id: number, input: InvoiceInput): Promise<InvoiceRecord> {
  return invoiceOf(sdk.updateInvoice({ path: { id }, body: input }), "請求書の更新に失敗しました");
}

/** 請求書（下書き）を削除する。 */
export async function deleteInvoice(id: number): Promise<void> {
  await dataOf(sdk.deleteInvoice({ path: { id } }));
}

/** 請求書を発行する（採番され、以後は変更できない）。 */
export async function issueInvoice(id: number): Promise<InvoiceRecord> {
  return invoiceOf(sdk.issueInvoice({ path: { id } }), "請求書の発行に失敗しました");
}

/** 発行済み請求書の修正用下書きを作成する。 */
export async function createInvoiceCorrection(id: number): Promise<InvoiceRecord> {
  return invoiceOf(sdk.createInvoiceCorrection({ path: { id } }), "修正用下書きの作成に失敗しました");
}

/** 請求書の消込一覧とサマリを取得する。DB未接続の場合は null。 */
export async function fetchInvoicePayments(
  invoiceId: number,
): Promise<InvoicePaymentsResult | null> {
  return dataOrNull(sdk.listInvoicePayments({ path: { id: invoiceId } }));
}

/** 請求書へ入金を消し込む。 */
export async function createInvoicePayment(
  invoiceId: number,
  input: CreateInvoicePaymentInput,
): Promise<InvoicePaymentsResult> {
  return dataOf(sdk.createInvoicePayment({ path: { id: invoiceId }, body: input }));
}

/** 請求書の消込を解除する。 */
export async function deleteInvoicePayment(
  invoiceId: number,
  paymentId: number,
): Promise<InvoicePaymentsResult> {
  return dataOf(sdk.deleteInvoicePayment({ path: { id: invoiceId, paymentId } }));
}

/** 消込候補の自動推測を取得する。DB未接続の場合は null。 */
export async function fetchPaymentSuggestions(
  invoiceId: number,
): Promise<ReconciliationCandidateRecord[] | null> {
  const data = await dataOrNull(sdk.listPaymentSuggestions({ path: { id: invoiceId } }));
  return data?.candidates ?? null;
}

/** 発行済み請求書のPDFを取得し、ファイルに保存する。 */
export async function downloadInvoicePdf(invoice: InvoiceRecord): Promise<File> {
  return saveApiFile(
    sdk.exportInvoicePdf({ ...longRequest, path: { id: invoice.id }, parseAs: "arrayBuffer" }),
    `請求書_${invoice.document_number ?? invoice.id}.pdf`,
  );
}
