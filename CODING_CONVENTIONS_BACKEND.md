# コーディング規約（バックエンド）

`packages/server`（Hono 4 / Bun / TypeScript / Drizzle ORM / Zod OpenAPI / PostgreSQL 19）固有の規約。共通規約（`CODING_CONVENTIONS_COMMON.md`）と矛盾する場合は共通規約を正とする。

## 1. レイヤー構造と責務

```
src/
├── routes/        # ルート登録のみ（app.openapi(...) + export default app。業務ロジック禁止）
├── usecases/      # 1ファイル1ユースケース（createRoute 定義 + RouteHandler を組で export）
├── schemas/       # Zod スキーマ（全て .openapi() 名つき）と推論型（API 契約の単一の正）
├── gateways/      # 外部 API / ストレージ / メール / OCR 接続（他層から直接外部通信しない）
├── repositories/  # Drizzle クエリと所有者別設定ファイル I/O（テナント分離の強制点）
├── services/      # 複数 usecase で共有する業務ロジック（必ず services/<domain>/ 配下に配置）
├── lib/           # DB・設定・暗号化・テナント文脈・エラー分類・SSRF ガード等の共通基盤
└── index.ts       # エントリーポイント（ルート合成・ミドルウェア・集中エラー処理・起動/終了）
```

- **ファイル命名**: `camelCase`、1 ファイル 1 責務、主要エクスポート名をファイル名と揃える（例: `createInvoice.ts` → `createInvoiceRoute` / `createInvoiceHandler`）。
- **関数ベース設計**: `services/<domain>/` は plain function の named export + 引数による依存注入（DI コンテナ不使用）。クラスはデータ入れ物に使わず、内部状態と操作を束ねる場合または `extends Error` のみ使用する。
- **オブジェクト更新**: 既存オブジェクトの更新は Spread 演算子で差分のみ上書きする。

## 2. 外部 API 呼び出し（`gateways/`）

1. 公式 SDK があれば公式 SDK を使う（タイムアウト・再送はクライアント層で 1 回上書き）。
2. 公式 SDK がなく OpenAPI スキーマがあれば生成クライアントを検討する。
3. いずれも無い場合（または `docs/gaps.md` に理由を記録した例外）は `fetch` で呼び、タイムアウト指定＋応答を必ず Zod で検証する。ユーザー指定 URL には SSRF ガード（`lib/ssrfGuard.ts`）と `redirect: "error"` を適用する。

## 3. Zod スキーマ・Hono ルート・MCP

- **スキーマ命名**: エンティティ `{Entity}Schema`、リクエスト `{Action}{Entity}RequestSchema`、レスポンス `{Entity}Response` / `{Entity}ResponseSchema`、クエリ `{Action}{Entity}QuerySchema`、パス `{Entity}IdParamSchema` / `{Entity}YearParamSchema`、外部変換 `{Entity}WireSchema`。全スキーマに `.openapi()` を付ける。
- **ルート定義**: `createRoute` に `method`・`path`・`operationId`（一意）・`tags`・`summary`・`request`・`responses` を明記し、`RouteHandler<typeof route>` で型付けする。返却値はレスポンス型を明示して `c.json(response, status)` で返す。
- **OpenAPI / MCP 一致**: 素のルート登録は禁止（例外は `docs/gaps.md` G3）。API 追加時は `services/mcp/` と契約テストを同じ変更で揃える（`.agents/skills/add-api-endpoint/SKILL.md`）。

## 4. 認証・テナント分離・Drizzle

- **テナント文脈**: 認証ミドルウェアが解決したユーザー ID を `lib/tenantContext.ts` の `currentUserId()` から取得する（認証オフ運用では `DEFAULT_OWNER_ID`）。Hono context から直接取り出さない。
- **所有者分離の強制**: DB クエリは `repositories/` のみに置き、所有者フィルタを必ず適用する（usecase 側の手作業絞り込みに依存しない）。
- **DB 取得とスキーマ同期**: DB 必須処理は `requireDb()`（`lib/errors.ts`）、任意処理は `getDb()`（`lib/db.ts`）を使う。`repositories/schema.ts` を変更したら `lib/db.ts` の `applySchema`（DDL）とテストを同じ変更で必ず同期する。

## 5. エラー処理・ログ・環境変数・テスト

- **操作エラーとプログラムエラーの峻別**: 入力不備・認証失敗・競合・外部／DB 障害（操作エラー）は `BusinessError` または `HTTPException` として投げ、`src/index.ts` の `app.onError` で `{ error: string }`（`ErrorSchema`）へ集中変換する。各 usecase へ重複 `try-catch` を散らさない。
- **機密・PII の非露出**: SQL 文・バインド値・スタックトレース・メールアドレス平文・上流 LLM 応答本文をクライアント応答にもサーバーログにも出さない（DB 例外は `formatSafeDbError` を使う）。
- **環境変数**: `UPPER_SNAKE_CASE`、必須変数は起動時または使用時に明示検証して失敗させる。
- **テスト**: 実 PostgreSQL（`test/testDb.ts` の `createTestDb`）と実アプリ（`app.fetch`）で検証し、API/MCP 契約テストで網羅性を担保する。
