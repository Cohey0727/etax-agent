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
4. **MCP 側と権限分類を揃える**
   - 設計の正は OpenAPI からの自動生成だが、自動生成が入るまで
     （`docs/gaps.md` の G1）は `packages/server/src/services/mcp/`
     に対応ツールを同じ変更で追加し、名前・引数・結果が REST と
     一致することを確認する。
   - `packages/server/src/services/mcp/mcpAccess.ts` に新しいツールの
     読み取り／書き込み分類（`mcpReadTools` / `mcpWriteTools`）を
     追加する。読み取り専用の `POST` エンドポイントを追加した場合は、
     `packages/server/src/usecases/authSession.ts` の
     `apiKeyReadPostPaths` も合わせて更新する。
   - 除外する場合は理由を `docs/gaps.md` に記録する。
5. **クライアントを生成し直し、契約テストを揃える**
   - `bun run generate:api` で `packages/api-client` を生成し直す。
     画面からは生成した関数（`@etax/api-client`）で呼び、型を手書きしない。
   - `packages/server/test/mcpContract.test.ts`（対応表・除外リスト）と
     `packages/server/test/mcpScope.test.ts`（読み書き分類）に
     新しいエンドポイント／ツールが含まれ、契約テストが通ることを確認する。
6. **検証する**
   - `bun run gate` を実行し、exit code で判定する。
