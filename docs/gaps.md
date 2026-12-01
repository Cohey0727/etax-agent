# gaps 台帳（規約・設計への未達）

規約（`CODING_CONVENTIONS*.md`）と設計（`docs/architecture.md`）に
対して、現行実装が未達の項目を正直に記録する台帳。
未達を「対応済み」と見せないためのものであり、解消したら
この台帳から消すのではなく、解消した変更とともに項目を閉じる。

## 契約・生成まわり

### G1. MCP ツールが手書きで、OpenAPI から自動生成されていない

- 状態： MCP ツール 86 件が `packages/server/src/services/mcp/`
  （13 ファイル）で手書き定義されている。ツール名・説明・入力
  スキーマが REST の `createRoute` / Zod スキーマと独立に管理され、
  ツール名の体系も `operationId` と異なる。
- 現在の担保： 契約テスト（`packages/server/test/mcpCoverage.test.ts`
  等）が OpenAPI の全オペレーションと MCP ツール一覧の対応を
  検証し、手作業の 1:1 維持を確認している。
- 解消条件： OpenAPI 定義から MCP ツールを自動生成する仕組みを
  導入し、手書き定義を置き換える（専用の変更で行う）。

### G2. フロントのクライアント型が手書きで、OpenAPI から生成されていない

- 状態： ワイヤ型は `packages/shared/src/apiWire.ts`（手書きの
  interface 群）が正本になっており、サーバーはこれを参照しない
  ため、Zod スキーマと乖離しても型エラーにならない。
- 解消条件： OpenAPI からの型生成を導入し、`apiWire.ts` を
  生成物へ置き換える（生成ツールの選定を含む専用の変更で行う）。

### G3. OpenAPI 対象外の素ルートがある

- 状態と理由：
  - OAuth の開始／コールバック（`routes/auth.ts`）：ブラウザ
    リダイレクトのフローであり、JSON の契約として表現しない。
  - ファイル実体の PUT（`routes/files.ts`）：バイナリ実体の
    アップロードであり、署名付き URL の受け口。
  - `/mcp`（`routes/mcp.ts`）：JSON-RPC プロトコル自体の受け口
    （ツール定義の正は G1 の解消後は OpenAPI になる）。
- 扱い： 上記は明示的な除外として記録する。新規の素ルートは
  原則追加しない。

### G4. OpenAPI の閲覧 UI がない

- 状態： 公開は `GET /openapi.json` のみ。Swagger UI 等の
  閲覧 UI は未搭載。

### G5. MCP の権限境界が「起動時スコープ必須」になっていない

- 状態： MCP は API キー認証とテナント分離を API と共有して
  いるが、接続開始時に操作範囲（対象・読み書き）を必須指定
  させる設計にはなっていない。読み取り専用スコープの分離もない。
- 解消条件： `docs/architecture.md` の「MCP の権限境界」に
  沿ったスコープ指定を必須化する。

## 機械化の段階導入

### G6. bun fmt の全量整形が未実施

- 状態： format check は gate で警告扱い。`bun fmt --check` の
  対象は 348 ファイル（2026-12-02 実測）。
- 補足： フォーマッタは `bun fmt` に移行済み。Prettier 本体の
  依存は外し、整形設定（`package.json` の `prettier` キーと
  `.prettierignore`）は `bun fmt` が読む形で残している。
  移行時に、整形済みファイルの判定が移行前後で変わらないことを
  確認した。
- 解消条件： 専用の整形変更で全量を整形し、gate を error 化する。

### G7. ESLint の warn ルール（既存違反）

2026-12-02 実測の件数。解消は対象ルールごとの専用の変更で行い、
解消後に error 化する（共通規約「段階導入の状態」）。

| ルール                                       | 件数 | 内容                                       |
| -------------------------------------------- | ---- | ------------------------------------------ |
| `@typescript-eslint/consistent-type-imports` | 62   | `import type` の既存使用                   |
| `react-hooks/set-state-in-effect`            | 13   | effect 内の同期 setState（設計是正が必要） |
| `no-useless-assignment`                      | 6    | 使われない代入                             |
| `@typescript-eslint/no-explicit-any`         | 4    | `any` の既存使用                           |
| `preserve-caught-error`                      | 3    | cause なしの再 throw                       |
| `react-hooks/immutability`                   | 3    | レンダー中の不変性違反                     |

### G8. default export 禁止が機械化されていない

- 状態： 規約は prose のみ。ESLint のルール化
  （import 系プラグインの導入判断を含む）は未実施。

## ツールチェーンの例外（すべて Bun で統一、への例外）

| 項目                                          | 理由                                                                                                                                                                                                                                |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint は ESLint                                | Bun 標準に Lint の等価物がないため。共有 flat config（`eslint.config.ts`）で機械化する                                                                                                                                              |
| web のビルド／開発サーバーは Vite             | プラグイン機構（vanilla-extract・React）とブラウザ向け配信が必要で、Bun 標準の範囲外のため                                                                                                                                          |
| TypeScript は 6 系に固定                      | typescript-eslint が TypeScript 7 系に未対応（7.0.2 では lint が起動しない）。型チェック（`bun check`）の結果が同一であることを確認済み。対応後に再移行する。`typescript` パッケージ自体は typescript-eslint の peer として保持する |
| ESLint は 9 系に固定                          | 利用プラグイン（eslint-plugin-react 等）が ESLint 10 系に未対応。対応後に再移行する                                                                                                                                                 |
| `scripts/provision-garage.sh`                 | 既存のシェルスクリプト。TypeScript 化は今後の変更で行う                                                                                                                                                                             |
| `packages/web/public/sw.js`                   | Service Worker の静的アセット（素の JavaScript）。配信形態上そのまま置いている                                                                                                                                                      |
| `packages/native` / `packages/native-android` | 別ツールチェーン（React Native / Kotlin・Gradle）。native は撤去予定                                                                                                                                                                |

## テスト・CI

### G9. 環境依存で失敗する既存テスト（5 件＋間欠 1 件）

2026-12-02 実測（今回の規約変更前でも同一に失敗することを確認済み）：

- PDF 生成テスト 4 件（`businessStart.test.ts` の様式 PDF 2 件、
  `mcpCoverage.test.ts` の様式・請求書 PDF を含む 2 件）：
  様式 PDF と日本語フォントが `packages/server/data` に無い
  開発環境では生成に失敗する。実運用の data が揃う環境では
  通る前提のテスト。
- `outboundSafety.test.ts` 1 件：外部ホスト名の DNS 解決結果に
  依存し、ネットワークが仲介される環境では想定どおりにならない。
- `authRateLimit.test.ts` 1 件：多数の HTTP 試行を行うため
  実行環境の負荷が高いと 5 秒のタイムアウトで間欠的に失敗する
  （負荷のない全実行では通過することを確認済み）。

### G10. changesets / ADR が未導入

- 状態： リリースノートの台帳（changesets 等）と ADR の置き場は
  まだない。年度パラメータ変更のような小さな変更の履歴は
  コミットログのみ。
- 解消条件： 運用が定まった段階で置き場と発動条件を規約化する。

### G11. エージェントの振る舞いの eval がない

- 状態： 製品側のテスト（契約テスト・計算テスト）はあるが、
  「エージェントがタスクを正しく完了したか」を採点する
  ゴールデンタスク集は未整備。
