/**
 * filing.ts — 申告（ステータス・提出の記録・確定スナップショット・申告入力）の API 呼び出し。
 */
import * as sdk from "@etax/api-client";
import { DeductionState } from "@etax/shared";
import {
  FilingSnapshot,
  FilingSnapshotFigures,
  FilingStatus,
  FilingSubmission,
  FilingSubmissionHistoryEntry,
  FilingSubmissionKind,
  TaxpayerProfileResult,
  XtxTaxpayerInput,
} from "@types";
import { dataOf, dataOrNull, succeeded, uploadViaPresignedUrl } from "./apiResult";

/** 申告ステータス一覧。DB未接続などで取得できない場合は null。 */
export async function fetchFilingStatuses(): Promise<FilingStatus[] | null> {
  const data = await dataOrNull(sdk.listFilingStatuses());
  return data ? data.statuses : null;
}

/** 申告ステータスの部分更新。失敗した場合は null。 */
export async function updateFilingStatus(
  year: number,
  patch: { confirmed?: boolean; calculated?: boolean; submitted?: boolean },
): Promise<FilingStatus | null> {
  const data = await dataOrNull(sdk.updateFilingStatus({ path: { year }, body: patch }));
  return data ? data.status : null;
}

/** 対象年の提出の記録（受付番号・受信通知）一覧。取得できない場合は null。 */
export async function fetchFilingSubmissions(year: number): Promise<FilingSubmission[] | null> {
  const data = await dataOrNull(sdk.getFilingSubmissions({ path: { year } }));
  return data ? data.submissions : null;
}

/** 提出の記録（受付番号・提出日）を保存する。失敗した場合は null。 */
export async function saveFilingSubmission(
  year: number,
  kind: FilingSubmissionKind,
  input: { acceptance_number: string; submitted_date: string | null },
): Promise<FilingSubmission | null> {
  const data = await dataOrNull(sdk.saveFilingSubmission({ path: { year, kind }, body: input }));
  return data ? data.submission : null;
}

/** 提出の記録を削除する（受信通知PDFの実体も消える）。 */
export async function deleteFilingSubmission(
  year: number,
  kind: FilingSubmissionKind,
): Promise<boolean> {
  return succeeded(sdk.deleteFilingSubmission({ path: { year, kind } }));
}

/**
 * 受信通知PDFを提出の記録へ添付する。署名付きURLでストレージへ直接
 * アップロードし、完了後に年度×税目へ登録する。
 */
export async function uploadFilingReceiptPdf(
  year: number,
  kind: FilingSubmissionKind,
  file: File,
): Promise<FilingSubmission> {
  if (file.type !== "application/pdf") {
    throw new Error("対応していないファイル形式です（PDFのみ添付できます）");
  }
  const fileId = await uploadViaPresignedUrl(file, "filing_receipt");
  const data = await dataOf(
    sdk.attachFilingReceipt({ path: { year, kind }, body: { file_id: fileId } }),
  );
  return data.submission;
}

/** 対象年の提出の記録の変更履歴（新しい順）。取得できない場合は null。 */
export async function fetchFilingSubmissionHistory(
  year: number,
): Promise<FilingSubmissionHistoryEntry[] | null> {
  const data = await dataOrNull(sdk.getFilingSubmissionHistory({ path: { year } }));
  return data ? data.history : null;
}

/** 対象年の確定スナップショット一覧（確定日時の昇順）。失敗した場合は null。 */
export async function fetchFilingSnapshots(year: number): Promise<FilingSnapshot[] | null> {
  const data = await dataOrNull(sdk.listFilingSnapshots({ path: { year } }));
  return data ? data.snapshots : null;
}

/** 確定スナップショットを1件追加する。失敗した場合は null。 */
export async function createFilingSnapshot(
  year: number,
  figures: FilingSnapshotFigures,
): Promise<FilingSnapshot | null> {
  return dataOrNull(sdk.createFilingSnapshot({ path: { year }, body: { figures } }));
}

/**
 * サーバーに保存した入力の取得結果。未保存（empty）と取得失敗（failed）を
 * 分ける。失敗を未保存と読むと、空の入力で保存値を丸ごと上書きしてしまう。
 */
export type SavedInputResult<T> =
  { status: "loaded"; value: T } | { status: "empty" } | { status: "failed" };

/** 保存した入力（state）を取得結果に読み替える。 */
export function savedInputOf<T>(data: { state?: T | null } | null): SavedInputResult<T> {
  if (!data) return { status: "failed" };
  return data.state === null || data.state === undefined
    ? { status: "empty" }
    : { status: "loaded", value: data.state };
}

/** 対象年の申告入力（控除・税額控除・雑所得・申告種別など）をDBから取得する。 */
export async function fetchFilingInputs(year: number): Promise<SavedInputResult<unknown>> {
  return savedInputOf(await dataOrNull(sdk.getFilingInputs({ path: { year } })));
}

/** 対象年の申告入力をDBへ保存する。失敗した場合は false。 */
export async function saveFilingInputs(year: number, state: DeductionState): Promise<boolean> {
  return succeeded(sdk.saveFilingInputs({ path: { year }, body: { state: { ...state } } }));
}

/**
 * 納税者プロフィール（年度別・DB保存）を取得する。サーバーは保存が無くても
 * 空のプロフィールを返すので、結果は取得できたか失敗したかの2通り。
 */
export async function fetchTaxpayerProfile(
  year: number,
): Promise<Exclude<SavedInputResult<TaxpayerProfileResult>, { status: "empty" }>> {
  const data = await dataOrNull(sdk.getTaxpayerProfile({ path: { year } }));
  return data ? { status: "loaded", value: data } : { status: "failed" };
}

/** 納税者プロフィールを対象年としてDBへ保存する。失敗した場合は false。 */
export async function saveTaxpayerProfile(
  year: number,
  taxpayer: XtxTaxpayerInput,
): Promise<boolean> {
  return succeeded(sdk.saveTaxpayerProfile({ path: { year }, body: taxpayer }));
}
