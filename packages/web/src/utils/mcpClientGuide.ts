/**
 * mcpClientGuide.ts — 外部 AI クライアント（MCP）ごとの接続設定ガイドの正本。
 *
 * MCP設定画面とダッシュボードの接続ガイドが同じ内容を使う。
 * スニペットは各クライアントの実際の設定形式に合わせる:
 * - mcpServers 形式の JSON（Claude Code / Muse）
 * - Claude Desktop はリモート接続のヘッダー認証に直接対応していないため、
 *   Node.js の mcp-remote を stdio 経由で橋渡しする JSON
 * - Codex は ~/.codex/config.toml の [mcp_servers.*]（TOML）
 * - Cursor は mcp.json の mcpServers（url + headers）
 * - VS Code は mcp.json の servers（mcpServers ではない）
 * キーの部分は YOUR_API_KEY のまま出し、利用者が発行したキーに差し替える。
 */

export interface McpClientGuide {
  id: string;
  label: string;
  /** スニペットを貼る場所と補足手順。 */
  hint: string;
  /** エンドポイント URL を差し込んだ設定スニペット本文を返す。 */
  buildSnippet: (endpoint: string) => string;
}

export const mcpClientGuides: readonly McpClientGuide[] = [
  {
    id: "claudeCode",
    label: "Claude Code",
    hint: "プロジェクト直下の .mcp.json（または ~/.claude.json）の mcpServers に追加します。コマンドなら: claude mcp add --transport http etax-agent <エンドポイント> --header \"Authorization: Bearer YOUR_API_KEY\"",
    buildSnippet: buildMcpServersSnippet,
  },
  {
    id: "claudeDesktop",
    label: "Claude Desktop",
    hint: "設定ファイル claude_desktop_config.json（macOS は ~/Library/Application Support/Claude/、Windows は %APPDATA%\\Claude\\）の mcpServers に追加し、Claude Desktop を再起動します。Claude Desktop はリモートサーバーへのヘッダー認証に直接対応していないため、Node.js の mcp-remote を経由して接続します（Node.js が必要です）。",
    buildSnippet: buildClaudeDesktopSnippet,
  },
  {
    id: "codex",
    label: "Codex",
    hint: "~/.codex/config.toml に追加します。コマンドなら: codex mcp add etax-agent --url <エンドポイント> --bearer-token-env-var ETAX_AGENT_API_KEY（環境変数 ETAX_AGENT_API_KEY に発行したキーを入れてください）。",
    buildSnippet: buildCodexSnippet,
  },
  {
    id: "cursor",
    label: "Cursor",
    hint: "~/.cursor/mcp.json（すべてのプロジェクト共通）またはプロジェクト直下の .cursor/mcp.json の mcpServers に追加します。Cursor の設定画面の MCP から追加することもできます。",
    buildSnippet: buildCursorSnippet,
  },
  {
    id: "vscode",
    label: "VS Code",
    hint: "ワークスペース直下の .vscode/mcp.json、またはコマンドパレットの「MCP: Open User Configuration」で開く設定ファイルの servers に追加します（VS Code は mcpServers ではなく servers という名前です）。追加したら、mcp.json に表示される Start からサーバーを起動します。",
    buildSnippet: buildVsCodeSnippet,
  },
  {
    id: "muse",
    label: "Muse",
    hint: "Muse の MCP 設定の mcpServers に追加します。",
    buildSnippet: buildMcpServersSnippet,
  },
];

/** mcpServers 形式（type: http）の設定スニペット。 */
function buildMcpServersSnippet(endpoint: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        "etax-agent": {
          type: "http",
          url: endpoint,
          headers: { Authorization: "Bearer YOUR_API_KEY" },
        },
      },
    },
    null,
    2,
  );
}

/** Claude Desktop 向け: mcp-remote でリモート接続を stdio に橋渡しするスニペット。 */
function buildClaudeDesktopSnippet(endpoint: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        "etax-agent": {
          command: "npx",
          args: [
            "-y",
            "mcp-remote",
            endpoint,
            "--header",
            "Authorization: Bearer YOUR_API_KEY",
          ],
        },
      },
    },
    null,
    2,
  );
}

/** Codex 向け: ~/.codex/config.toml の [mcp_servers.*]（TOML）。 */
function buildCodexSnippet(endpoint: string): string {
  return [
    "[mcp_servers.etax-agent]",
    `url = "${endpoint}"`,
    'http_headers = { "Authorization" = "Bearer YOUR_API_KEY" }',
  ].join("\n");
}

/** Cursor 向け: mcp.json の mcpServers（url + headers）。 */
function buildCursorSnippet(endpoint: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        "etax-agent": {
          url: endpoint,
          headers: { Authorization: "Bearer YOUR_API_KEY" },
        },
      },
    },
    null,
    2,
  );
}

/** VS Code 向け: mcp.json の servers（type: http）。 */
function buildVsCodeSnippet(endpoint: string): string {
  return JSON.stringify(
    {
      servers: {
        "etax-agent": {
          type: "http",
          url: endpoint,
          headers: { Authorization: "Bearer YOUR_API_KEY" },
        },
      },
    },
    null,
    2,
  );
}
