# スキル： API エンドポイントを追加する

新しい API を追加するときの手順。ルール自体は `AGENTS.md` と
`CODING_CONVENTIONS_BACKEND.md` が正であり、本スキルは手順だけを示す。

## 手順

1. **スキーマを定義する**（`packages/server/src/schemas/`）
   - ドメインごとのファイルに Zod スキーマを置き、全て
     `.openapi()` 名つきにする。命名は `{Entity}Schema` /
     `{Action}{Entity}RequestSchema`。
   - レスポンス型は `z.infer` で導出し、明示的に export する。
2. **ユースケースを作る**（`packages/server/src/usecases/`）
   - 1 ファイルに `createRoute` の定義（`operationId` は一意）と
     ハンドラをセットで置く。
   - DB が要る場合は冒頭で `requireDb()`、保存・取得は
     repositories 経由、共有ロジックは services 経由にする。
3. **ルートを登録する**（`packages/server/src/routes/`)
   - 該当ドメインのルートモジュールに `app.openapi(route, handler)`
     を追加する。登録以外のことは routes に書かない。
4. **MCP ツールは自動で増える**
   - MCP ツールは OpenAPI から自動生成される（`services/mcp/openApiTools.ts`）。
     ツール名は `operationId` の snake_case、実行は同じ REST ルートへの
     内部リクエストなので、ツールを手書きしない。
   - 読み取り／書き込みの分類は、呼び出す REST のメソッドとパスから
     API キーの判定（`apiKeyReadPostPaths`、`services/auth/authSession.ts`）と
     同じ規則で決まる。読み取り専用の `POST` エンドポイントを追加した場合は
     `apiKeyReadPostPaths` に足す。
   - MCP に出さない場合は `mcpExcludedOperations`（`openApiTools.ts`）に足し、
     理由を `docs/gaps.md` の G13 に記録する。
5. **クライアントを生成し直し、契約テストを揃える**
   - `bun run generate:api` で `packages/api-client` を生成し直す。
     画面からは生成した関数（`@etax/api-client`）で呼び、型を手書きしない。
   - `packages/server/test/mcpContract.test.ts`（除外リストの期待値）と
     `packages/server/test/mcpScope.test.ts`（読み書き分類）が通ることを確認する。
6. **検証する**
   - `bun run gate` を実行し、exit code で判定する。
