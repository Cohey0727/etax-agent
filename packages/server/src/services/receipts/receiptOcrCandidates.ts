/**
 * receiptOcrCandidates.ts — OCR テキストから領収書の候補値を決定的に
 * 抽出する（services/receipts）。
 *
 * 軽量 OCR（gateways/ocrGateway）が読み取ったテキストだけを材料に、
 * 正規表現で日付・合計金額・支払先・摘要の候補を作る。AI の判定は
 * 一切しないため、値はあくまで候補であり、帳簿への登録には利用者の
 * 確認が要る（画面のドラフトで確認・修正してから登録する）。
 */
import { ExtractedReceipt } from "./extractReceipt";

/** 行内の空白（半角・全角）を取り除く。OCR は文字間に空白を挟むことがある。 */
const compact = (line: string): string => line.replace(/[\s　]+/g, "");

/** 実在する日付か（月日の範囲と、その月の末日までを照合する）。 */
function isRealDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

const pad2 = (n: number): string => String(n).padStart(2, "0");

/** テキストから最初の日付を取り出す（4桁年を優先し、電話・郵便番号行は除外する）。 */
function extractDate(lines: string[]): string | null {
  const dateLines = lines.filter(
    (line) =>
      !line.includes("電話") &&
      !line.includes("TEL") &&
      !line.includes("FAX") &&
      !line.includes("〒"),
  );
  const fullYearPatterns = [
    /(?<!\d)(\d{4})年(\d{1,2})月(\d{1,2})日/g,
    /(?<!\d)(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})/g,
  ];
  const shortYearPattern = /(?<!\d)(\d{2})[/\-.](\d{1,2})[/\-.](\d{1,2})/g;
  for (const pattern of [...fullYearPatterns, shortYearPattern]) {
    for (const line of dateLines) {
      for (const m of line.matchAll(pattern)) {
        // 空白除去で日付と時刻が連結した場合（例: 2026/11/28 08:15 →
        // 2026/11/2808:15）は、日の直後の数字が時刻のときだけ受理する。
        const rest = line.slice((m.index ?? 0) + m[0].length);
        if (/^\d/.test(rest) && !/^\d{1,2}:\d{2}/.test(rest)) continue;
        const yearRaw = Number(m[1]);
        const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw;
        const month = Number(m[2]);
        const day = Number(m[3]);
        if (isRealDate(year, month, day)) return `${year}-${pad2(month)}-${pad2(day)}`;
      }
    }
  }
  return null;
}

/** 金額表記（1,200円 / ¥1,200 / ￥1,200）を数値にする。3桁区切りはカンマ・ドット両対応。 */
function parseAmountToken(token: string): number {
  return Number(token.replace(/[,.]/g, ""));
}

// OCR は ¥ を \ と読み違えることがあるため、\ も通貨記号として扱う。
const AMOUNT_RE = /(?:[¥￥\\](\d{1,3}(?:[,.]\d{3})+|\d+)|(\d{1,3}(?:[,.]\d{3})+|\d+)円)/g;

/** その行に出てくる金額のうち最後のもの（合計は行末に印字されることが多い）。 */
function lastAmountInLine(line: string): number | null {
  let found: number | null = null;
  for (const m of line.matchAll(AMOUNT_RE)) {
    const token = (m[1] ?? m[2]) as string;
    const n = parseAmountToken(token);
    if (Number.isFinite(n)) found = n;
  }
  return found;
}

/** 合計らしい行の目印。 */
const TOTAL_KEYWORDS = ["合計", "お支払い", "お支払", "請求額", "お会計", "ご利用金額", "領収金額"];
/** 消費税や内訳の小計行（総合計より先に誤検出しないための除外語）。 */
const TAX_SUBTOTAL_KEYWORDS = ["消費税合計", "内税合計", "外税合計", "税額合計", "税合計"];

function isGrandTotalLine(line: string): boolean {
  if (TAX_SUBTOTAL_KEYWORDS.some((kw) => line.includes(kw))) return false;
  return TOTAL_KEYWORDS.some((kw) => line.includes(kw));
}

/**
 * 合計金額の候補。合計らしい行の金額を優先し、無ければ最大の金額。
 * どの行にも金額が無ければ null。
 */
function extractAmount(lines: string[]): number | null {
  for (const line of lines) {
    if (isGrandTotalLine(line)) {
      const amount = lastAmountInLine(line);
      if (amount !== null) return amount;
    }
  }
  let max: number | null = null;
  for (const line of lines) {
    for (const m of line.matchAll(AMOUNT_RE)) {
      const token = (m[1] ?? m[2]) as string;
      const n = parseAmountToken(token);
      if (Number.isFinite(n) && (max === null || n > max)) max = n;
    }
  }
  return max;
}

/** 支払先の候補にしない行（日付・連絡先・汎用の見出し・金額を含む明細行）。 */
function isNotPayeeLine(line: string): boolean {
  if (line === "") return true;
  // 領収書の宛名（〜様）・但し書き・受領の定型文は発行者ではない。
  if (line.endsWith("様")) return true;
  if (line.startsWith("但し")) return true;
  if (line.includes("領収いたしました") || line.includes("領収しました")) return true;
  if (/^(領収書|領収証|レシート|明細書?)$/.test(line)) return true;
  if (extractDate([line]) !== null) return true;
  if (line.includes("電話") || line.includes("TEL") || line.includes("〒")) return true;
  if (lastAmountInLine(line) !== null) return true;
  return false;
}

/** OCR テキストから領収書の候補値を作る。 */
export function receiptCandidatesFromText(rawText: string): ExtractedReceipt {
  const lines = rawText
    .split(/\r?\n/)
    .map(compact)
    .filter((line) => line !== "");
  const date = extractDate(lines);
  const amount = extractAmount(lines);
  const payee = lines.find((line) => !isNotPayeeLine(line)) ?? "";
  // 摘要の候補は、金額を含む明細行（合計行を除く）を並べたもの
  const itemLines = lines.filter(
    (line) => lastAmountInLine(line) !== null && !TOTAL_KEYWORDS.some((kw) => line.includes(kw)),
  );
  return {
    date,
    amount,
    payee: payee.slice(0, 40),
    description: itemLines.join(" ").slice(0, 200),
  };
}
