# packages/server — API サーバー

全体ルールはルートの `AGENTS.md` にもある。本ファイルはサーバー固有のルール。
詳細なコーディング規約は `CODING_CONVENTIONS_BACKEND.md`。

## レイヤー責務

- `routes/` はルートの登録のみ。ビジネスロジックを書かない。
- `usecases/` は 1 ファイル 1 ユースケース（`createRoute` の定義＋ハンドラ）。
- `schemas/` の Zod スキーマは全て `.openapi()` 名つきとし、
  `{Entity}Schema` / `{Action}{Entity}RequestSchema` の命名に従う。
  ここが API 契約の単一の正である。
- `gateways/` は外部サービスとの境界。外部 API の呼び出しを
  他の層に直接書かない。
- `repositories/` は Drizzle によるデータアクセス。所有者
  （テナント）の絞り込みを必ずここで行う。
- `services/<domain>/` は複数 usecase で共有する業務ロジック。
  依存は引数で渡す。
- DB は usecase で `requireDb()`（`lib/errors`）により取得し、
  ユーザー文脈は `lib/tenantContext` から得る。

## OpenAPI / MCP

- 新しい API は `createRoute` で定義し、OpenAPI に載せる。
  素のルート登録はしない（既存の除外は `docs/gaps.md` の G3）。
- すべての API は MCP でも提供する。MCP ツールは OpenAPI から自動生成する
  （`services/mcp/openApiTools.ts`）ので、API を足せばツールも増える。
  手書きしてよいのは OpenAPI に対応するオペレーションが無い MCP 専用ツール
  （帳簿DBを読む集計・計算・出力と補助、`upload_file`）だけで、
  契約テスト（`test/mcpContract.test.ts`）の専用リストに固定する。
  MCP に出さないオペレーションは除外リストに理由つきで足し、
  `docs/gaps.md` の G13 に記録する（手順は `.agents/skills/add-api-endpoint/`）。
- MCP の接続は API と同じ認証・テナント分離を継承する。
  他テナントのデータが見える経路を作らない。

## テスト

- テストは実 PostgreSQL（テスト専用 DB）に対して行う。
  用意は `test/testDb.ts` の `createTestDb` を使う。
- モックで置き換えるのは外部サービスとの境界（gateway）だけにし、
  計算・保存の本体をモック化しない。
- API と MCP の同一性は契約テスト（`test/mcpCoverage.test.ts` 等）
  で担保する。エンドポイントを足したら契約テストも同じ変更で揃える。
