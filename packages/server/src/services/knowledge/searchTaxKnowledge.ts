/**
 * searchTaxKnowledge.ts — 税務知識ベースの検索（services/knowledge）。
 *
 * エージェント（アプリ内・MCP）が税制のルールや手続きで迷ったときに引く検索口。
 * pg_trgm インデックスを使った部分一致検索を主にし、3文字未満の語しか
 * 無い場合や trigram で引けない場合は ILIKE 検索にフォールバックする。
 * 出典番号（例: 2072）がクエリに含まれていれば、そのドキュメントを先頭に置く。
 */
import { getDb } from "../../lib/db";
import {
  findKnowledgeDocByNumber,
  searchKnowledgeLike,
  searchKnowledgeTrgm,
} from "../../repositories/knowledgeRepository";
import { KnowledgeDocRow } from "../../repositories/schema";

export interface TaxKnowledgeHit {
  /** 出典番号（タックスアンサー番号）。 */
  number: string;
  title: string;
  category: string;
  sourceUrl: string;
  /** 検索語の周辺を切り出した本文抜粋。 */
  excerpt: string;
}

export interface TaxKnowledgeSearchResult {
  ok: true;
  query: string;
  hits: TaxKnowledgeHit[];
}

const MAX_QUERY_LENGTH = 200;
const MAX_SEARCH_TERMS = 6;

/**
 * クエリを検索語に分解する（空白区切り、句読点や記号は落とす）。
 * 出典の表記「No.2072」「No2072」は番号だけの語にする（本文の表記は
 * 「コード2072」なので、接頭辞つきのままでは番号でも本文でも当たらない）。
 */
export function splitTerms(query: string): string[] {
  // 全角英数（例: ２０７２）や半角カタカナで入力されても本文に当たるよう正規化する。
  const raw = query
    .slice(0, MAX_QUERY_LENGTH)
    .normalize("NFKC")
    .split(/[\s　]+/)
    .map((term) =>
      term
        .replace(/["'「」『』（）()、。・:：/／]/g, "")
        .replace(/^no\.?(?=\d*$)/i, "")
        .trim(),
    )
    .filter((term) => term.length >= 2);
  return [...new Set(raw)].slice(0, MAX_SEARCH_TERMS);
}

/** 抜粋の文字数。 */
const EXCERPT_CHARS = 320;
/** 抜粋で検索語より前に含める文字数。 */
const EXCERPT_LEAD_CHARS = 60;

/** 本文から検索語の周辺を抜粋する（大文字小文字・NFKC 揺れを吸収し、無ければ先頭から）。 */
export function makeExcerpt(content: string, terms: string[]): string {
  const normalizedContent = content.normalize("NFKC").toLowerCase();
  let index = -1;
  for (const term of terms) {
    const found = normalizedContent.indexOf(term.normalize("NFKC").toLowerCase());
    if (found >= 0 && (index < 0 || found < index)) index = found;
  }
  if (index < 0) return content.slice(0, EXCERPT_CHARS);
  const start = Math.max(0, index - EXCERPT_LEAD_CHARS);
  const head = start > 0 ? "…" : "";
  const tail = start + EXCERPT_CHARS < content.length ? "…" : "";
  return head + content.slice(start, start + EXCERPT_CHARS) + tail;
}

/** 複数語検索で全語ヒット（AND 相当）とタイトル一致を優先して並べ替える。 */
export function rankKnowledgeCandidates(
  candidates: readonly KnowledgeDocRow[],
  terms: readonly string[],
): KnowledgeDocRow[] {
  const normalizedTerms = terms.map((t) => t.normalize("NFKC").toLowerCase());
  const scored = candidates.map((row, order) => {
    const titleNorm = row.title.normalize("NFKC").toLowerCase();
    const contentNorm = row.content.normalize("NFKC").toLowerCase();
    let matchedTerms = 0;
    let titleMatches = 0;
    for (const term of normalizedTerms) {
      const inTitle = titleNorm.includes(term);
      const inContent = contentNorm.includes(term);
      if (inTitle) titleMatches += 1;
      if (inTitle || inContent) matchedTerms += 1;
    }
    return { row, order, matchedTerms, titleMatches };
  });
  scored.sort(
    (a, b) =>
      b.matchedTerms - a.matchedTerms ||
      b.titleMatches - a.titleMatches ||
      a.order - b.order,
  );
  return scored.map((s) => s.row);
}

function toHit(row: KnowledgeDocRow, terms: string[]): TaxKnowledgeHit {
  return {
    number: row.number,
    title: row.title,
    category: row.category,
    sourceUrl: row.sourceUrl,
    excerpt: makeExcerpt(row.content, terms),
  };
}

/**
 * 税務知識ベースを検索する。DB が開けない・該当なしの場合は hits が空で返る
 * （呼び出し側のエージェントは「知識ベースに無い」と判断して、その旨を伝える）。
 */
export async function searchTaxKnowledge(
  query: string,
  limit = 5,
): Promise<TaxKnowledgeSearchResult> {
  const db = getDb();
  if (!db) return { ok: true, query, hits: [] };
  const terms = splitTerms(query);
  if (terms.length === 0) return { ok: true, query, hits: [] };

  const hits: TaxKnowledgeHit[] = [];
  const seen = new Set<number>();

  // 出典番号の完全一致（例: "2072" や "No.2072"）は最優先で1件置く。
  const numberTerm = terms.find((term) => /^\d{4}$/.test(term));
  if (numberTerm) {
    const byNumber = await findKnowledgeDocByNumber(db, numberTerm);
    if (byNumber) {
      hits.push(toHit(byNumber, terms));
      seen.add(byNumber.id);
    }
  }

  // 全検索語から候補を集め、複数語にヒットするドキュメントを上位へ並べる
  // （1語目が件数上限を埋め尽くして2語目以降が検索されない問題を防ぐ）。
  const perTermLimit = Math.max(limit * 3, 15);
  const candidateRows: KnowledgeDocRow[] = [];
  const candidateIds = new Set<number>(seen);
  const addCandidate = (row: KnowledgeDocRow) => {
    if (candidateIds.has(row.id)) return;
    candidateIds.add(row.id);
    candidateRows.push(row);
  };

  const perTermResults = await Promise.all(
    terms.map(async (term) => {
      if (term.length >= 3) {
        try {
          return await searchKnowledgeTrgm(db, term, perTermLimit);
        } catch {
          // trigram 検索が使えない環境では ILIKE へフォールバックする。
        }
      }
      return searchKnowledgeLike(db, term, perTermLimit);
    }),
  );
  for (const rows of perTermResults) {
    for (const row of rows) {
      addCandidate(row);
    }
  }

  for (const row of rankKnowledgeCandidates(candidateRows, terms)) {
    if (hits.length >= limit) break;
    hits.push(toHit(row, terms));
  }

  return { ok: true, query, hits: hits.slice(0, limit) };
}
