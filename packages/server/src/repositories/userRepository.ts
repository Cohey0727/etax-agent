/**
 * userRepository.ts — ユーザー・セッション・APIキーの読み書き（repositories）。
 * トークンと API キーは平文を保存せず SHA-256 ハッシュで照合する。
 */
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, isNull, lt, sql } from "drizzle-orm";
import { Db, DbOrTx, DbTx, returnedRow } from "../lib/db";
import { decryptField, encryptField } from "../lib/encryption";
import { BusinessError, isUniqueViolation } from "../lib/errors";
import {
  ApiKeyRow,
  ApiKeyScope,
  UserRow,
  apiKeysTable,
  emailVerificationTokensTable,
  magicLinkTokensTable,
  passwordResetTokensTable,
  sessionsTable,
  userIdentitiesTable,
  usersTable,
} from "./schema";

/** セッションの有効期間。 */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** メールアドレスが他のユーザーで登録済みであることを表す例外（409）。 */
export class EmailAlreadyRegisteredError extends BusinessError {
  constructor(cause: unknown) {
    super(409, "このメールアドレスは登録済みです", { cause });
  }
}

/** メールアドレスでユーザーを引く。 */
export async function getUserByEmail(db: DbOrTx, email: string): Promise<UserRow | undefined> {
  const [row] = await db.select().from(usersTable).where(eq(usersTable.email, email));
  return row;
}

/** ユーザーIDでユーザーを引く。 */
export async function getUserById(db: DbOrTx, userId: number): Promise<UserRow | undefined> {
  const [row] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  return row;
}

/**
 * 匿名ユーザーを作る（登録なしの無料利用）。
 * メールアドレスは持たないため、内部識別子を email 列に入れる
 * （送信には使わない .invalid ドメイン）。パスワードは無く、通常の
 * ログイン経路では入ってこない。データはこのユーザーに紐付けて保持する。
 */
export async function createAnonymousUser(db: Db): Promise<UserRow> {
  const email = `anonymous-${randomBytes(16).toString("hex")}@anonymous.invalid`;
  const rows = await db
    .insert(usersTable)
    .values({ email, passwordHash: "", emailVerified: true, isAnonymous: true })
    .returning();
  return returnedRow(rows);
}

/**
 * ユーザーを作る。パスワードは Bun.password（argon2id）でハッシュ化する。
 * emailVerified は呼び出し側が決める: パスワード登録はメール所有を
 * 証明していないため、SaaS 運用では確認メールを経るまで false を渡す。
 * それ以外の経路（ローカル運用など）は true。
 */
export async function createUser(
  db: DbOrTx,
  email: string,
  password: string,
  emailVerified: boolean = true,
): Promise<UserRow> {
  const passwordHash = await Bun.password.hash(password);
  try {
    const rows = await db
      .insert(usersTable)
      .values({ email, passwordHash, emailVerified })
      .returning();
    return returnedRow(rows);
  } catch (e) {
    if (isUniqueViolation(e)) throw new EmailAlreadyRegisteredError(e);
    throw e;
  }
}

/** 照合相手がいないときに検証するハッシュ（プロセスで1回だけ作る）。 */
let dummyPasswordHash: Promise<string> | null = null;

/**
 * パスワードを照合する。ユーザーが無い・パスワード未設定（OAuth等のみ）の
 * ときは常に false。その場合も同じハッシュ検証を行い、応答時間の差から
 * 登録の有無やパスワードの有無が分からないようにする。
 */
export async function verifyUserPassword(
  user: UserRow | undefined,
  password: string,
): Promise<boolean> {
  if (!user?.passwordHash) {
    dummyPasswordHash ??= Bun.password.hash(randomBytes(16).toString("hex"));
    await Bun.password.verify(password, await dummyPasswordHash);
    return false;
  }
  return Bun.password.verify(password, user.passwordHash);
}

/**
 * パスワードなしのユーザーを作る（マジックリンク・OAuth 用）。
 * どちらの経路もメールボックス/プロバイダ側で所有確認が済んでいるため
 * emailVerified は true で作る。
 */
export async function createPasswordlessUser(db: DbOrTx, email: string): Promise<UserRow> {
  const rows = await db
    .insert(usersTable)
    .values({ email, passwordHash: "", emailVerified: true })
    .returning();
  return returnedRow(rows);
}

/** メール確認済みに更新する。 */
export async function markEmailVerified(db: DbOrTx, userId: number): Promise<void> {
  await db.update(usersTable).set({ emailVerified: true }).where(eq(usersTable.id, userId));
}

/** アカウント連携の確認待ちとして、メールアドレスとパスワードを保留する。 */
export async function setUserPendingLink(
  db: DbOrTx,
  userId: number,
  email: string,
  password: string,
): Promise<void> {
  const pendingPasswordHash = await Bun.password.hash(password);
  await db
    .update(usersTable)
    .set({ pendingEmail: email, pendingPasswordHash })
    .where(eq(usersTable.id, userId));
}

/** 確認待ちメールアドレスで保留中のユーザーを引く（連携時の重複判定用）。 */
export async function getUserByPendingEmail(
  db: DbOrTx,
  email: string,
): Promise<UserRow | undefined> {
  const [row] = await db.select().from(usersTable).where(eq(usersTable.pendingEmail, email));
  return row;
}

/** 保留中の連携を取り消す（確認待ちメールアドレスとパスワードハッシュを消す）。 */
export async function clearUserPendingLink(db: DbOrTx, userId: number): Promise<void> {
  await db
    .update(usersTable)
    .set({ pendingEmail: null, pendingPasswordHash: null })
    .where(eq(usersTable.id, userId));
}

/**
 * 保留中の連携を確定する。メール確認が済んだ時点で呼び、保留中のメール
 * アドレスとパスワードを本人のものとして移し、匿名を解除する。
 * 保留が無ければ undefined。
 */
export async function applyUserPendingLink(
  db: DbOrTx,
  userId: number,
): Promise<UserRow | undefined> {
  const user = await getUserById(db, userId);
  if (!user?.pendingEmail || !user.pendingPasswordHash) return undefined;
  const rows = await db
    .update(usersTable)
    .set({
      email: user.pendingEmail,
      passwordHash: user.pendingPasswordHash,
      emailVerified: true,
      isAnonymous: false,
      pendingEmail: null,
      pendingPasswordHash: null,
    })
    .where(eq(usersTable.id, userId))
    .returning();
  return returnedRow(rows);
}

/** アカウント連携を即時に確定する（自己ホスト運用: メール確認を挟まない）。 */
export async function linkUserAccount(
  db: DbOrTx,
  userId: number,
  email: string,
  password: string,
): Promise<UserRow> {
  const passwordHash = await Bun.password.hash(password);
  try {
    const rows = await db
      .update(usersTable)
      .set({
        email,
        passwordHash,
        emailVerified: true,
        isAnonymous: false,
        pendingEmail: null,
        pendingPasswordHash: null,
      })
      .where(eq(usersTable.id, userId))
      .returning();
    return returnedRow(rows);
  } catch (e) {
    if (isUniqueViolation(e)) throw new EmailAlreadyRegisteredError(e);
    throw e;
  }
}

/**
 * パスワード資格情報を消去する（パスワードなしユーザーにする）。
 * 未確認のパスワード登録アカウントをメールボックス所有者が引き継ぐときに
 * 使う: 先行登録した第三者のパスワードを残すと乗っ取りになるため。
 */
export async function clearUserPassword(db: DbOrTx, userId: number): Promise<void> {
  await db.update(usersTable).set({ passwordHash: "" }).where(eq(usersTable.id, userId));
}

/** 未確認パスワード登録アカウントをメール所有者が引き継ぐ（パスワード消去＋確認済みを1UPDATEで実行）。 */
export async function claimUnverifiedUserAccount(db: DbOrTx, userId: number): Promise<void> {
  await db
    .update(usersTable)
    .set({ passwordHash: "", emailVerified: true })
    .where(eq(usersTable.id, userId));
}

/**
 * TOTP 秘密を保存する（保存時暗号化）。有効化は別途 setUserTotpEnabled で行う。
 * 新しい秘密のコードは受け入れ記録と無関係なので、カウンタの記録も戻す。
 */
export async function setUserTotpSecret(
  db: Db,
  userId: number,
  secretBase32: string,
): Promise<void> {
  await db
    .update(usersTable)
    .set({ totpSecret: encryptField(secretBase32), totpLastCounter: 0 })
    .where(eq(usersTable.id, userId));
}

/**
 * TOTP の時間カウンタを受け入れ済みとして記録する。前回受け入れた
 * カウンタ以前なら記録せず false を返す（同じコードの再利用を拒否する）。
 * 判定と記録を1つの UPDATE で行い、並行した同じコードの提出も片方だけ通す。
 */
export async function acceptTotpCounter(db: Db, userId: number, counter: number): Promise<boolean> {
  const updated = await db
    .update(usersTable)
    .set({ totpLastCounter: counter })
    .where(and(eq(usersTable.id, userId), lt(usersTable.totpLastCounter, counter)))
    .returning({ id: usersTable.id });
  return updated.length === 1;
}

/** 保存済みの TOTP 秘密を復号して返す。未設定は null。 */
export function readUserTotpSecret(user: UserRow): string | null {
  if (!user.totpSecret) return null;
  try {
    return decryptField(user.totpSecret);
  } catch {
    return null;
  }
}

/** TOTP の有効・無効を切り替える。無効化では秘密も消す。 */
export async function setUserTotpEnabled(db: Db, userId: number, enabled: boolean): Promise<void> {
  await db
    .update(usersTable)
    .set(enabled ? { totpEnabled: true } : { totpEnabled: false, totpSecret: "" })
    .where(eq(usersTable.id, userId));
}

const MAGIC_LINK_TTL_MS = 15 * 60 * 1000;

/** マジックリンク用トークンを発行し、平文を返す（DBにはハッシュだけを保存）。 */
export async function createMagicLinkToken(db: Db, email: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.insert(magicLinkTokensTable).values({
    email,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + MAGIC_LINK_TTL_MS),
  });
  return token;
}

/**
 * マジックリンク用トークンを消費し、メールアドレスを返す。
 * 不明・期限切れ・使用済みは undefined。消費は1回限り。
 * usedAt が NULL の行だけを更新し、実際に更新できた場合だけ成功とする
 * （並行した二重消費で片方が0行更新になっても成功扱いにしない TOCTOU 対策）。
 */
export async function consumeMagicLinkToken(
  db: DbOrTx,
  token: string,
): Promise<string | undefined> {
  const [row] = await db
    .select()
    .from(magicLinkTokensTable)
    .where(eq(magicLinkTokensTable.tokenHash, hashToken(token)));
  if (!row || row.usedAt || row.expiresAt.getTime() < Date.now()) return undefined;
  const updated = await db
    .update(magicLinkTokensTable)
    .set({ usedAt: new Date() })
    .where(and(eq(magicLinkTokensTable.id, row.id), isNull(magicLinkTokensTable.usedAt)))
    .returning();
  if (updated.length !== 1) return undefined;
  return row.email;
}

const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

/** 登録時のメール確認用トークンを発行し、平文を返す（DBにはハッシュだけを保存）。 */
export async function createEmailVerificationToken(db: DbOrTx, userId: number): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.insert(emailVerificationTokensTable).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
  });
  return token;
}

/**
 * メール確認用トークンを消費し、ユーザーIDを返す。
 * 不明・期限切れ・使用済みは undefined。消費は1回限り（原子的に判定）。
 */
export async function consumeEmailVerificationToken(
  db: DbOrTx,
  token: string,
): Promise<number | undefined> {
  const [row] = await db
    .select()
    .from(emailVerificationTokensTable)
    .where(eq(emailVerificationTokensTable.tokenHash, hashToken(token)));
  if (!row || row.usedAt || row.expiresAt.getTime() < Date.now()) return undefined;
  const updated = await db
    .update(emailVerificationTokensTable)
    .set({ usedAt: new Date() })
    .where(
      and(eq(emailVerificationTokensTable.id, row.id), isNull(emailVerificationTokensTable.usedAt)),
    )
    .returning();
  if (updated.length !== 1) return undefined;
  return row.userId;
}

const PASSWORD_RESET_TTL_MS = 15 * 60 * 1000;

/** パスワード再設定用トークンを発行し、平文を返す（DBにはハッシュだけを保存）。 */
export async function createPasswordResetToken(db: DbOrTx, userId: number): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.insert(passwordResetTokensTable).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
  });
  return token;
}

/**
 * パスワード再設定用トークンを消費し、ユーザーIDを返す。
 * 不明・期限切れ・使用済みは undefined。消費は1回限り（原子的に判定）。
 */
export async function consumePasswordResetToken(
  db: DbOrTx,
  token: string,
): Promise<number | undefined> {
  const [row] = await db
    .select()
    .from(passwordResetTokensTable)
    .where(eq(passwordResetTokensTable.tokenHash, hashToken(token)));
  if (!row || row.usedAt || row.expiresAt.getTime() < Date.now()) return undefined;
  const updated = await db
    .update(passwordResetTokensTable)
    .set({ usedAt: new Date() })
    .where(and(eq(passwordResetTokensTable.id, row.id), isNull(passwordResetTokensTable.usedAt)))
    .returning();
  if (updated.length !== 1) return undefined;
  return row.userId;
}

/** パスワードを新しい値のハッシュで上書きする（再設定の確定に使う）。 */
export async function setUserPassword(db: DbOrTx, userId: number, password: string): Promise<void> {
  const passwordHash = await Bun.password.hash(password);
  await db.update(usersTable).set({ passwordHash }).where(eq(usersTable.id, userId));
}

/**
 * メールボックスの所有を確認できた（OAuth・ログインリンク）メールアドレスの
 * ユーザーを引き、無ければパスワードなしで作る。同一メールの並行した初回作成は
 * アドバイザリロックで直列にする。呼び出し側のトランザクション内で使う。
 */
export async function claimOrCreateUserByMailbox(
  tx: DbTx,
  email: string,
): Promise<{ user: UserRow; isNewUser: boolean }> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${`auth-email:${email}`}, 0))`,
  );
  const existing = await getUserByEmail(tx, email);
  if (!existing) return { user: await createPasswordlessUser(tx, email), isNewUser: true };
  if (!existing.emailVerified && existing.passwordHash) {
    // Pre-Account Takeover 対策: メール未確認のままパスワード登録された
    // アカウントをメールボックス所有者が引き継ぐ形にし、未確認パスワードを消す。
    await claimUnverifiedUserAccount(tx, existing.id);
    return { user: { ...existing, passwordHash: "", emailVerified: true }, isNewUser: false };
  }
  return { user: existing, isNewUser: false };
}

/**
 * OAuth の外部IDからユーザーを引く。無ければメールで既存ユーザーを引き、
 * それも無ければ新規ユーザーを作って外部IDを結び付ける。
 */
export async function findOrCreateOAuthUser(
  db: Db,
  provider: string,
  providerUserId: string,
  email: string,
): Promise<UserRow> {
  return db.transaction(async (tx) => {
    const [identity] = await tx
      .select()
      .from(userIdentitiesTable)
      .where(
        and(
          eq(userIdentitiesTable.provider, provider),
          eq(userIdentitiesTable.providerUserId, providerUserId),
        ),
      );
    if (identity) {
      const [user] = await tx.select().from(usersTable).where(eq(usersTable.id, identity.userId));
      if (user) return user;
    }
    const { user } = await claimOrCreateUserByMailbox(tx, email);
    if (!identity) {
      await tx
        .insert(userIdentitiesTable)
        .values({ userId: user.id, provider, providerUserId })
        .onConflictDoNothing();
    }
    return user;
  });
}

/** セッションを発行し、平文トークンを返す（DBにはハッシュだけを保存）。 */
export async function createSession(db: Db, userId: number): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await db.insert(sessionsTable).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + SESSION_TTL_MS),
  });
  return token;
}

/** セッショントークンからユーザーIDを解決する。期限切れ・不明は undefined。 */
export async function resolveSessionUserId(db: Db, token: string): Promise<number | undefined> {
  const [row] = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.tokenHash, hashToken(token)));
  if (!row || row.expiresAt.getTime() < Date.now()) return undefined;
  return row.userId;
}

/** セッションを破棄する（ログアウト）。 */
export async function deleteSession(db: Db, token: string): Promise<void> {
  await db.delete(sessionsTable).where(eq(sessionsTable.tokenHash, hashToken(token)));
}

/** API キーの状態。失効が期限切れより優先する（失効済みは期限を過ぎても「失効」）。 */
export type ApiKeyStatus = "active" | "revoked" | "expired";

/**
 * API キーの状態を判定する純関数。
 * 期限の境界: 有効期限の時刻ちょうど（expiresAt === now）で期限切れとする
 * （JWT の exp と同じく「期限時刻以降は無効」の解釈）。
 */
export function apiKeyStatus(row: ApiKeyRow, now: Date = new Date()): ApiKeyStatus {
  if (row.revokedAt) return "revoked";
  if (row.expiresAt && row.expiresAt.getTime() <= now.getTime()) return "expired";
  return "active";
}

/**
 * API キーを発行し、平文キーを返す（DBにはハッシュと接頭辞だけを保存）。
 * expiresAt が null なら無期限。scope は MCP の操作範囲で、発行時に
 * 必ず指定する（既定は write = 読み書き）。
 */
export async function createApiKey(
  db: Db,
  userId: number,
  name: string,
  expiresAt: Date | null = null,
  scope: ApiKeyScope = "write",
): Promise<{ row: ApiKeyRow; key: string }> {
  const key = `etax_${randomBytes(24).toString("base64url")}`;
  const rows = await db
    .insert(apiKeysTable)
    .values({
      userId,
      name,
      keyHash: hashToken(key),
      keyPrefix: key.slice(0, 10),
      expiresAt,
      scope,
    })
    .returning();
  return { row: returnedRow(rows), key };
}

/** API キーの最終利用日時（last_used_at）を更新する最小間隔（並行読取での行ロック競合を抑える）。 */
const API_KEY_LAST_USED_UPDATE_INTERVAL_MS = 60_000;

/**
 * API キーからキー行を解決する。失効済み・期限切れは undefined
 * （最終利用日時も更新しない）。有効な場合だけ最終利用日時を更新する。
 */
export async function resolveApiKeyRow(
  db: Db,
  key: string,
  now: Date = new Date(),
): Promise<ApiKeyRow | undefined> {
  const [row] = await db
    .select()
    .from(apiKeysTable)
    .where(eq(apiKeysTable.keyHash, hashToken(key)));
  if (!row) return undefined;
  if (apiKeyStatus(row, now) !== "active") return undefined;
  const shouldUpdateLastUsed =
    !row.lastUsedAt ||
    now.getTime() - row.lastUsedAt.getTime() >= API_KEY_LAST_USED_UPDATE_INTERVAL_MS;
  if (shouldUpdateLastUsed) {
    await db.update(apiKeysTable).set({ lastUsedAt: now }).where(eq(apiKeysTable.id, row.id));
  }
  return row;
}

/**
 * API キーからユーザーIDを解決する。失効済み・期限切れは拒否する
 * （最終利用日時も更新しない）。有効な場合だけ最終利用日時を更新する。
 */
export async function resolveApiKeyUserId(
  db: Db,
  key: string,
  now: Date = new Date(),
): Promise<number | undefined> {
  const row = await resolveApiKeyRow(db, key, now);
  return row?.userId;
}

/**
 * 初回 API キーの提示済み日時を、未提示の場合だけ打つ（打てたら true）。
 * 同時実行でも片方だけが成功する条件付き更新にする。
 */
export async function markInitialApiKeyPresented(
  db: Db,
  userId: number,
  now: Date = new Date(),
): Promise<boolean> {
  const updated = await db
    .update(usersTable)
    .set({ initialApiKeyPresentedAt: now })
    .where(and(eq(usersTable.id, userId), isNull(usersTable.initialApiKeyPresentedAt)))
    .returning({ id: usersTable.id });
  return updated.length > 0;
}

/**
 * 初回 API キーの平文（暗号文）を、まだ保持しておらず提示も終えていない
 * 場合だけ記録する（記録できたら true）。同時実行で発行が競合した場合は
 * 片方だけが成功し、敗者は自分のキーを失効させて勝者の平文を読み直す。
 */
export async function storeInitialApiKeyCiphertext(
  db: Db,
  userId: number,
  ciphertext: string,
): Promise<boolean> {
  const updated = await db
    .update(usersTable)
    .set({ initialApiKeyCiphertext: ciphertext })
    .where(
      and(
        eq(usersTable.id, userId),
        isNull(usersTable.initialApiKeyCiphertext),
        isNull(usersTable.initialApiKeyPresentedAt),
      ),
    )
    .returning({ id: usersTable.id });
  return updated.length > 0;
}

/** 初回 API キーの平文（暗号文）の保持を消す。 */
export async function clearInitialApiKeyCiphertext(db: Db, userId: number): Promise<void> {
  await db
    .update(usersTable)
    .set({ initialApiKeyCiphertext: null })
    .where(eq(usersTable.id, userId));
}

/** 初回 API キーの提示完了を1つの UPDATE で記録する（提示済み日時の設定＋平文保持の消去）。 */
export async function dismissInitialApiKeyRow(
  db: Db,
  userId: number,
  now: Date = new Date(),
): Promise<void> {
  await db
    .update(usersTable)
    .set({
      initialApiKeyPresentedAt: sql`COALESCE(${usersTable.initialApiKeyPresentedAt}, ${now})`,
      initialApiKeyCiphertext: null,
    })
    .where(eq(usersTable.id, userId));
}

/** ユーザーの API キー一覧（平文は含まない）。 */
export async function listApiKeyRows(db: Db, userId: number): Promise<ApiKeyRow[]> {
  return db
    .select()
    .from(apiKeysTable)
    .where(eq(apiKeysTable.userId, userId))
    .orderBy(desc(apiKeysTable.id));
}

/**
 * API キーを失効させる（本人のものだけ）。行は履歴として残し revoked_at を打つ。
 * 既に失効済みでも成功扱い（冪等）。見つからない・他人のものは false。
 */
export async function revokeApiKeyRow(
  db: Db,
  userId: number,
  id: number,
  now: Date = new Date(),
): Promise<boolean> {
  const [row] = await db.select().from(apiKeysTable).where(eq(apiKeysTable.id, id));
  if (!row || row.userId !== userId) return false;
  if (!row.revokedAt) {
    await db
      .update(apiKeysTable)
      .set({ revokedAt: now })
      .where(and(eq(apiKeysTable.id, id), isNull(apiKeysTable.revokedAt)));
  }
  return true;
}

/**
 * 期限切れのセッションと各種トークンを削除する（定期掃除）。
 * 放置するとテーブルが単調に増え続けるため、起動時と定期実行で呼ぶ。
 * 削除した件数を返す。
 */
export async function deleteExpiredAuthRows(db: Db, now: Date = new Date()): Promise<number> {
  let deleted = 0;
  const sessions = await db
    .delete(sessionsTable)
    .where(lt(sessionsTable.expiresAt, now))
    .returning({ id: sessionsTable.id });
  deleted += sessions.length;
  const magic = await db
    .delete(magicLinkTokensTable)
    .where(lt(magicLinkTokensTable.expiresAt, now))
    .returning({ id: magicLinkTokensTable.id });
  deleted += magic.length;
  const verification = await db
    .delete(emailVerificationTokensTable)
    .where(lt(emailVerificationTokensTable.expiresAt, now))
    .returning({ id: emailVerificationTokensTable.id });
  deleted += verification.length;
  const passwordReset = await db
    .delete(passwordResetTokensTable)
    .where(lt(passwordResetTokensTable.expiresAt, now))
    .returning({ id: passwordResetTokensTable.id });
  deleted += passwordReset.length;
  return deleted;
}
