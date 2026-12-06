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
 *
 * オンボーディング（サインアップ直後のセットアップ画面）では、クライアント
 * ごとに提示形式を出し分ける: 自分でコマンド実行やファイル編集ができる
 * エージェント型クライアントには、貼るだけで設定が進む「設定プロンプト」
 * （エンドポイントと発行済みキーを差し込み済み）を出し、設定ファイルを
 * 人が編集するクライアントには、キー差し込み済みのスニペットを出す。
 */

/** オンボーディングでの提示形式。 */
export type McpOnboardingFormat = "prompt" | "snippet";

export interface McpClientGuide {
  id: string;
  label: string;
  /** スニペットを貼る場所と補足手順。 */
  hint: string;
  /** オンボーディングでの提示形式（プロンプトか、設定スニペットのコピペか）。 */
  onboardingFormat: McpOnboardingFormat;
  /** エンドポイント URL を差し込んだ設定スニペット本文を返す。 */
  buildSnippet: (endpoint: string) => string;
  /** 設定プロンプト本文を返す（onboardingFormat が prompt のクライアントのみ）。 */
  buildPrompt?: (endpoint: string, apiKey: string) => string;
}

/**
 * オンボーディングで出す本文。クライアントの提示形式に合わせ、
 * 発行済みキーを差し込んだ設定プロンプトか設定スニペットを返す。
 */
export function buildOnboardingText(
  guide: McpClientGuide,
  endpoint: string,
  apiKey: string,
): string {
  if (guide.onboardingFormat === "prompt" && guide.buildPrompt) {
    return guide.buildPrompt(endpoint, apiKey);
  }
  return guide.buildSnippet(endpoint).replaceAll("YOUR_API_KEY", apiKey);
}

/** 提示形式ごとの見出しとコピーボタンの文言（オンボーディングと MCP設定で共通）。 */
export const mcpOnboardingFormatLabels: Record<
  McpOnboardingFormat,
  { heading: string; copy: string }
> = {
  prompt: { heading: "設定プロンプト（お使いのAIに貼り付け）", copy: "プロンプトをコピー" },
  snippet: { heading: "設定スニペット（設定ファイルに貼り付け）", copy: "スニペットをコピー" },
};

export const mcpClientGuides: readonly McpClientGuide[] = [
  {
    id: "claudeCode",
    label: "Claude Code",
    hint: 'プロジェクト直下の .mcp.json（または ~/.claude.json）の mcpServers に追加します。コマンドなら: claude mcp add --transport http etax-agent <エンドポイント> --header "Authorization: Bearer YOUR_API_KEY"',
    onboardingFormat: "prompt",
    buildSnippet: buildMcpServersSnippet,
    buildPrompt: buildClaudeCodePrompt,
  },
  {
    id: "claudeDesktop",
    label: "Claude Desktop",
    hint: "設定ファイル claude_desktop_config.json（macOS は ~/Library/Application Support/Claude/、Windows は %APPDATA%\\Claude\\）の mcpServers に追加し、Claude Desktop を再起動します。Claude Desktop はリモートサーバーへのヘッダー認証に直接対応していないため、Node.js の mcp-remote を経由して接続します（Node.js が必要です）。",
    onboardingFormat: "snippet",
    buildSnippet: buildClaudeDesktopSnippet,
  },
  {
    id: "codex",
    label: "Codex",
    hint: "~/.codex/config.toml に追加します。コマンドなら: codex mcp add etax-agent --url <エンドポイント> --bearer-token-env-var ETAX_AGENT_API_KEY（環境変数 ETAX_AGENT_API_KEY に発行したキーを入れてください）。",
    onboardingFormat: "prompt",
    buildSnippet: buildCodexSnippet,
    buildPrompt: buildCodexPrompt,
  },
  {
    id: "cursor",
    label: "Cursor",
    hint: "~/.cursor/mcp.json（すべてのプロジェクト共通）またはプロジェクト直下の .cursor/mcp.json の mcpServers に追加します。Cursor の設定画面の MCP から追加することもできます。",
    onboardingFormat: "prompt",
    buildSnippet: buildCursorSnippet,
    buildPrompt: buildCursorPrompt,
  },
  {
    id: "vscode",
    label: "VS Code",
    hint: "ワークスペース直下の .vscode/mcp.json、またはコマンドパレットの「MCP: Open User Configuration」で開く設定ファイルの servers に追加します（VS Code は mcpServers ではなく servers という名前です）。追加したら、mcp.json に表示される Start からサーバーを起動します。",
    onboardingFormat: "snippet",
    buildSnippet: buildVsCodeSnippet,
  },
  {
    id: "muse",
    label: "Muse",
    hint: "Muse の MCP 設定の mcpServers に追加します。",
    onboardingFormat: "prompt",
    buildSnippet: buildMcpServersSnippet,
    buildPrompt: buildMusePrompt,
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
          args: ["-y", "mcp-remote", endpoint, "--header", "Authorization: Bearer YOUR_API_KEY"],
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

/** Claude Code 向け設定プロンプト: そのまま貼ればコマンド実行で設定が進む。 */
function buildClaudeCodePrompt(endpoint: string, apiKey: string): string {
  return [
    "eTaxAgent の MCP サーバーを Claude Code に追加してください。",
    "",
    "次のコマンドを実行してください:",
    `claude mcp add --transport http etax-agent ${endpoint} --header "Authorization: Bearer ${apiKey}"`,
    "",
    "実行後、ツール一覧に eTaxAgent のツールが表示されることを確認してください。",
  ].join("\n");
}

/** Codex 向け設定プロンプト: config.toml への追記を依頼する。 */
function buildCodexPrompt(endpoint: string, apiKey: string): string {
  return [
    "eTaxAgent の MCP サーバーを Codex に追加してください。",
    "",
    "~/.codex/config.toml に次を追加してください:",
    "",
    buildCodexSnippet(endpoint).replaceAll("YOUR_API_KEY", apiKey),
    "",
    "追加後、接続を確認してください。",
  ].join("\n");
}

/** Cursor 向け設定プロンプト: mcp.json への追記を依頼する。 */
function buildCursorPrompt(endpoint: string, apiKey: string): string {
  return [
    "eTaxAgent の MCP サーバーを Cursor に追加してください。",
    "",
    "~/.cursor/mcp.json（無ければ作成してください）の mcpServers に次を追加してください:",
    "",
    buildCursorSnippet(endpoint).replaceAll("YOUR_API_KEY", apiKey),
    "",
    "追加後、Cursor の設定画面（MCP）で etax-agent が有効になっていることを確認してください。",
  ].join("\n");
}

/** Muse 向け設定プロンプト: MCP 設定への追記を依頼する。 */
function buildMusePrompt(endpoint: string, apiKey: string): string {
  return [
    "eTaxAgent の MCP サーバーを Muse に追加してください。",
    "",
    "Muse の MCP 設定の mcpServers に次を追加してください:",
    "",
    buildMcpServersSnippet(endpoint).replaceAll("YOUR_API_KEY", apiKey),
    "",
    "追加後、接続を確認してください。",
  ].join("\n");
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

/** id に対応する接続ガイド。該当が無ければ先頭（Claude Code）を返す。 */
export function mcpClientGuideFor(id: string): McpClientGuide {
  const guide = mcpClientGuides.find((candidate) => candidate.id === id) ?? mcpClientGuides[0];
  if (!guide) throw new Error("MCP の接続ガイドが定義されていません");
  return guide;
}
