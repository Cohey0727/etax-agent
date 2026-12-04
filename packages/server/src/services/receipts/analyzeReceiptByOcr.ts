/**
 * analyzeReceiptByOcr.ts — 軽量 OCR による領収書の候補抽出（services/receipts）。
 *
 * サーバー側の AI 自動判定が使えない使い方（無料プラン等）向けの経路。
 * OCR でテキストを読み、決定的な抽出（receiptOcrCandidates）で日付・
 * 金額・支払先・摘要の候補を作り、科目はルール判定（学習履歴の生成
 * ルールとキーワードルールのみ、判定モデルは使わない）で候補を出す。
 * 値はすべて候補であり、帳簿への追加は利用者の確認・確定操作で行う。
 * fileId 経路では候補を証憑台帳へ記録する（失敗しても候補は返す）。
 *
 * OCR 自体が失敗した場合と、読み取りの信頼度が基準未満の場合は、
 * エラーにせず「抽出なし」（全項目が空の候補）を返す。利用者は画面で
 * 画像を見ながら手入力で確定する流れにそのまま進める。この場合、
 * 証憑台帳への記録は行わない（過去の読み取り結果を空で上書きしない）。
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
import { ReceiptImageInput, resolveReceiptImage } from "./resolveReceiptImage";

/**
 * OCR の信頼度（0〜100）の下限。これ未満の読み取りは文字化けが多いため、
 * 候補として提示せず「抽出なし」にする。
 */
const OCR_MIN_CONFIDENCE = 50;

/** OCR 経路の科目判定の依存（判定モデルを使わない決定的な範囲だけ）。 */
async function loadOcrClassifyDeps(): Promise<ClassifyAccountDeps> {
  return {
    history: await loadClassificationHistory(),
    systemOne: null,
    jevPromptOverride: getJevPromptOverride(),
    regexRulesOverride: getRegexRulesOverride(),
  };
}

/** 「抽出なし」の候補（OCR で読めなかった場合に手動確認へ委ねる形）。 */
async function emptyExtraction(): Promise<AnalyzeReceiptResponse> {
  const classification = await classifyAccount("", await loadOcrClassifyDeps());
  return {
    date: null,
    amount: null,
    payee: "",
    description: "",
    classification,
    extractionSource: "ocr",
  };
}

/** 領収書画像を OCR で読み、候補値（読み取り候補＋科目候補）を返す。 */
export async function analyzeReceiptByOcr(
  db: Db | null,
  input: ReceiptImageInput,
): Promise<AnalyzeReceiptResponse> {
  const image = await resolveReceiptImage(input, db);
  let ocr;
  try {
    ocr = await recognizeImageText(image);
  } catch (e) {
    console.warn(`[receipts] OCR に失敗したため抽出なしで返します: ${errorMessage(e)}`);
    return emptyExtraction();
  }
  if (ocr.confidence < OCR_MIN_CONFIDENCE) {
    console.warn(
      `[receipts] OCR の信頼度が低いため抽出なしで返します: confidence=${ocr.confidence}`,
    );
    return emptyExtraction();
  }
  const extracted = receiptCandidatesFromText(ocr.text);
  const state = [extracted.payee, extracted.description].filter(Boolean).join(" ");
  const classification = await classifyAccount(
    state || extracted.description,
    await loadOcrClassifyDeps(),
  );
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
