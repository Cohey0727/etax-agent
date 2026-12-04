# リポジトリルール

- **数字の計算の正本は本リポジトリの TypeScript 実装（`packages/shared`）**。計算の追加・修正はここに対して行い、外部の旧実装を正として参照しない。
- **旧仕様・旧実装に関するドキュメントやコメントを書かない**。過去の実装との対応関係、移植元、レガシーへの言及も含む。経緯ではなく、現在の仕様そのものを記述する。
- **特定の端末・開発環境に固有のメタ情報を入れない**。ローカルパス、ホスト名、マシン構成、個人の環境設定などをコード・コメント・ドキュメントに書かない。

## 全体ルール

- **ツールチェーンは Bun + TypeScript のみ、Bun は v1.4.5 に統一**。パッケージ管理とスクリプト実行は Bun、テストは `bun test`、整形は `bun fmt`、型チェックは `bun check` とし、リポジトリ内のスクリプトは TypeScript で書く。npm / npx / yarn 前提の手順や、素の JavaScript の設定・スクリプトを新規に持ち込まない。Bun 標準で代替できない例外（ESLint 等）は `docs/gaps.md` に理由つきで記録する。
- **検証は `bun run gate` で判定する**（format / lint / typecheck / build / test、CI と同一内容）。部分実行は代替にならない。実行していない検証を「通った」と報告しない。
- **規約が正**。コーディング規約は `CODING_CONVENTIONS_COMMON.md`（共通）＋ `CODING_CONVENTIONS.md`（フロント）＋ `CODING_CONVENTIONS_BACKEND.md`（バックエンド）。設計の正は `docs/architecture.md`、未達項目は `docs/gaps.md` に台帳化する。規約と実態が食い違う場合は、台帳への記録なしに放置しない。
- **ルールと手順を分ける**。このファイルと規約文書には「常時従うルール」だけを置く。具体的な作業手順は `.agents/skills/` のスキルに置き、必要なときだけ読む。
- **全 API = OpenAPI = MCP**。新しい API は OpenAPI（Zod スキーマ）に定義し、MCP でも提供する。除外は最小限にし、`docs/gaps.md` に理由を明示する。
- **テストはモックに対して行わない**。実計算コア・実 DB で検証する（詳細は共通規約のテスト規約）。
- コミットは 1 論理変更 1 コミットに分け、日本語の conventional commits で書く。

## AI コントリビューション方針

- 作業前に、対象パッケージの `AGENTS.md` と該当する規約を確認する。
- 実行していないチェックを通ったと言わない。失敗した検証は失敗として報告する。
- エージェント自身の設定ファイル（`.claude/` 等、リポジトリで管理対象にしていないもの）をコミットしない。
- 対応していない機能を、対応済みのように見せない。未達は `docs/gaps.md` に記録する。

## 索引

パッケージ固有のルール（全体ルールは本ファイルにも残す）：

- `packages/shared/AGENTS.md` — 計算コアの決定論・年度パラメータ・敵対的入力
- `packages/server/AGENTS.md` — レイヤー責務・OpenAPI/MCP・実 DB テスト
- `packages/web/AGENTS.md` — Atomic Design・state・API 型の出所
- `packages/ocr/AGENTS.md` — 独立 OCR サービス・Python ワーカー分離境界

手順（スキル）：

| スキル                                            | 用途                           |
| ------------------------------------------------- | ------------------------------ |
| `.agents/skills/add-api-endpoint/SKILL.md`        | API エンドポイントの追加手順   |
| `.agents/skills/add-tax-year-parameters/SKILL.md` | 年度別税務パラメータの追加手順 |
