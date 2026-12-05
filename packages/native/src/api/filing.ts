/**
 * filing.ts — 申告ステータス・申告入力・提出の記録・納税者プロフィール・
 * 開業入力・e-Tax 出力のAPI。
 */
import * as sdk from "@etax/api-client";
import { DeductionState } from "@etax/shared";
import { File } from "expo-file-system";
import { ApiResult, dataOf, dataOrNull, longRequest, succeeded } from "./client";
import { readLocalFileBytes, saveApiFile, uploadViaPresignedUrl } from "./files";
import {
  BusinessStartInputs,
  ExportBusinessStartPdfRequest,
  ExportBusinessStartPdfResponse,
  ExportConsumptionXtxRequest,
  ExportConsumptionXtxResponse,
  ExportDomicilePdfRequest,
  ExportDomicilePdfResponse,
  ExportReturnPdfResponse,
  ExportXtxRequest,
  ExportXtxResponse,
  FilingSnapshot,
  FilingSnapshotFigures,
  FilingStatus,
  FilingSubmission,
  FilingSubmissionHistoryEntry,
  FilingSubmissionKind,
  TaxpayerProfileResult,
  XtxTaxpayerInput,
} from "./types";

/* ---------- 申告ステータス ---------- */

/** 申告ステータス一覧。取得できない場合は null。 */
export async function fetchFilingStatuses(): Promise<FilingStatus[] | null> {
  const data = await dataOrNull(sdk.listFilingStatuses());
  return data?.statuses ?? null;
}

/** 申告ステータスの部分更新。失敗した場合は null。 */
export async function updateFilingStatus(
  year: number,
  patch: { confirmed?: boolean; calculated?: boolean; submitted?: boolean },
): Promise<FilingStatus | null> {
  const data = await dataOrNull(sdk.updateFilingStatus({ path: { year }, body: patch }));
  return data?.status ?? null;
}

/* ---------- 保存値の取得結果 ---------- */

/**
 * 保存値の取得結果。未保存（unsaved）と取得できなかった（failed）を分ける。
 * 取得の失敗を未保存と読んで空の入力から保存すると、サーバーの値を
 * 全体置換で消してしまうため、編集を始めてよいのは saved / unsaved のときだけ。
 */
export type SavedValueResult<T> =
  | { kind: "saved"; value: T }
  | { kind: "unsaved" }
  | { kind: "failed" };

/**
 * GET の結果を SavedValueResult にする。pick は応答の形を確かめて保存値を返し、
 * 未保存なら null、形が違えば undefined を返す（JSON でない応答や途中の
 * プロキシの応答を未保存と読まないため）。
 */
async function fetchSavedValue<D, T>(
  pending: Promise<ApiResult<D>>,
  pick: (data: D) => T | null | undefined,
): Promise<SavedValueResult<T>> {
  const data = await dataOrNull(pending);
  if (typeof data !== "object" || data === null) return { kind: "failed" };
  const value = pick(data);
  if (value === undefined) return { kind: "failed" };
  return value === null ? { kind: "unsaved" } : { kind: "saved", value };
}

/* ---------- 申告入力（控除等） ---------- */

/** 対象年の申告入力をDBから取得する。 */
export async function fetchFilingInputsResult(year: number): Promise<SavedValueResult<unknown>> {
  return fetchSavedValue(sdk.getFilingInputs({ path: { year } }), (data) =>
    "state" in data ? (data.state ?? null) : undefined,
  );
}

/** 対象年の申告入力の保存値。未保存と取得失敗はどちらも null（有無の表示だけに使う）。 */
export async function fetchFilingInputs(
  year: number,
): Promise<{ state: unknown } | null> {
  const result = await fetchFilingInputsResult(year);
  return result.kind === "saved" ? { state: result.value } : null;
}

/** 対象年の申告入力をDBへ保存する。失敗した場合は false。 */
export async function saveFilingInputs(year: number, state: DeductionState): Promise<boolean> {
  return succeeded(sdk.saveFilingInputs({ path: { year }, body: { state: { ...state } } }));
}

/* ---------- 確定スナップショット ---------- */

/** 対象年の確定スナップショット一覧。失敗した場合は null。 */
export async function fetchFilingSnapshots(year: number): Promise<FilingSnapshot[] | null> {
  const data = await dataOrNull(sdk.listFilingSnapshots({ path: { year } }));
  return data?.snapshots ?? null;
}

/** 確定スナップショットを1件追加する。失敗した場合は null。 */
export async function createFilingSnapshot(
  year: number,
  figures: FilingSnapshotFigures,
): Promise<FilingSnapshot | null> {
  return dataOrNull(sdk.createFilingSnapshot({ path: { year }, body: { figures } }));
}

/* ---------- 提出の記録 ---------- */

/** 対象年の提出の記録一覧。取得できない場合は null。 */
export async function fetchFilingSubmissions(
  year: number,
): Promise<FilingSubmission[] | null> {
  const data = await dataOrNull(sdk.getFilingSubmissions({ path: { year } }));
  return data?.submissions ?? null;
}

/** 提出の記録（受付番号・提出日）を保存する。失敗した場合は null。 */
export async function saveFilingSubmission(
  year: number,
  kind: FilingSubmissionKind,
  input: { acceptance_number: string; submitted_date: string | null },
): Promise<FilingSubmission | null> {
  const data = await dataOrNull(sdk.saveFilingSubmission({ path: { year, kind }, body: input }));
  return data?.submission ?? null;
}

/** 提出の記録を削除する（受信通知PDFの実体も消える）。 */
export async function deleteFilingSubmission(
  year: number,
  kind: FilingSubmissionKind,
): Promise<boolean> {
  return succeeded(sdk.deleteFilingSubmission({ path: { year, kind } }));
}

/** 受信通知PDF（端末上のファイル）を提出の記録へ添付する。 */
export async function uploadFilingReceiptPdf(
  year: number,
  kind: FilingSubmissionKind,
  uri: string,
): Promise<FilingSubmission> {
  const bytes = await readLocalFileBytes(uri);
  const fileId = await uploadViaPresignedUrl(bytes, "application/pdf", "filing_receipt");
  const data = await dataOf(
    sdk.attachFilingReceipt({ path: { year, kind }, body: { file_id: fileId } }),
  );
  return data.submission;
}

/** 受信通知PDFを認証付きで取得し、ファイルに保存する。 */
export async function downloadFilingReceiptPdf(
  year: number,
  kind: FilingSubmissionKind,
  filename: string,
): Promise<File> {
  return saveApiFile(
    sdk.getFilingReceiptContent({ ...longRequest, path: { year, kind }, parseAs: "arrayBuffer" }),
    filename,
  );
}

/** 対象年の提出の記録の変更履歴（新しい順）。取得できない場合は null。 */
export async function fetchFilingSubmissionHistory(
  year: number,
): Promise<FilingSubmissionHistoryEntry[] | null> {
  const data = await dataOrNull(sdk.getFilingSubmissionHistory({ path: { year } }));
  return data?.history ?? null;
}

/* ---------- 納税者プロフィール ---------- */

/**
 * 納税者プロフィール（年度別・DB保存）を取得する。対象年の保存が無ければ
 * サーバーが過去年の引き継ぎか空のプロフィールを返すので、成功は常に saved。
 */
export async function fetchTaxpayerProfileResult(
  year: number,
): Promise<SavedValueResult<TaxpayerProfileResult>> {
  return fetchSavedValue(sdk.getTaxpayerProfile({ path: { year } }), (data) =>
    "taxpayer" in data ? data : undefined,
  );
}

/** 納税者プロフィール。取得できない場合は null（有無の表示だけに使う）。 */
export async function fetchTaxpayerProfile(
  year: number,
): Promise<TaxpayerProfileResult | null> {
  const result = await fetchTaxpayerProfileResult(year);
  return result.kind === "saved" ? result.value : null;
}

/** 納税者プロフィールを対象年としてDBへ保存する。失敗した場合は false。 */
export async function saveTaxpayerProfile(
  year: number,
  taxpayer: XtxTaxpayerInput,
): Promise<boolean> {
  return succeeded(sdk.saveTaxpayerProfile({ path: { year }, body: taxpayer }));
}

/* ---------- 開業入力 ---------- */

/** 開業の専用入力を取得する。 */
export async function fetchBusinessStartInputsResult(): Promise<
  SavedValueResult<BusinessStartInputs>
> {
  return fetchSavedValue(sdk.getBusinessStartInputs(), (data) =>
    "state" in data ? (data.state ?? null) : undefined,
  );
}

/** 開業の専用入力をDBへ保存する。失敗した場合は false。 */
export async function saveBusinessStartInputs(state: BusinessStartInputs): Promise<boolean> {
  return succeeded(sdk.saveBusinessStartInputs({ body: { state } }));
}

/* ---------- e-Tax 出力 ---------- */

/** e-Tax 申告等データ（XTX）を生成する。 */
export async function exportXtxFile(request: ExportXtxRequest): Promise<ExportXtxResponse> {
  return dataOf(sdk.exportXtx({ body: request }));
}

/** 申告書の紙イメージ PDF を生成する。リクエスト形式は XTX 出力と共通。 */
export async function exportReturnPdfFile(
  request: ExportXtxRequest,
): Promise<ExportReturnPdfResponse> {
  return dataOf(sdk.exportReturnPdf({ body: request }));
}

/** 納税地の異動申出書（印刷用 PDF）を生成する。 */
export async function exportDomicilePdfFile(
  request: ExportDomicilePdfRequest,
): Promise<ExportDomicilePdfResponse> {
  return dataOf(sdk.exportDomicilePdf({ body: request }));
}

/** 個人事業の開業・廃業等届出書（印刷用 PDF）を生成する。 */
export async function exportOpeningNoticePdfFile(
  request: ExportBusinessStartPdfRequest,
): Promise<ExportBusinessStartPdfResponse> {
  return dataOf(sdk.exportOpeningNoticePdf({ body: request }));
}

/** 所得税の青色申告承認申請書（印刷用 PDF）を生成する。 */
export async function exportBlueReturnPdfFile(
  request: ExportBusinessStartPdfRequest,
): Promise<ExportBusinessStartPdfResponse> {
  return dataOf(sdk.exportBlueReturnPdf({ body: request }));
}

/** 消費税申告書（本則）のXTXを生成する。 */
export async function exportConsumptionXtxFile(
  request: ExportConsumptionXtxRequest,
): Promise<ExportConsumptionXtxResponse> {
  return dataOf(sdk.exportConsumptionXtx({ body: request }));
}
