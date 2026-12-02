/**
 * tenantContext.ts — リクエスト単位のテナント（ログインユーザー）文脈（lib）。
 *
 * 認証ミドルウェアがセッション/APIキーから解決したユーザーIDを
 * AsyncLocalStorage に載せ、リポジトリ層が所有者フィルタと所有者スタンプに
 * 使う。文脈が無い場合（認証オフのローカル運用）は単一テナントとして
 * 振る舞い、所有者は既定ユーザー（id=1）として扱う。
 */
import { AsyncLocalStorage } from "node:async_hooks";

/**
 * MCP の操作範囲。write = 読み書き、read = 読み取り専用、
 * none = 範囲未指定（操作を許可しない）。
 */
export type McpScope = "read" | "write" | "none";

export interface TenantContext {
  userId: number;
  /** 匿名ユーザー（登録なし利用）か。無料プランの制約判定に使う。 */
  anonymous: boolean;
  /** API キーで認証された接続の MCP スコープ。セッション認証は write。 */
  mcpScope?: McpScope;
}

const storage = new AsyncLocalStorage<TenantContext>();

/** 既定の所有者（認証オフ運用で書いたデータ・所有者を指定せずに入った行の所有者）。 */
export const DEFAULT_OWNER_ID = 1;

/** テナント文脈の中で処理を実行する（認証ミドルウェアから呼ぶ）。 */
export function runWithTenant<T>(
  userId: number,
  fn: () => T,
  options?: { anonymous?: boolean; mcpScope?: McpScope },
): T {
  return storage.run(
    { userId, anonymous: options?.anonymous ?? false, mcpScope: options?.mcpScope },
    fn,
  );
}

/**
 * 現在の接続の MCP スコープ。文脈が無い場合（認証オフのローカル運用・
 * テストからの直接実行）は undefined で、制限なしとして扱う。
 */
export function currentMcpScope(): McpScope | undefined {
  return storage.getStore()?.mcpScope;
}

/** 現在のテナントのユーザーID。文脈が無ければ undefined（認証オフ）。 */
export function currentUserId(): number | undefined {
  return storage.getStore()?.userId;
}

/** 現在のテナントが匿名ユーザーか（文脈が無ければ false）。 */
export function currentUserIsAnonymous(): boolean {
  return storage.getStore()?.anonymous ?? false;
}

/** 書き込み時にスタンプする所有者ID（文脈が無ければ既定ユーザー）。 */
export function ownerIdForWrite(): number {
  return currentUserId() ?? DEFAULT_OWNER_ID;
}

/**
 * 認証が必須かどうか（SaaS モード）。
 * ETAX_AUTH_MODE=required のときだけ全 API に認証を要求する。
 * 既定（未設定）はローカルの単一ユーザー運用で、認証を求めない。
 */
export function authRequired(): boolean {
  return process.env.ETAX_AUTH_MODE === "required";
}
