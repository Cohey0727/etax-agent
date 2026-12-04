/**
 * extractReceipt.ts — 領収書・レシート画像の読み取り（services/receipts）。
 *
 * 画像対応LLM（AGENT_* のゲートウェイ）に画像を渡し、日付・合計金額（税込）・
 * 支払先・摘要を JSON で抽出する。金額や日付はモデルの応答をそのまま
 * 信じず、形式チェックを通ったものだけを返す（読めなければ null）。
 * 科目の判定は services/classification が担う（ここでは読み取りだけ）。
 */
import { LLMClient } from "../../gateways/llmGateway";

export interface ReceiptImage {
  mimeType: string;
  dataBase64: string;
}

export interface ExtractedReceipt {
  /** YYYY-MM-DD。読めなければ null。 */
  date: string | null;
  /** 合計金額（税込・円・正の数）。読めなければ null。 */
  amount: number | null;
  /** 支払先（店名・発行者）。 */
  payee: string;
  /** 摘要（品目の要約）。科目判定の入力になる。 */
  description: string;
}

const EXTRACT_PROMPT = [
  "この領収書・レシートの画像から、次のJSONだけを返してください（説明文は不要）。",
  '{"date":"YYYY-MM-DD","amount":合計金額（税込・数値のみ）,"payee":"支払先の店名・会社名","description":"品目の要約（科目判定に使うので具体的に）"}',
  "読み取れない項目は null にしてください。金額はカンマや円記号を含めない数値にしてください。",
].join("\n");

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_AMOUNT = 2_147_483_647;
const MAX_PAYEE_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 300;
const FIRST_NUMBER_RE = /[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/;

function isRealCalendarDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number) as [number, number, number];
  if (year < 1900 || year > 2200) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/** 金額を安全に解釈する（先頭の数値トークンのみ採用し、0以下や int4 上限超えは null）。 */
function parseExtractedAmount(raw: unknown): number | null {
  let num: number | null = null;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    num = raw;
  } else if (typeof raw === "string") {
    const normalized = raw.normalize("NFKC");
    const match = FIRST_NUMBER_RE.exec(normalized);
    if (match) {
      const candidate = Number(match[0].replace(/,/g, ""));
      if (Number.isFinite(candidate)) num = candidate;
    }
  }
  if (num === null) return null;
  const truncated = Math.trunc(num);
  if (truncated <= 0 || truncated > MAX_AMOUNT) return null;
  return truncated;
}

/** モデル応答から最初の有効な JSON オブジェクトを取り出す（コードフェンス・前後の波括弧を吸収）。 */
function parseJsonObject(text: string): Record<string, unknown> | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidates = fenced?.[1] ? [fenced[1], text] : [text];
  for (const src of candidates) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    let start = -1;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === "{") {
        if (depth === 0) start = i;
        depth += 1;
      } else if (ch === "}" && depth > 0) {
        depth -= 1;
        if (depth === 0 && start >= 0) {
          try {
            const parsed = JSON.parse(src.slice(start, i + 1)) as unknown;
            if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
              return parsed as Record<string, unknown>;
            }
          } catch {
            // 次のオブジェクト候補を探す
          }
          start = -1;
        }
      }
    }
  }
  return null;
}

/** 画像から領収書の項目を抽出する。依存（LLMクライアント）は引数で受ける。 */
export async function extractReceipt(
  image: ReceiptImage,
  llm: LLMClient,
): Promise<ExtractedReceipt> {
  const result = await llm.chat([
    {
      role: "user",
      content: EXTRACT_PROMPT,
      images: [{ mimeType: image.mimeType, dataBase64: image.dataBase64 }],
    },
  ]);
  const parsed = parseJsonObject(result.content);
  if (!parsed) {
    throw new Error("領収書の読み取り結果を解釈できませんでした。画像を変えて再試行してください。");
  }
  const dateRaw = typeof parsed["date"] === "string" ? parsed["date"].trim() : "";
  const amount = parseExtractedAmount(parsed["amount"]);
  const payeeRaw = typeof parsed["payee"] === "string" ? parsed["payee"].trim() : "";
  const descriptionRaw =
    typeof parsed["description"] === "string" ? parsed["description"].trim() : "";
  return {
    date: isRealCalendarDate(dateRaw) ? dateRaw : null,
    amount,
    payee: payeeRaw.slice(0, MAX_PAYEE_LENGTH),
    description: descriptionRaw.slice(0, MAX_DESCRIPTION_LENGTH),
  };
}
