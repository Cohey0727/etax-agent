# コーディング規約（共通）

フロントエンド（`CODING_CONVENTIONS.md`）とバックエンド（`CODING_CONVENTIONS_BACKEND.md`）に共通する正本規約。個別規約と矛盾する場合は本書を正とする。設計の正は `docs/architecture.md`、未達項目は `docs/gaps.md` に記録する。

## 1. 全体原則

1. **規約ドリブン**: 機械判定できる規約は `tsconfig` / `eslint.config.ts` / `bun run gate` に落とし自動で判定する。規約変更は「規約文書 → 機械化 → コード」の順で揃え、未達は `docs/gaps.md` に記録する。
2. **Bun v1.4.5 + TypeScript 統一**: パッケージ管理（`bun install`）・スクリプト実行（`bun run`）・テスト（`bun test`）・整形（`bun fmt`）・型チェック（`bun check`）は Bun 標準で統一し、npm / npx / yarn 前提や素の JS スクリプトを新規に持ち込まない。例外（ESLint・Vite・OCR の Python ワーカー等）は `docs/gaps.md` に理由つきで記録する。
3. **検証は `bun run gate`**: format / lint / typecheck / build / test（CI と同一内容）の exit code で完了判定する。部分実行は代替にせず、未実行の検証を通ったと報告しない。

## 2. 構成と依存方向

- `packages/shared`: 決定的な税務計算コア・帳簿・様式（計算の正本。他パッケージに非依存）
- `packages/server`: API サーバー（Hono on Bun。OpenAPI / MCP 提供面。`server → shared`）
- `packages/web` / `packages/cli`: 利用面（計算の正本を持たず、`server` API または `shared` を利用）
- `packages/ocr`: 独立 OCR サービス（Bun HTTP サーバー＋Python ワーカー分離境界）
- `packages/native-android` / `packages/native`: モバイルシェル（別ツールチェーン。`native` は撤去予定）
- 運用スクリプトは `scripts/`（TypeScript）、手順書は `.agents/skills/`、設計文書は `docs/`、パッケージ固有ルールは各 `AGENTS.md` に置く（全体ルールはルート `AGENTS.md` に残す）。

## 3. 安全性・信頼性の原則（OSS ベストプラクティス統合）

税務計算・電子申告を扱う本リポジトリ向けに、主要 OSS 規約から適合する原則を厳選して取り込む。

- **採用元**: **TigerStyle**（`tigerbeetle/tigerbeetle`、安全性・境界アサーション・上限明示・単位命名）、**Google TypeScript Style Guide**（厳密型・`===`・`Error` のみ `throw`・`try` 最小化）、**typescript-eslint `strictTypeChecked`**（型情報付き静的解析・厳格 `tsconfig`）、**Node.js Best Practices**（操作/プログラムエラー分離・実体テスト）。
- **不採用（本リポと不整合）**: TigerStyle の `snake_case`・静的メモリ割当、Bulletproof React の `kebab-case`・`features/` 構成（既存の Atomic Design + `PascalCase` と衝突）。

1. **優先順位は「安全性 > 性能 > 開発体験」**: 計算の正確性・テナント分離・データ整合性を損なう最適化や省略を行わない。
2. **正負双方の境界検証**: 計算コアや外部境界では期待条件だけでなく異常条件（`NaN`/`Infinity`・負値・範囲外の比率や対象年・未定義キー）を本番でも検証し、黙って誤計算せず説明可能な例外で止める。
3. **すべてに上限を設ける（Bound Everything）**: 外部入力サイズ・件数・並行数・キュー長・キャッシュ・ループ／再帰回数には必ず名前付きの上限定数を置く。無制限の成長や無制限再帰を禁止する。
4. **操作エラーとプログラムエラーを分ける**: 入力不備や外部/DB 障害（操作エラー）は回復・説明可能な例外で扱い、到達不能分岐や不変条件違反（プログラムエラー）は隠蔽せず即座に失敗させる。
5. **単位を名前に明示する**: ミリ秒・バイト数・割合・千円単位など曖昧になり得る識別子には `*_MS` / `*_BYTES` / `*_PERCENT` / `*Thousands` のように単位を含める。

## 4. 共通の TypeScript・コード品質規約

- **型安全**: `strict`・`noFallthroughCasesInSwitch`・`noImplicitOverride` 前提（`shared`/`cli`/`ocr`/`scripts` は `noUncheckedIndexedAccess` も有効）。`any` 禁止（必要時は `unknown`）。二重型アサーション（`as unknown as T`）は原則禁止し、境界で Zod 検証する。
- **import / export**: 型のみでも `import type` は使わない。原則 named export とし、default export の例外は Hono ルート（`routes/*.ts`）、サーバー入口（`packages/server/src/index.ts`）、スタイル（`*.css.ts`）、ツール設定ファイルのみ。
- **値と分岐**: 計算・比較できる数値に `string` 型を使わない（全面禁止）。比較は厳密等価（`===` / `!==`）かつ enum 型に対して行い、判別共用体・enum の `switch` は全ケースを網羅する。
- **例外・非同期**: `throw` は `Error` インスタンスのみ、再 throw 時は `{ cause }` 必須、`try` は最小範囲に絞る。浮遊 Promise を作らない（`await` / `return` / `.catch()`、意図的非待機は `void`＋内部捕捉）。`eval`・`new Function`・暗黙 `eval` 禁止、`parseInt` は基数明示。
- **簡潔さ・命名**: 中身のないラッパー関数（引数の素通し、1 プロパティ抽出のみ、`undefined` 返却と即 throw の分離等）を作らない。`UPPER_SNAKE_CASE` はモジュールスコープのプリミティブ定数・環境変数のみ（オブジェクト・関数内は `camelCase`）。コメントはコードで表せない制約・理由のみ書き、Issue/PR 番号や変更来歴を書かない。

## 5. テスト・OpenAPI / MCP 規約

- **実体テスト主義**: モックに対してテストしない。計算は実コア、DB は実 PostgreSQL（テスト専用 DB＋本番同一 DDL）で検証し、モックは外部境界（gateway）に限定する。計算コアには敵対的入力 sweep を置く。
- **単一の契約**: API 契約の正はサーバーの Zod スキーマ（全 `.openapi()` 名つき）。フロント型と MCP ツールは OpenAPI から導出し、全 API を MCP でも提供する（除外・未達は `docs/gaps.md` に明示）。

## 6. 機械化・段階導入の状態

| 項目                                                                                                                                                                                                                                                                                                                                                                                                          | 現在の扱い             | 完了条件                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------------ |
| `bun fmt --check`                                                                                                                                                                                                                                                                                                                                                                                             | error（gate で判定）   | —                                    |
| `noUncheckedIndexedAccess`（`server` / `web`）                                                                                                                                                                                                                                                                                                                                                                | 未有効（G25）          | 既存箇所の境界チェック追加後に有効化 |
| `noUncheckedIndexedAccess`（`shared`/`cli`/`ocr`/`scripts`）・`noFallthroughCasesInSwitch`・`noImplicitOverride`                                                                                                                                                                                                                                                                                              | error（機械化済み）    | —                                    |
| 型情報付き安全ルール 8 種（`no-floating-promises` / `no-misused-promises` / `await-thenable` / `only-throw-error` / `switch-exhaustiveness-check` / `no-implied-eval` / `no-for-in-array` / `prefer-promise-reject-errors`、`src/` 対象）                                                                                                                                                                     | error（機械化済み）    | —                                    |
| 言語安全・規約ルール（`eqeqeq` / `no-eval` / `no-new-func` / `radix` / `array-callback-return` / `no-promise-executor-return` / `no-explicit-any` / `consistent-type-imports` / `preserve-caught-error` / `no-useless-assignment` / `react-hooks/immutability` / `react-hooks/set-state-in-effect` / `max-lines` 300 / `no-restricted-imports` / `local/no-default-export` / `local/no-year-literal-branch`） | error（機械化済み）    | —                                    |
| TypeScript 6 系 / ESLint 9 系固定                                                                                                                                                                                                                                                                                                                                                                             | 固定（`docs/gaps.md`） | プラグイン対応後に移行               |
