/**
 * initialApiKey.ts — 初回 API キー（サインアップ時の自動発行）の発行・提示（services/auth）。
 *
 * eTaxAgent は MCP での操作を前提とするため、サインアップが完了した時点で
 * 接続用の API キーが発行済みでなければならない。提示の記録は「開いた」
 * ではなく「閉じた」で取る:
 * - 発行した平文は、提示を終えるまで暗号化して保持する
 *   （users.initial_api_key_ciphertext）。セットアップ画面を開く・再表示
 *   するだけでは何も記録しないため、閉じる前に画面を離れても次回また
 *   同じキーを提示できる。
 * - 利用者がセットアップ画面を閉じた時点で、提示済み日時
 *   （users.initial_api_key_presented_at）を記録し、平文の保持を消す
 *   （dismissInitialApiKey）。以後は再提示せず、設定画面での手動発行・
 *   失効が正規経路になる。
 * サインアップ完了の応答に平文を載せられる経路ではその場で発行して載せ
 * （issueInitialApiKey）、OAuth の戻りなど載せられない経路では初回到達時
 * に保持中の平文を返す（claimInitialApiKey）。
 */
import { Db } from "../../lib/db";
import { decryptField, encryptField } from "../../lib/encryption";
import { ApiKeyRow } from "../../repositories/schema";
import {
  apiKeyStatus,
  clearInitialApiKeyCiphertext,
  createApiKey,
  getUserById,
  listApiKeyRows,
  markInitialApiKeyPresented,
  revokeApiKeyRow,
  storeInitialApiKeyCiphertext,
} from "../../repositories/userRepository";

/** 自動発行する初回キーの名前（設定画面の一覧で自動発行分と分かるようにする）。 */
export const INITIAL_API_KEY_NAME = "初期APIキー";

export interface IssuedInitialApiKey {
  row: ApiKeyRow;
  /** 平文キー。 */
  key: string;
}

/** 保持中の平文に対応する、有効な初回キー行を引く。 */
async function findInitialKeyRow(db: Db, userId: number): Promise<ApiKeyRow | undefined> {
  const rows = await listApiKeyRows(db, userId);
  return rows.find(
    (row) => row.name === INITIAL_API_KEY_NAME && apiKeyStatus(row) === "active",
  );
}

/**
 * 初回キーを発行し、平文を暗号化して保持する。提示済みにはしない。
 * 既に保持中の平文があればそれを返し、提示済みなら null を返す。
 * 同時実行で発行が競合した場合は、敗者は自分のキーを失効させて
 * 勝者の保持分を返す。
 */
export async function issueInitialApiKey(
  db: Db,
  userId: number,
): Promise<IssuedInitialApiKey | null> {
  const user = await getUserById(db, userId);
  if (!user || user.initialApiKeyPresentedAt) return null;
  if (user.initialApiKeyCiphertext) return presentInitialApiKey(db, userId);

  const { row, key } = await createApiKey(db, userId, INITIAL_API_KEY_NAME, null);
  const stored = await storeInitialApiKeyCiphertext(db, userId, encryptField(key));
  if (stored) return { row, key };

  // 競合の敗者: 自分のキーを失効させ、勝者の保持分（または提示済み）に従う。
  await revokeApiKeyRow(db, userId, row.id);
  const winner = await getUserById(db, userId);
  if (!winner || winner.initialApiKeyPresentedAt || !winner.initialApiKeyCiphertext) {
    return null;
  }
  return presentInitialApiKey(db, userId);
}

/**
 * 保持中の平文を提示する。開いたこと自体は記録しない。
 * 対応するキー行が失効・削除済みなら保持を消して null を返す。
 */
export async function presentInitialApiKey(
  db: Db,
  userId: number,
): Promise<IssuedInitialApiKey | null> {
  const user = await getUserById(db, userId);
  if (!user || user.initialApiKeyPresentedAt || !user.initialApiKeyCiphertext) {
    return null;
  }
  const row = await findInitialKeyRow(db, userId);
  if (!row) {
    await clearInitialApiKeyCiphertext(db, userId);
    return null;
  }
  return { row, key: decryptField(user.initialApiKeyCiphertext) };
}

/**
 * 初回到達時の提示。提示済みなら null。保持中の平文があればそれを返し、
 * 無ければ（有効な手動キーを保有済みの場合を除き）発行して保持する。
 * どの経路でも、開いたことは記録しない。
 */
export async function claimInitialApiKey(
  db: Db,
  userId: number,
): Promise<IssuedInitialApiKey | null> {
  const user = await getUserById(db, userId);
  if (!user || user.initialApiKeyPresentedAt) return null;
  if (user.initialApiKeyCiphertext) return presentInitialApiKey(db, userId);
  const rows = await listApiKeyRows(db, userId);
  if (rows.some((row) => apiKeyStatus(row) === "active")) return null;
  return issueInitialApiKey(db, userId);
}

/**
 * 提示を終える（セットアップ画面を閉じた）。提示済み日時を記録し、
 * 平文の保持を消す。以後は claim しても何も返らない。冪等。
 */
export async function dismissInitialApiKey(db: Db, userId: number): Promise<void> {
  await markInitialApiKeyPresented(db, userId);
  await clearInitialApiKeyCiphertext(db, userId);
}
