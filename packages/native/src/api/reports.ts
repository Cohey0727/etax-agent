/**
 * reports.ts — 試算表・資金繰り・freee試算表（実績）のAPI。
 */
import * as sdk from "@etax/api-client";
import { dataOf, dataOrNull } from "./client";
import {
  CashFlowReport,
  FetchCashFlowRequest,
  FetchTrialBalanceRequest,
  FreeeTrialBalance,
  TrialBalanceResponse,
} from "./types";

/** 試算表レポート（当年＋前年）を計算系APIから取得する。 */
export async function fetchTrialBalance(
  request: FetchTrialBalanceRequest,
): Promise<TrialBalanceResponse> {
  return dataOf(sdk.calculateTrialBalance({ body: request }));
}

/** 資金繰りレポート（実績＋未消込請求書の入金予定）を取得する。 */
export async function fetchCashFlowReport(
  request: FetchCashFlowRequest = {},
): Promise<CashFlowReport> {
  return dataOf(sdk.getCashFlowReport({ query: request }));
}

/** freee試算表（取り込み済みの実績データ）。未取り込みなら null。 */
export async function fetchFreeeTrialBalance(): Promise<FreeeTrialBalance | null> {
  return dataOrNull(sdk.getFreeeTrialBalance());
}
