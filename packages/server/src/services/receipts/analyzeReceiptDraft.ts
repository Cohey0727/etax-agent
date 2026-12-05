/**
 * analyzeReceiptDraft.ts — 領収書画像の解析の振り分け（services/receipts）。
 *
 * REST（usecases）と MCP（services/mcp）の両方から使う。解析の経路は
 * 利用可否（lib/accessProfile）で決まる:
 *   - サーバー側の AI 自動判定が使える使い方: 画像対応LLMで日付・金額・
 *     支払先・摘要を読み取り、勘定科目まで判定した「帳簿ドラフト」を
 *     返す（extractionSource: "ai"）。
 *   - 使えない使い方（無料プラン等）: 軽量 OCR の候補抽出
 *     （analyzeReceiptByOcr、extractionSource: "ocr"）に振り分ける。
 * どちらの経路でも、帳簿への追加は呼び出し側の確定操作で行う
 * （ここでは追加しない）。fileId 経路では解析結果を証憑台帳へ記録する
 * （失敗しても解析結果は返す）。
 */
import { createLlmClient } from "../../gateways/llmGateway";
import { imageAnalysisDenialReason, resolveCapabilities } from "../../lib/accessProfile";
import { Db } from "../../lib/db";
import { errorMessage } from "../../lib/errors";
import { currentUserIsAnonymous } from "../../lib/tenantContext";
import { upsertReceiptExtraction } from "../../repositories/receiptRepository";
import { AnalyzeReceiptResponse } from "../../schemas/receipt";
import { resolveAgentConfig } from "../agent/resolveAgentConfig";
import { classifyAccount } from "../classification/classifyAccount";
import { loadClassifyDeps } from "../classification/loadClassifyDeps";
import { analyzeReceiptByOcr } from "./analyzeReceiptByOcr";
import { extractReceipt } from "./extractReceipt";
import {
  ReceiptAnalysisError,
  ReceiptImageInput,
  resolveReceiptImage,
} from "./resolveReceiptImage";

export { ReceiptAnalysisError } from "./resolveReceiptImage";
export type { ReceiptImageInput } from "./resolveReceiptImage";

/** 領収書画像を解析して帳簿ドラフト（読み取り結果＋科目判定）を返す。 */
export async function analyzeReceiptDraft(
  db: Db | null,
  input: ReceiptImageInput,
): Promise<AnalyzeReceiptResponse> {
  const capabilities = await resolveCapabilities(db);
  if (!capabilities.imageAutoAnalysis) {
    // 匿名利用では候補抽出も含め解析自体を行わない（アップロードのみ）。
    // 通常は外側のゲート（REST のミドルウェア・MCP の検査）で止まる。
    if (currentUserIsAnonymous()) {
      throw new Error(imageAnalysisDenialReason() ?? "画像の自動判定は利用できません");
    }
    return analyzeReceiptByOcr(db, input);
  }
  // 接続設定はチャットと同じ合成（保存済み BYOK 設定 → 環境変数）。
  let agentConfig;
  try {
    agentConfig = await resolveAgentConfig(null);
  } catch (e) {
    throw new ReceiptAnalysisError(503, errorMessage(e));
  }
  if (!agentConfig.apiKey) {
    throw new ReceiptAnalysisError(
      503,
      "AGENT_API_KEY が設定されていないため、画像の読み取りができません",
    );
  }
  const image = await resolveReceiptImage(input, db);
  const llm = createLlmClient(agentConfig);
  let extracted;
  try {
    extracted = await extractReceipt(image, llm);
  } catch (e) {
    throw new ReceiptAnalysisError(503, e instanceof Error ? e.message : String(e));
  }
  const state = [extracted.payee, extracted.description].filter(Boolean).join(" ");
  const classification = await classifyAccount(
    state || extracted.description,
    await loadClassifyDeps(),
  );
  const result: AnalyzeReceiptResponse = { ...extracted, classification, extractionSource: "ai" };
  // 証憑と取引の紐付けの土台として、fileId 経路の解析結果を証憑台帳へ
  // 記録する（DB未設定・記録失敗でも解析自体は成功として返す）。
  if (input.fileId && db) {
    try {
      await upsertReceiptExtraction(db, input.fileId, image.mimeType, result);
    } catch {
      // 証憑台帳への記録は付随処理のため、失敗しても解析結果は返す
    }
  }
  return result;
}
