/**
 * internalRequest.ts — サーバー自身が発行した内部リクエストの印（lib）。
 *
 * MCP のツールは、同じプロセスの REST ルートを呼んで実行する。呼び出し元
 * （MCP 接続）で認証・スコープの判定とテナント文脈の設定は済んでいるため、
 * 内部リクエストは認証ミドルウェアを通らずに文脈を引き継ぐ。印は非同期の
 * 文脈（AsyncLocalStorage）で持つ。外部から届いたリクエストはこの文脈の外で
 * 処理されるので、ヘッダ等と違って外部のクライアントは付けられず、ミドルウェアが
 * ボディ上限などで Request を作り直しても失われない。
 */
import { AsyncLocalStorage } from "node:async_hooks";

const internalContext = new AsyncLocalStorage<true>();

/** fn の実行（とその中の非同期処理）を内部リクエストの文脈にする。 */
export function runAsInternalRequest<T>(fn: () => T): T {
  return internalContext.run(true, fn);
}

/** 現在の処理が、サーバー自身が発行した内部リクエストか。 */
export function isInternalRequest(): boolean {
  return internalContext.getStore() === true;
}
