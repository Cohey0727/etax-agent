/**
 * knowledgeRepository.ts — 税務知識ベース（knowledge_docs）への
 * データアクセス（repositories）。
 *
 * 部分一致検索は pg_trgm の GIN インデックス（title / content）で
 * 高速化した ILIKE で行う。trigram インデックスは3文字未満の語を
 * 引けないため、短い語も同じ ILIKE 検索（逐次スキャン）で補う。
 */
import { and, eq, getTableColumns, ilike, like, notInArray, or, sql } from "drizzle-orm";
import { Db, DbOrTx, DbTx } from "../lib/db";
import { KnowledgeDocRow, knowledgeDocsTable } from "./schema";

export interface KnowledgeDocInput {
  slug: string;
  number: string;
  title: string;
  category: string;
  sourceUrl: string;
  content: string;
}

/** 知識ベースシードを直列化する advisory lock キー。 */
const SEED_KNOWLEDGE_LOCK_KEY = 727_003;

/** 同梱データのシードを、トランザクション終了まで他プロセスと直列にする。 */
export async function lockKnowledgeSeed(tx: DbTx): Promise<void> {
  await tx.execute(sql.raw(`SELECT pg_advisory_xact_lock(${SEED_KNOWLEDGE_LOCK_KEY})`));
}

/** 知識ドキュメントを slug で upsert する（同梱データの起動時シード用）。 */
export async function upsertKnowledgeDoc(db: DbOrTx, doc: KnowledgeDocInput): Promise<void> {
  await db
    .insert(knowledgeDocsTable)
    .values(doc)
    .onConflictDoUpdate({
      target: knowledgeDocsTable.slug,
      set: {
        number: doc.number,
        title: doc.title,
        category: doc.category,
        sourceUrl: doc.sourceUrl,
        content: doc.content,
        updatedAt: new Date(),
      },
    });
}

/** 同梱一覧から外れた nta-* ドキュメントを削除する（起動時再シード用）。 */
export async function pruneBundledKnowledgeDocs(
  db: DbOrTx,
  keepSlugs: readonly string[],
): Promise<void> {
  if (keepSlugs.length === 0) return;
  await db
    .delete(knowledgeDocsTable)
    .where(
      and(
        like(knowledgeDocsTable.slug, "nta-%"),
        notInArray(knowledgeDocsTable.slug, [...keepSlugs]),
      ),
    );
}

/** 知識ドキュメントの件数を返す。 */
export async function countKnowledgeDocs(db: DbOrTx): Promise<number> {
  const rows = await db.select({ id: knowledgeDocsTable.id }).from(knowledgeDocsTable);
  return rows.length;
}

/** 出典番号が完全一致するドキュメントを返す（例: "2072"）。 */
export async function findKnowledgeDocByNumber(
  db: Db,
  number: string,
): Promise<KnowledgeDocRow | null> {
  const rows = await db
    .select()
    .from(knowledgeDocsTable)
    .where(eq(knowledgeDocsTable.number, number))
    .limit(1);
  return rows[0] ?? null;
}

export interface KnowledgeSearchHit extends KnowledgeDocRow {
  /** 並び順のキー（0 = タイトル一致、1 = 本文のみ一致。小さいほど関連が強い）。 */
  rank: number;
}

/**
 * ILIKE のパターン用に検索語をエスケープする。検索語に含まれる
 * % / _ / \ がワイルドカードとして効いてしまうのを防ぐ
 * （PostgreSQL の ILIKE の既定エスケープはバックスラッシュ）。
 */
function escapeLikeTerm(term: string): string {
  return term.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/** タイトルか本文に部分一致する条件と、タイトル一致を先にする並び順キー。 */
function partialMatch(term: string) {
  const pattern = `%${escapeLikeTerm(term)}%`;
  const titleMatch = ilike(knowledgeDocsTable.title, pattern);
  return {
    where: or(titleMatch, ilike(knowledgeDocsTable.content, pattern)),
    rank: sql<number>`(CASE WHEN ${titleMatch} THEN 0 ELSE 1 END)`.mapWith(Number),
  };
}

/**
 * trigram インデックスを使った部分一致検索（3文字以上の語向け）。
 * タイトル一致を優先し、本文中の出現位置が早いものを上位にする。
 */
export async function searchKnowledgeTrgm(
  db: Db,
  term: string,
  limit: number,
): Promise<KnowledgeSearchHit[]> {
  const { where, rank } = partialMatch(term);
  return db
    .select({ ...getTableColumns(knowledgeDocsTable), rank })
    .from(knowledgeDocsTable)
    .where(where)
    .orderBy(
      rank,
      sql`COALESCE(NULLIF(strpos(${knowledgeDocsTable.content}, ${term}), 0), 2147483647)`,
      knowledgeDocsTable.id,
    )
    .limit(limit);
}

/** ILIKE による部分一致検索（trigram で引けない2文字の語などの補完）。タイトル一致を先に並べる。 */
export async function searchKnowledgeLike(
  db: Db,
  term: string,
  limit: number,
): Promise<KnowledgeDocRow[]> {
  const { where, rank } = partialMatch(term);
  return db
    .select()
    .from(knowledgeDocsTable)
    .where(where)
    .orderBy(rank, knowledgeDocsTable.id)
    .limit(limit);
}
