/**
 * exports.ts — 申告書類（XTX・印刷用 PDF）の生成と、開業の専用入力の API 呼び出し。
 */
import * as sdk from "@etax/api-client";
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
} from "@types";
import { dataOf, dataOrNull, succeeded } from "./apiResult";
import { SavedInputResult, savedInputOf } from "./filing";

/** e-Tax 申告等データ（XTX）を生成する。失敗時はサーバーのエラー文言で例外。 */
export async function exportXtxFile(request: ExportXtxRequest): Promise<ExportXtxResponse> {
  return dataOf(sdk.exportXtx({ body: request }));
}

/** 申告書の紙イメージ PDF を生成する。リクエスト形式は XTX 出力と共通。 */
export async function exportReturnPdfFile(
  request: ExportXtxRequest,
): Promise<ExportReturnPdfResponse> {
  return dataOf(sdk.exportReturnPdf({ body: request }));
}

/** 納税地の異動申出書（印刷用 PDF）を生成する。プロフィールから生成する。 */
export async function exportDomicilePdfFile(
  request: ExportDomicilePdfRequest,
): Promise<ExportDomicilePdfResponse> {
  return dataOf(sdk.exportDomicilePdf({ body: request }));
}

/** 消費税申告書（本則）のXTXを生成する。失敗時はサーバーのエラー文言で例外。 */
export async function exportConsumptionXtxFile(
  request: ExportConsumptionXtxRequest,
): Promise<ExportConsumptionXtxResponse> {
  return dataOf(sdk.exportConsumptionXtx({ body: request }));
}

/** 開業の専用入力（開業届・青色申告承認申請書）を取得する。 */
export async function fetchBusinessStartInputs(): Promise<
  SavedInputResult<Partial<BusinessStartInputs>>
> {
  return savedInputOf(await dataOrNull(sdk.getBusinessStartInputs()));
}

/** 開業の専用入力をDBへ保存する。失敗した場合は false。 */
export async function saveBusinessStartInputsToServer(
  state: BusinessStartInputs,
): Promise<boolean> {
  return succeeded(sdk.saveBusinessStartInputs({ body: { state } }));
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
