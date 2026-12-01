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
4. **MCP 側を揃える**
   - 設計の正は OpenAPI からの自動生成だが、自動生成が入るまで
     （`docs/gaps.md` の G1）は `packages/server/src/services/mcp/`
     に対応ツールを同じ変更で追加し、名前・引数・結果が REST と
     一致することを確認する。
   - 除外する場合は理由を `docs/gaps.md` に記録する。
5. **契約テストを揃える**
   - OpenAPI のオペレーション数と MCP ツール一覧の対応を検証する
     契約テスト（`packages/server/test/mcpCoverage.test.ts` 等）に
     新しいエンドポイントが含まれることを確認する。
6. **検証する**
   - `bun run gate` を実行し、exit code で判定する。
