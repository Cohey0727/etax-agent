/**
 * mcpApp.ts — MCP ツールが呼び出す REST アプリの登録口（services/mcp）。
 *
 * MCP ツールは OpenAPI 定義から生成し、実行は同じプロセスの REST ルートへ
 * 内部リクエストとして渡す（openApiTools）。アプリの組み立て（app.ts）は
 * このモジュールより上の層なので、全ルートを登録し終えた後にここへ渡す。
 */
export interface McpApp {
  /** 内部リクエストを REST ルートで処理する。 */
  fetch: (request: Request) => Response | Promise<Response>;
  /** 全ルートの OpenAPI 定義（JSON）。 */
  openApiDocument: () => unknown;
}

let registered: McpApp | undefined;

/** MCP ツールの呼び出し先アプリを登録する。 */
export function registerMcpApp(app: McpApp): void {
  registered = app;
}

/** 登録済みのアプリ。未登録は組み立ての不備として投げる。 */
export function registeredMcpApp(): McpApp {
  if (!registered) throw new Error("MCP の呼び出し先アプリが登録されていません");
  return registered;
}
