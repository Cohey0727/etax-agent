/**
 * initialApiKey.ts — 初回 API キー（サインアップ時の自動発行）の発行・提示（services/auth）。
 *
 * eTaxAgent は MCP での操作を前提とするため、サインアップが完了した時点で
 * 接続用の API キーが発行済みでなければならない。平文キーは DB に保存
 * しない（ハッシュのみ）原則のため、提示できるのは発行した瞬間だけになる。
 * そのため提示済み日時（users.initial_api_key_presented_at）を正とし:
 * - サインアップ完了の応答に平文を載せられる経路では、その場で発行して載せる
 *   （issueInitialApiKey）。
 * - OAuth の戻りなど応答に載せられない経路では、初回到達時に未提示であれば
 *   その場で発行して一度だけ提示する（claimInitialApiKey）。
 * どちらも提示は一度きりで、以後は設定画面での手動発行・失効が正規経路。
 */
import { Db } from "../../lib/db";
import { ApiKeyRow } from "../../repositories/schema";
import {
  apiKeyStatus,
  createApiKey,
  getUserById,
  listApiKeyRows,
  markInitialApiKeyPresented,
} from "../../repositories/userRepository";

/** 自動発行する初回キーの名前（設定画面の一覧で自動発行分と分かるようにする）。 */
export const INITIAL_API_KEY_NAME = "初期APIキー";

export interface IssuedInitialApiKey {
  row: ApiKeyRow;
  /** 平文キー。提示の瞬間にしか存在しない。 */
  key: string;
}

/**
 * 初回キーを発行し、提示済みにする。既に提示済みなら何もせず null を返す
 * （提示済みの打刻を先に行うため、同時実行でも発行は一度だけになる）。
 */
export async function issueInitialApiKey(
  db: Db,
  userId: number,
): Promise<IssuedInitialApiKey | null> {
  const claimed = await markInitialApiKeyPresented(db, userId);
  if (!claimed) return null;
  const { row, key } = await createApiKey(db, userId, INITIAL_API_KEY_NAME, null);
  return { row, key };
}

/**
 * 初回到達時の提示。未提示で、有効なキーがまだ無い場合だけ発行して返す。
 * 有効なキーが既にある（設定画面で先に発行した等）場合は二重に発行せず、
 * 提示済みにだけして null を返す。提示済みなら常に null。
 */
export async function claimInitialApiKey(
  db: Db,
  userId: number,
): Promise<IssuedInitialApiKey | null> {
  const user = await getUserById(db, userId);
  if (!user || user.initialApiKeyPresentedAt) return null;
  const rows = await listApiKeyRows(db, userId);
  if (rows.some((row) => apiKeyStatus(row) === "active")) {
    await markInitialApiKeyPresented(db, userId);
    return null;
  }
  return issueInitialApiKey(db, userId);
}
