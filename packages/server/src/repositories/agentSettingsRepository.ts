/**
 * agentSettingsRepository.ts — ユーザーが持ち込んだ AI 接続設定
 * （トークン持ち込み / BYOK）の読み書き（repositories）。
 *
 * 接続先・モデル・APIキーを所有者ごとに1件保存する。APIキーは保存時
 * 暗号化（lib/encryption）し、外向けの取得では有無だけを返す。
 * 実効設定の合成（環境変数との優先順位）は services/agent 側で行う。
 */
import { eq } from "drizzle-orm";
import { Db, DbOrTx } from "../lib/db";
import { decryptField, encryptField } from "../lib/encryption";
import { ownerIdForWrite } from "../lib/tenantContext";
import { UserAgentSettingsRow, userAgentSettingsTable } from "./schema";

/** 保存済みの接続設定（APIキーは復号済みの実値。内部利用専用）。 */
export interface StoredAgentSettings {
  baseUrl: string;
  model: string;
  apiKey: string;
}

const EMPTY_SETTINGS: StoredAgentSettings = { baseUrl: "", model: "", apiKey: "" };

/** 所有者の接続設定の行を引く。無ければ undefined。 */
export async function getAgentSettingsRow(
  db: DbOrTx,
  ownerUserId: number = ownerIdForWrite(),
  options?: { forUpdate?: boolean },
): Promise<UserAgentSettingsRow | undefined> {
  const query = db
    .select()
    .from(userAgentSettingsTable)
    .where(eq(userAgentSettingsTable.ownerUserId, ownerUserId));
  const [row] = await (options?.forUpdate ? query.for("update") : query);
  return row;
}

/** 保存済みの接続設定を読む（キーは復号して返す。内部利用専用）。 */
export async function readStoredAgentSettings(
  db: DbOrTx,
  ownerUserId: number = ownerIdForWrite(),
  options?: { forUpdate?: boolean },
): Promise<StoredAgentSettings> {
  const row = await getAgentSettingsRow(db, ownerUserId, options);
  if (!row) return { ...EMPTY_SETTINGS };
  return {
    baseUrl: row.baseUrl,
    model: row.model,
    apiKey: row.apiKey ? decryptField(row.apiKey) : "",
  };
}

/** 自前 API キーを保存済みか（BYOK ティア判定用。復号はしない）。 */
export async function hasSavedAgentApiKey(
  db: Db,
  ownerUserId: number = ownerIdForWrite(),
): Promise<boolean> {
  const row = await getAgentSettingsRow(db, ownerUserId);
  return Boolean(row && row.apiKey !== "");
}

/**
 * 接続設定を保存する。apiKey は「新しい値が来たら差し替え、未指定なら維持、
 * clearApiKey で削除」（SystemOne の設定と同じ意味論）。baseUrl / model は
 * 未指定なら維持する。
 */
export async function saveAgentSettings(
  db: Db,
  input: {
    baseUrl?: string;
    model?: string;
    apiKey?: string;
    clearApiKey?: boolean;
  },
  ownerUserId: number = ownerIdForWrite(),
): Promise<StoredAgentSettings> {
  return db.transaction(async (tx) => {
    const current = await readStoredAgentSettings(tx, ownerUserId, { forUpdate: true });
    const next: StoredAgentSettings = {
      baseUrl: input.baseUrl !== undefined ? input.baseUrl.trim() : current.baseUrl,
      model: input.model !== undefined ? input.model.trim() : current.model,
      apiKey: input.clearApiKey
        ? ""
        : input.apiKey !== undefined && input.apiKey.trim() !== ""
          ? input.apiKey.trim()
          : current.apiKey,
    };
    await tx
      .insert(userAgentSettingsTable)
      .values({
        ownerUserId,
        baseUrl: next.baseUrl,
        model: next.model,
        apiKey: encryptField(next.apiKey),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: userAgentSettingsTable.ownerUserId,
        set: {
          baseUrl: next.baseUrl,
          model: next.model,
          apiKey: encryptField(next.apiKey),
          updatedAt: new Date(),
        },
      });
    return next;
  });
}
