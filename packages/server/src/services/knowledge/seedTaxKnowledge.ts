/**
 * seedTaxKnowledge.ts — 同梱の税務知識データ（taxKnowledgeData）を DB へ流し込む
 * （services/knowledge）。サーバー起動時に ensureTables の後で呼ぶ。
 *
 * 件数が小さい（100件未満）ため、毎回 upsert で冪等に保つ
 * （検索インデックスは pg_trgm 側で自動維持される）。
 */
import { sql } from "drizzle-orm";
import { getDb } from "../../lib/db";
import {
  countKnowledgeDocs,
  pruneBundledKnowledgeDocs,
  upsertKnowledgeDoc,
} from "../../repositories/knowledgeRepository";
import { TAX_KNOWLEDGE_DOCS } from "./taxKnowledgeData";

/** 知識ベースシードを直列化する advisory lock キー。 */
const SEED_KNOWLEDGE_LOCK_KEY = 727_003;

/** 同梱データを knowledge_docs へ1トランザクションで upsert し、旧項目を削除する。件数を返す。 */
export async function seedTaxKnowledge(): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  return db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SELECT pg_advisory_xact_lock(${SEED_KNOWLEDGE_LOCK_KEY})`));
    const keepSlugs: string[] = [];
    for (const doc of TAX_KNOWLEDGE_DOCS) {
      const slug = `nta-${doc.number}`;
      keepSlugs.push(slug);
      await upsertKnowledgeDoc(tx, {
        slug,
        number: doc.number,
        title: doc.title,
        category: doc.category,
        sourceUrl: doc.sourceUrl,
        content: doc.content,
      });
    }
    await pruneBundledKnowledgeDocs(tx, keepSlugs);
    return countKnowledgeDocs(tx);
  });
}
