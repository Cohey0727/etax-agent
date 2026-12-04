/**
 * handleMcpRequest.ts — MCP エンドポイント（/mcp）のハンドラ（usecases）。
 *
 * 外部エージェント（MCP クライアント）向けの口。Streamable HTTP の
 * ステートレス運用（セッションなし・JSON レスポンス）で、リクエストごとに
 * サーバーとトランスポートを作って捨てる。
 *
 * 認証: ユーザーごとの API トークン（Bearer）。トークンは設定画面の
 * 「外部エージェント連携（MCP）」で発行し、DB にはハッシュのみを保存する
 * （usecases/authCreateApiKey、repositories/userRepository の createApiKey）。
 * 認証ミドルウェア（index.ts）が Bearer トークンからユーザーを解決して
 * テナント文脈を載せるため、ツールはそのユーザーのデータだけを扱う。
 * サインアップ/ログイン等の認証フロー自体は MCP の対象外で、このトークンが
 * それを代替する（API キーの発行・取消もトークンでは行わず、ログイン済みの
 * 設定画面でのみ行う）。
 *
 * マスタートークン: ETAX_AUTH_MODE が required でない単一テナントのローカル運用に限り、
 * 環境変数 MCP_TOKEN が設定されている場合はユーザー解決ができていないリクエストに
 * 対してそのマスタートークンも受け付ける。ETAX_AUTH_MODE=required のときは
 * 認証ミドルウェア（index.ts）がユーザー資格情報のないリクエストを先に 401 で
 * 拒否するため、MCP_TOKEN フォールバックは使われない（ハンドラ側でも 401 を二重化）。
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Handler } from "hono";
import { loadMcpConfig } from "../lib/config";
import { authRequired, currentUserId } from "../lib/tenantContext";
import { createMcpServer } from "../services/mcp/mcpServer";

function safeTokenEquals(actual: string, expected: string): boolean {
  const actualHash = createHash("sha256").update(actual).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  return timingSafeEqual(actualHash, expectedHash);
}

export const handleMcpRequest: Handler = async (c) => {
  // ミドルウェアが API トークン（またはセッション）からユーザーを解決して
  // いれば、そのユーザーのテナント文脈のまま処理する。
  if (currentUserId() === undefined) {
    const { token } = loadMcpConfig();
    const authorization = c.req.header("authorization") ?? "";
    const masterTokenOk = token !== "" && safeTokenEquals(authorization, `Bearer ${token}`);
    if (!masterTokenOk && (token !== "" || authRequired())) {
      return c.json({ error: "unauthorized" }, 401);
    }
  }
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  const server = createMcpServer();
  await server.connect(transport);
  return transport.handleRequest(c.req.raw);
};
