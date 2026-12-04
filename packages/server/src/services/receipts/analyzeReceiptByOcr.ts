/**
 * analyzeReceiptByOcr.ts — 軽量 OCR による領収書の候補抽出（services/receipts）。
 *
 * サーバー側の AI 自動判定が使えない使い方（無料プラン等）向けの経路。
 * OCR でテキストを読み、決定的な抽出（receiptOcrCandidates）で日付・
 * 金額・支払先・摘要の候補を作り、科目はルール判定（学習履歴の生成
 * ルールとキーワードルールのみ、判定モデルは使わない）で候補を出す。
 * 値はすべて候補であり、帳簿への追加は利用者の確認・確定操作で行う。
 * fileId 経路では候補を証憑台帳へ記録する（失敗しても候補は返す）。
 */
import { recognizeImageText } from "../../gateways/ocrGateway";
import { getJevPromptOverride, getRegexRulesOverride } from "../../lib/config";
import { Db } from "../../lib/db";
import { errorMessage } from "../../lib/errors";
import { loadClassificationHistory } from "../../repositories/classificationHistoryRepository";
import { upsertReceiptExtraction } from "../../repositories/receiptRepository";
import { AnalyzeReceiptResponse } from "../../schemas/receipt";
import { classifyAccount, ClassifyAccountDeps } from "../classification/classifyAccount";
import { receiptCandidatesFromText } from "./receiptOcrCandidates";
import { ReceiptAnalysisError, ReceiptImageInput, resolveReceiptImage } from "./resolveReceiptImage";

/** OCR 経路の科目判定の依存（判定モデルを使わない決定的な範囲だけ）。 */
async function loadOcrClassifyDeps(): Promise<ClassifyAccountDeps> {
  return {
    history: await loadClassificationHistory(),
    systemOne: null,
    jevPromptOverride: getJevPromptOverride(),
    regexRulesOverride: getRegexRulesOverride(),
  };
}

/** 領収書画像を OCR で読み、候補値（読み取り候補＋科目候補）を返す。 */
export async function analyzeReceiptByOcr(
  db: Db | null,
  input: ReceiptImageInput,
): Promise<AnalyzeReceiptResponse> {
  const image = await resolveReceiptImage(input, db);
  let text: string;
  try {
    text = await recognizeImageText(image);
  } catch (e) {
    throw new ReceiptAnalysisError(503, `画像の読み取り（OCR）に失敗しました: ${errorMessage(e)}`);
  }
  const extracted = receiptCandidatesFromText(text);
  const state = [extracted.payee, extracted.description].filter(Boolean).join(" ");
  const classification = await classifyAccount(state || extracted.description, await loadOcrClassifyDeps());
  const result: AnalyzeReceiptResponse = { ...extracted, classification, extractionSource: "ocr" };
  if (input.fileId && db) {
    try {
      await upsertReceiptExtraction(db, input.fileId, image.mimeType, result);
    } catch {
      // 証憑台帳への記録は付随処理のため、失敗しても候補は返す
    }
  }
  return result;
}
