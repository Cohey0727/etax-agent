# コーディング規約（共通）

フロントエンド（`CODING_CONVENTIONS.md`）とバックエンド
（`CODING_CONVENTIONS_BACKEND.md`）に共通する規約。
個別の規約と矛盾する場合は、本書を正とする。
設計の理由は `docs/architecture.md`、未達項目は `docs/gaps.md` を参照。

## 全体原則

1. **規約ドリブン**：規約文書が正であり、機械判定できる規約は
   ツール設定（`eslint.config.ts`、`bun run gate`）に落として
   自動で判定する。prose だけで終わらせない。
2. **すべて Bun で統一する**：ツールチェーンは Bun + TypeScript のみ
   とし、Bun のバージョンは **v1.4.5** に統一する
   （`package.json` の `packageManager` / `engines` と CI で固定）。
   パッケージマネージャとスクリプト実行は Bun のみで、npm / npx /
   yarn 前提の手順を規約・ドキュメント・CI に持ち込まない。
   リポジトリ内のスクリプトは TypeScript で書き、Bun で実行する。
   ツールの設定ファイルも可能な限り TypeScript 形式にする。
   **Bun 標準の機能がある領域は Bun 標準で統一する**：

   | 領域                             | 採用                                                                     |
   | -------------------------------- | ------------------------------------------------------------------------ |
   | パッケージ管理                   | Bun（`bun install`）                                                     |
   | スクリプト実行                   | Bun（`bun run` / `bun <file>.ts`）                                       |
   | テストランナー                   | `bun test`                                                               |
   | フォーマッタ                     | `bun fmt`（整形設定は `package.json` の `prettier` キーを読む）          |
   | 型チェック                       | `bun check`                                                              |
   | 例外：Lint                       | ESLint（Bun 標準に等価物がないため。共有設定で機械化する）               |
   | 例外：web のビルド／開発サーバー | Vite（プラグイン機構とブラウザ向け配信が必要で、Bun 標準の範囲外のため） |

   上記以外の例外は `docs/gaps.md` に理由つきで記録する。

3. **検証は gate で判定する**：作業の完了判定は `bun run gate`
   （format / lint / typecheck / build / test、CI と同一内容）の exit code で
   行う。部分実行は代替にならない。実行していない検証を
   「通った」と報告しない。
4. **未対応を対応済みと見せない**：規約・設計への未達は
   `docs/gaps.md` に正直に記録する。

## フォルダ構成規約

リポジトリルート：

| パス                     | 役割                                                          |
| ------------------------ | ------------------------------------------------------------- |
| `packages/`              | 機能パッケージ群（下記）                                      |
| `docs/`                  | 設計・運用のドキュメント（設計思想は `docs/architecture.md`） |
| `scripts/`               | リポジトリ運用スクリプト（TypeScript、Bun で実行）            |
| `.agents/skills/`        | エージェント向け手順書（スキル）。ルールは置かない            |
| `.github/workflows/`     | CI 定義（gate と同一内容を実行する）                          |
| `eslint.config.ts`       | 共有 ESLint flat config（正本）                               |
| `AGENTS.md`              | エージェント向けルールと索引（全体）                          |
| `CODING_CONVENTIONS*.md` | コーディング規約（本書＋FE＋BE）                              |

パッケージ構成：

| パッケージ                | 役割                                                        |
| ------------------------- | ----------------------------------------------------------- |
| `packages/shared`         | 決定的な計算コア（税計算・帳簿・様式）。数字の計算の正本    |
| `packages/server`         | API サーバー（Hono on Bun）。OpenAPI と MCP の提供面        |
| `packages/web`            | Web 画面（React）。API の利用者であり、計算の正本を持たない |
| `packages/cli`            | コマンドラインの操作面                                      |
| `packages/ocr`            | 独立 OCR サービス（Bun HTTP サーバー＋Python PaddleOCR ワーカー） |
| `packages/native-android` | Android の薄い WebView シェル（Kotlin）                     |
| `packages/native`         | React Native シェル（別ツールチェーン、撤去予定）           |

- 依存方向は `web / cli → server の API`、`server → shared` を基本とし、
  `shared` は他パッケージに依存しない。
- パッケージ固有のルールは各パッケージの `AGENTS.md` に置き、
  全体ルールはルートの `AGENTS.md` にも必ず残す
  （パッケージ側のファイルだけに全体ルールを書かない）。

## 共通の TypeScript 規約

詳細は FE / BE 各規約の TypeScript 規約に従う。共通の要点：

- strict 前提。`any` は使用禁止（どうしても必要な場合は `unknown`）。
- 型のみの場合でも `import type` は使用しない。
- 数値として計算できる値に `string` 型を使わない（全面禁止）。
  境界（API・DB・ファイル）で Zod 等により数値へ寄せる。
- `string` 型の値の比較で分岐しない。比較は enum 型の値に対して行う。
- named export を使用する（default export は使用しない。
  スタイルファイルの export は FE 規約の定めに従う）。
  例外は次の 3 形態のみで、いずれも受け手の仕組みが default export を
  要求するために限る：ルートモジュールの `export default app`
  （Hono のアプリ合成）、サーバー入口（`packages/server/src/index.ts`）
  の Bun 起動形式、ツール設定ファイル（ESLint / Vite 等）。
  この禁止は ESLint のローカルルールで機械化されている（例外形態は
  設定側の対象外指定で表現する）。
- 中身のないラッパー関数を作らない。

## テスト規約（共通）

- **テストはモックに対して行わない。** 実実装に対してテストする：
  計算は実計算コア、DB アクセスは実 PostgreSQL
  （テスト専用 DB、本番と同じ DDL）で検証する。
- モックで置き換えてよいのは外部サービスとの境界（gateway 層）に
  限る。計算・保存の本体をモック化しない。
- 税計算コアには敵対的入力の sweep を置く：境界値・不正な
  日付／金額／年度パラメータで、黙って誤計算せず説明可能な
  エラーになることを検証する。
- テストは `bun test` で実行し、gate に含める。

## OpenAPI / MCP の規約（要約）

詳細は `docs/architecture.md`。

- 契約の単一の正はサーバーの Zod スキーマ（全て `.openapi()` 名つき）。
- フロントのクライアント型は OpenAPI から生成する。
  ワイヤ型の手書き二重定義は新規に追加しない。
- すべての API は MCP でも提供し、MCP ツールは OpenAPI 定義から
  自動生成する。手作業で MCP ツールを書き足さない。
- 除外と未達は `docs/gaps.md` に明示する。

## 段階導入の状態

機械化の導入途中の項目。状態が変わったら本表と `docs/gaps.md` を
同じ変更で更新する。

| 項目                                                               | 現在の扱い                            | error 化／完了の条件                        |
| ------------------------------------------------------------------ | ------------------------------------- | ------------------------------------------- |
| `bun fmt`（format check）                                          | gate で警告扱い（対象ファイルが多数） | 専用の整形変更で全量を整形してから error 化 |
| `react-hooks/set-state-in-effect`                                  | warn                                  | 対象コンポーネントの設計是正後に error 化   |
| `@typescript-eslint/no-explicit-any`                               | error（機械化済み、2026-12-05）       | —                                           |
| `@typescript-eslint/consistent-type-imports`（import type 不使用） | error（機械化済み、2026-12-05）       | —                                           |
| `react-hooks/immutability`                                         | error（機械化済み、2026-12-05）       | —                                           |
| `preserve-caught-error` / `no-useless-assignment`                  | error（機械化済み、2026-12-05）       | —                                           |
| TypeScript の版                                                    | 6 系に固定                            | typescript-eslint が 7 系に対応したら再移行 |
| ESLint の版                                                        | 9 系に固定                            | 利用プラグインが 10 系に対応したら再移行    |
| コンポーネント 300 行制限（`max-lines`）                           | error（機械化済み、2026-12-02）       | —                                           |
| フォルダ経由 import 制限（`no-restricted-imports`）                | error（機械化済み、2026-12-02）       | —                                           |
| 年度リテラル分岐の禁止（ローカルルール）                           | error（機械化済み、2026-12-02）       | —                                           |
| default export 禁止（ローカルルール）                              | error（機械化済み、2026-12-02）       | —                                           |

## 規約の変更手続き

- 規約を変えるときは「規約文書 → 機械化（設定・gate）→ コード」の
  順に同じ変更（または連続した変更）で揃える。
- 規約と実態が食い違う状態を放置しない。揃えられない場合は
  `docs/gaps.md` に理由と状態を記録する。
