# eTaxAgent — 確定申告 準備ツール（Webアプリ版）

freee のような会計ソフトの「集計と計算」部分を、決定的な計算モジュールと
LLMエージェントで再構成した、個人事業主向けの確定申告**準備**ツールです。
**数字の計算の正本は本リポジトリの TypeScript 実装（`packages/shared`）です。**

- 銀行・カード明細CSVを取り込み（**列の対応付けはAIが自動判定**）、事業所得 / 不動産所得に振り分けて集計（税込経理）
- 青色申告特別控除（不動産 → 事業の順に、各区分の限度額の範囲で）を計算
- 消費税を 本則課税 / 簡易課税（第5種・みなし仕入率50%）/ 2割特例・3割特例 で比較
- 修正申告用に「申告済み vs 修正後」の差分を出力
- 対話型エージェント（LLM）がツール呼び出しで上記を orchestrate

**金額の計算はすべて決定的な関数（`packages/shared`）で行います。
LLM は会話・CSVマッピングの判定・ツールの選択だけを担当し、数字は作りません。**

## 用語について

ドメイン用語（取引・勘定科目・課税売上・修正申告／更正の請求など）の
正本は [UBIQUITOUS_LANGUAGE.md](UBIQUITOUS_LANGUAGE.md) です。
コード・画面・文書の用語は同書に従い、レビュー基準も同書にあります。

## 数字の責任範囲

計算モジュール（`packages/shared` の TypeScript 実装が正本。修正パイプライン
`computeCorrectedFigures` を含め、計算はすべて TS 側で完結します）が
責任を持つのは、次の5点です。

1. **事業／不動産への所得の切り分け**（税込経理）
2. **青色申告特別控除**：不動産 → 事業の順に適用する。各区分の控除額は
   その区分の所得金額を上限とし、限度額は事業所得65万円、不動産所得は
   事業的規模なら55万円／65万円、それ以外は10万円（国税庁 No.2072）
3. **消費税の比較**：本則課税／簡易課税／小規模事業者の特例（2026年分まで2割特例、2027年分は3割特例）の3方式について、
   納付税額を並べて算出
4. **修正申告の差分**：「申告済み vs 修正後」の項目別差分と税額の増減。
   修正後の数値は、取引データから 1→2→3 のパイプラインで計算することも、
   JSONで直接渡すこともできる

5. **所得税額の計算**：所得控除・税額控除を反映し、基準所得税額 →
   復興特別所得税（基準所得税額 × 2.1%）→ 外国税額控除の順で算出する

対応年分：税務パラメータ・計算コアは **2023〜2027年分**（2027年分は3割特例等に対応）、所得税 XTX 出力は **2023〜2026年分**、同梱の公式 XSD 検証は **2023〜2025年分** に対応しています。

範囲外のもの：簡易課税・2割特例・3割特例の**適用可否の判定**（基準期間の
課税売上・届出の有無・インボイス登録の経緯など）は計算には含めません。

## 技術スタック

| 層                      | 技術                                                    |
| ----------------------- | ------------------------------------------------------- |
| ランタイム / パッケージ | Bun 1.4.5（workspaces モノレポ）                        |
| バックエンド            | TypeScript + Hono（port 3001）                          |
| DB                      | PostgreSQL 19 + Drizzle ORM（node-postgres ドライバ）   |
| フロントエンド          | TypeScript + React + Vite（port 5173）+ vanilla-extract |

※ Next.js は使用していません。

### フロントエンドのコーディング規約

`packages/web` は、リポジトリ直下の [CODING_CONVENTIONS.md](./CODING_CONVENTIONS.md)
（フロントエンド規約）に従います。要点:

- Atomic Design を「ドメインを含むか」で分類（atoms / molecules はドメインなし、
  organisms はドメイン別フォルダ、templates、pages）
- コンポーネントは1フォルダ1コンポーネント（`Component.tsx` / `Component.css.ts` /
  `index.ts`）、named export のみ、フォルダ経由でのみ import
- フレックスレイアウトは `Row` / `Col` atoms + `gap`（生の `display: flex`・兄弟 margin 禁止）
- 列挙可能な分岐はトップレベルの対応表（コンポーネント参照）で書き、比較は enum 型の値だけ
- 数値は常に `number` で持ち、文字列化は表示直前（JSX 内）だけ
- state を props から effect で同期しない

画面切替は `AppView` enum + 対応表（`components/pages/AppPage`）で実施します。
API の呼び出しは OpenAPI から生成した `@etax/api-client`（`src/utils/api/` に集約）、確認ダイアログ等は `Modal` molecule、
読み込み表示は共通 atoms の `LoadingCircle` を使用します。

### バックエンドのコーディング規約

`packages/server` は、リポジトリ直下の [CODING_CONVENTIONS_BACKEND.md](./CODING_CONVENTIONS_BACKEND.md)
（バックエンド規約）に従います。要点:

- レイヤー構成: `routes/`（登録のみ）/ `usecases/`（ルート定義＋ハンドラ、1ファイル1ユースケース）/
  `schemas/`（Zod + `.openapi()` 名）/ `gateways/`（外部API接続はここだけ）/
  `repositories/`（Drizzle データアクセス）/ `services/<ドメイン>/`（共有業務ロジック）/ `lib/`（共通インスタンス・設定）
- ルートは `@hono/zod-openapi` の `createRoute` + `RouteHandler` で定義し、入力は Zod で検証する
- エラーは `HTTPException` / `BusinessError` で投げ、レスポンスは `{ error: string }` 形式に統一する
- 数値は常に `number`（文字列で届く値は受け取り時に変換）、`any` 禁止、`import type` は使わない

本プロジェクトでの運用方針: ORM は **Drizzle ORM** を使用する。外部 LLM 接続は、
CSV マッピング・領収書抽出向けの `gateways/llmGateway.ts`（raw fetch + Zod 検証）と、
対話エージェント向けの `gateways/agentModelGateway.ts`（Vercel AI SDK）の2系統を使う。
全エンドポイントの入出力は `createRoute` に宣言し、ボディ検証も OpenAPI の定義で行う。
DB 未設定の 503 を入力検証の 400 より先に返すエンドポイントは、ルートに
`requireDbFirst` ミドルウェアを付ける。

## 構成

```
packages/
  shared/   計算エンジンと共通型（34モジュール）。サーバー・CLI・画面が共用
    src/taxcalc.ts / taxParameters.ts / deductions.ts   所得集計・青色申告特別控除・消費税3方式・所得税・年度別パラメータ
    src/xtx.ts / xtxShohi*.ts / balanceSheet.ts         所得税・消費税 XTX 生成・貸借対照表・残高試算表・減価償却・農業所得
    src/ledger.ts / invoices.ts / cashFlow.ts           帳簿・請求書・資金繰り
    test/            bun test
  server/   Hono API（CODING_CONVENTIONS_BACKEND.md のレイヤー構成）
    src/index.ts     エントリーポイント（ルート合成・CORS・セキュリティヘッダ・エラー形式統一）
    src/routes/      ルート登録のみ（health / calc / transactions / imports / invoices /
                     cash-flow / agent / auth / billing / classify / etax / receipts /
                     files / settings / taxpayer / business-start / filing系 /
                     fixed-assets / freee / mcp）
    src/usecases/    ルート定義＋ハンドラ（1ファイル1ユースケース、109 オペレーション）
    src/schemas/     Zod スキーマ（.openapi 名つき。エラー形式は `{ error }`）
    src/gateways/    llmGateway / agentModelGateway / systemOneGateway / ocrGateway / storageGateway / stripeGateway / mailGateway 等
    src/repositories/ Drizzle スキーマとデータアクセス（取引・取込・証憑・固定資産・請求書・認証・課金・知識ベース等）
    src/services/    csvImport / agent / mcp / etax / pdf / classification / invoices / receipts / knowledge / auth / transactions 等
    src/lib/         DB遅延初期化と起動時 DDL・設定・暗号化・SSRF ガード・レート制限・バリデーションフック
  web/      React アプリ（ダッシュボード / 帳簿 / 試算表 / 資金繰り / 固定資産 /
            請求書 / 取込 / 領収書 / 納税者情報 / 確定申告 / MCP設定 / 設定 / ログイン。
            修正は独立画面を持たず、確定申告画面の前回確定との差分として出す）
    src/components/atoms      Row / Col / Button / Input / Select / Textarea / Card / Badge / Text / Table / Logo / LoadingCircle / SkeletonBar など
    src/components/molecules  Tabs / AlertBox / Modal / Drawer / FormField / PasswordField / MultiSelectFilter / HistoryTimeline など
    src/components/organisms  agent / auth / dashboard / filing / fixedAssets / import / invoices / ledger / onboarding / receipt / reports / settings のドメイン別パネル
    src/components/templates  AppTemplate（左サイドバー・右エージェントパネル・下部アクションバーの画面骨格）
    src/components/pages      AppPage（画面切替の対応表）＋ 各画面
    src/configs               theme / mediaquery / global スタイル
    src/types                 AppView enum・API型（生成型の呼び名）・画面共通 props
    src/utils                 API 呼び出し（生成クライアントの結果の取り出し）・表示用フォーマッタ
  api-client/  サーバーの OpenAPI から生成した API クライアント（型と呼び出し関数。`bun run generate:api` で生成し、手で編集しない）
  cli/      スタンドアロン計算CLI（サーバー無しで集計・消費税比較・修正差分）
    src/cli.ts       aggregate / consumption / amend の3コマンド
  ocr/      日本語 OCR サービス（Bun HTTP サーバー + PaddleOCR ワーカー / tesseract エンジン。compose 内専用）
  native-android/  Android 向け WebView シェル（Kotlin・Gradle）
  native/   Expo / React Native 向け WebView シェル（`native-android` 検証後に撤去予定）
examples/   サンプル取引CSVと申告JSON（2024年分の original / corrected）
docker-compose.yml  アプリ・OCR・PostgreSQL 19・Garage のコンテナ構成
```

## セットアップ

### 前提条件

- アプリ本体（`shared` / `server` / `web` / `cli`）のランタイムは **Bun + TypeScript のみ**。XTX の公式 XSD 検証もプロセス内の WebAssembly エンジン（libxml2-wasm）で行う。例外として、領収書の文字読み取り（OCR）を担う独立 OCR サービス（`packages/ocr`）のみ、コンテナ内に閉じ込めた Python ワーカー（PaddleOCR）を使う（経緯とベンチマークは `docs/gaps.md` G20）。

```bash
bun install

# DB は PostgreSQL 19（docker-compose.yml の db サービス）。
# リポジトリ直下の .env に POSTGRES_PASSWORD、packages/server/.env に
# アプリ用設定（ETAX_ENCRYPTION_KEY 等）を用意する（詳細は docs/SELF_HOST.md）。
cp .env.example .env
cp .env.example packages/server/.env

# アプリ＋DB＋OCR をまとめて起動（ローカル保存構成。画面＋API は 43107）
# ※ Garage を使う場合は garage.toml を配置してから `docker compose up -d --build`
docker compose up -d --build app db ocr

# 開発サーバー（API: 3001 / Web: 5173、Web は /api を API へプロキシ）
# ※ DB が要る場合は DATABASE_URL で PostgreSQL を指す
bun run dev
```

DATABASE_URL が未設定、または DB に接続できない場合でもサーバーは起動し、計算・CSV取込（プレビュー）・画面はそのまま使えます。
取引の保存などDBが必要な API は 503 で理由を返します。

自分の環境に無料で立てる（セルフホスト）場合は、AI エージェントがそのまま実行できる粒度の手順書 [docs/SELF_HOST.md](docs/SELF_HOST.md) があります。

### 環境変数

| 変数                                                                                                            | 意味                                                                                                                                                                                   |
| --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                                                  | PostgreSQL の接続文字列（DB機能に必須）。compose 起動時は自動で組み立てられる                                                                                                          |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB`                                                           | compose の db サービス用（リポジトリ直下の `.env` に置く）。既定は `etax` / （必須） / `etaxagent`                                                                                     |
| `TEST_DATABASE_URL`                                                                                             | テスト用 PostgreSQL の接続文字列。既定は `postgres://etax:etax@127.0.0.1:5432/etaxagent_test`（使い捨てのテスト専用DBを指すこと）                                                      |
| `ETAX_DATA_DIR`                                                                                                 | 運用データ（アップロードファイル・学習履歴）の置き場。既定は `packages/server/data`                                                                                                    |
| `PORT`                                                                                                          | APIサーバーのポート（既定 3001）                                                                                                                                                       |
| `AGENT_SCHEMA`                                                                                                  | `openai`（OpenAI互換）または `claude`（Anthropic）。既定は `openai`                                                                                                                    |
| `AGENT_API_KEY`                                                                                                 | APIキー。CSVのAIマッピング・対話エージェント・領収書画像のAI解析（`/api/receipts/analyze`）で使用                                                                                      |
| `AGENT_BASE_URL`                                                                                                | 任意。エンドポイントの上書き（既定: OpenRouter `https://openrouter.ai/api/v1` ／ claude 時は `https://api.anthropic.com`）                                                             |
| `AGENT_MODEL`                                                                                                   | 任意。モデル名の上書き（既定: openai `openai/gpt-4o-mini` ／ claude `claude-sonnet-4-5`）                                                                                              |
| `MCP_TOKEN`                                                                                                     | 任意。`/mcp`（MCP連携）の単一テナントローカル運用向けマスタートークン。通常は設定画面で発行するユーザーごとの API キーを使う                                                           |
| `ETAX_AUTH_MODE`                                                                                                | `required` でログイン必須（SaaS運用）。未設定はローカル運用（認証なし）                                                                                                                |
| `ETAX_AUTH_SECRET`                                                                                              | TOTPチャレンジ・OAuth state・ローカル署名付きアップロードURLのHMAC署名鍵。未設定時は `ETAX_ENCRYPTION_KEY` から派生した鍵を使う                                                        |
| `ETAX_ENCRYPTION_KEY`                                                                                           | 機微項目（マイナンバー・TOTP秘密・保存済み外部AI/SystemOne APIキー・初回APIキーの一時保持）の保存時暗号化キー。公開運用では必須                                                        |
| `ETAX_PUBLIC_URL`                                                                                               | メールリンクや OAuth 戻り先の生成に使う公開URL（Host/Origin には依存しない）                                                                                                           |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`                                                                     | Google ログインを使う場合に設定                                                                                                                                                        |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`                                                                     | GitHub ログインを使う場合に設定                                                                                                                                                        |
| `RESEND_API_KEY` / `RESEND_FROM`                                                                                | メール送信（マジックリンク・メール確認）に Resend を使う場合に設定                                                                                                                     |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` / `STRIPE_PRICE_ID`                                               | 課金（Stripe）を使う場合に設定。未設定だと課金は「準備中」表示                                                                                                                         |
| `SYSTEMONE_API_KEY` / `SYSTEMONE_BASE_URL` / `SYSTEMONE_MODEL`                                                  | 科目判定AI（外部LLM）の接続上書き。既定はローカルの Ollama（`http://127.0.0.1:11434`）、未接続時は履歴・ルールへフォールバック                                                         |
| `ETAX_OCR_SERVICE_URL`                                                                                          | 独立 OCR サービス（`packages/ocr`）の接続先 URL（compose では `http://ocr:8371`）。未設定時はサーバー内 tesseract にフォールバック                                                     |
| `OCR_ENGINE` / `OCR_PORT` / `OCR_WORKER_PYTHON`                                                                 | `packages/ocr` 用設定（使用エンジン `paddle`/`tesseract`、待受ポート既定 `8371`、Python 実行パス）                                                                                     |
| `ETAX_STORAGE_DRIVER` / `ETAX_STORAGE_S3_*`                                                                     | オブジェクトストレージ設定（`s3` で Garage / S3 互換を有効化。`ENDPOINT` / `INTERNAL_ENDPOINT` / `BUCKET` / `ACCESS_KEY_ID` / `SECRET_ACCESS_KEY` / `REGION`）。未設定時はローカル保存 |
| `ETAX_FONT_PATH`                                                                                                | PDF 生成用の日本語フォントパス上書き（未指定時は `data/fonts/` → OS 同梱 IPAexゴシックの順で探索）                                                                                     |
| `ETAX_FORM_PDF_PATH` / `ETAX_BLUE_FORM_PDF_PATH` / `ETAX_DOMICILE_FORM_PDF_PATH` / `ETAX_OPENING_FORM_PDF_PATH` | 申告書・青色申請書・納税地異動申出書・開業届の様式 PDF パス上書き                                                                                                                      |
| `ETAX_XSD_DIR` / `ETAX_WEB_ROOT`                                                                                | 公式 XSD ディレクトリ／Web ビルド成果物（`dist`）配信ルートの上書き（通常は未指定）                                                                                                    |
| `ETAX_CORS_ORIGINS`                                                                                             | 許可する Origin の上書き（カンマ区切り）。未設定時は同一オリジン前提                                                                                                                   |

OpenCode Go 等の OpenAI 互換エンドポイントも `AGENT_BASE_URL` 差し替えで使えます。
（LLM送信時は `User-Agent: etax-agent/0.1` と `x-opencode-session` ヘッダーを送ります。
前者は Cloudflare の bot 判定回避、後者は OpenCode Go の必須ヘッダーです。）

## CLI（スタンドアロン計算）

サーバーやDBなしで、計算だけをコマンドラインから実行できます（APIキー不要）。

```bash
# 所得の集計と青色申告特別控除
bun run cli -- aggregate --year 2024 --csv examples/sample_transactions.csv

# 消費税の3方式比較（本則課税 / 簡易課税 / 2割特例・3割特例）
bun run cli -- consumption --year 2024 --csv examples/sample_transactions.csv

# 修正申告の差分（修正後は取引データからパイプライン計算）
bun run cli -- amend --year 2024 --original examples/original_2024.json --csv examples/sample_transactions.csv

# 修正申告の差分（修正後をJSONで直接指定。--csv と併用した場合はJSONが優先）
bun run cli -- amend --year 2024 --original examples/original_2024.json --corrected examples/corrected_2024.json
```

`amend` で `--csv` を使う場合、所得税額・住宅借入金等特別控除など取引データから
計算できない項目は申告済みの値を引き継いで差分対象外とし、その旨を出力に明記します。

## CSV取込の列マッピング

`POST /api/import/csv` は銀行・カード会社ごとに異なる CSV の列構成をマッピングして取り込みます:

1. **デコード**: バイト列を UTF-8 で厳密に試し、失敗したら Shift_JIS で読みます
   （日本の銀行CSVは Shift_JIS が多いため）。JSON で `contentBase64` を渡す形式にも対応。
2. **マッピング決定**:
   - リクエストに `mapping` を明示指定した場合は、その対応付けを実ヘッダーと照合して使います（`mappingSource: "manual"`）。
   - `mapping` 省略時は、自動判定が有効なプラン／構成（セルフホスト・ローカル・Pro・BYOK キー登録済み）で自動判定します:
     - AI API キーがあれば、ヘッダー＋先頭10行を LLM に渡して JSON で列対応付けを得て、実ヘッダーとサンプル行で検証します（`mappingSource: "ai"`）。
     - キーが無い／AI が失敗した場合は、キーワード・ヒューリスティクスで自動判定します（`mappingSource: "heuristic"`）。
   - 匿名利用や自動判定対象外の SaaS 無料プランで `mapping` を省略した場合は HTTP 422 でヘッダーと先頭行サンプルを返し、画面や MCP からの明示指定（`"manual"`）を促します。
3. **パース・正規化**: 日付（YYYY/MM/DD・YYYYMMDD・和暦など）を ISO 形式へ、
   金額（全角・カンマ・括弧マイナス・▲など）を符号つき整数へ正規化。
   出金/入金が分かれた形式は 入金 − 出金 で合成します。
   勘定科目はキーワードルールで推定し、収入区分（事業/不動産）も推定します。
   同一 CSV 内の同日・同額・同摘要の複数行は維持しつつ、DB 登録済みの取引とは件数ベースの指紋照合で再取込時の重複登録を防ぎます。
4. **保存**: DBがあれば `imports`（マッピング結果つき）と `transactions` に保存します。
   無ければパース結果をプレビューとして返します。

取込画面では、検出されたマッピング（AI判定か自動判定か）と取込結果の表が確認できます。

## API

| メソッド            | パス                                                                  | 内容                                                                                                                          |
| ------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| GET                 | `/api/health`                                                         | 疎通確認（DB・LLMの設定有無を含む）                                                                                           |
| POST                | `/api/calc/aggregate`                                                 | `{transactions, year?}` → 所得集計＋青色申告特別控除（DB不要）                                                                |
| POST                | `/api/calc/consumption`                                               | `{transactions, year?}` → 消費税3方式の比較（DB不要）                                                                         |
| POST                | `/api/calc/amend`                                                     | `{original, corrected, year?}` → 修正申告の差分（DB不要）                                                                     |
| GET/POST/PUT/DELETE | `/api/transactions(/:id)`                                             | 取引CRUD（DB必須）。一括置換 `/replace-year`、帳簿PDF `/pdf`、変更履歴 `/history`・`/:id/history`、紐付け証憑 `/:id/receipts` |
| GET                 | `/api/imports`                                                        | 取込履歴（DB必須）                                                                                                            |
| POST                | `/api/import/csv`                                                     | CSV取込（生バイト or JSON `{filename, content}` / `{filename, contentBase64}`）                                               |
| POST                | `/api/calc/income-tax`                                                | 所得税額の計算（所得控除・税額控除・復興特別所得税・外国税額控除）                                                            |
| POST                | `/api/calc/trial-balance`                                             | 残高試算表（当年＋前年、損益計算書・月次推移・貸借対照表、DB不要）                                                            |
| POST                | `/api/classify/account` ほか                                          | 科目判定・一括判定・学習フィードバック・分類ルール/プロンプトの取得と保存                                                     |
| POST                | `/api/agent/chat`                                                     | `{messages, transactions}` → エージェント応答（要 `AGENT_API_KEY`）                                                           |
| GET/POST/DELETE     | `/api/auth/*`                                                         | 登録・ログイン（パスワード/TOTP/マジックリンク/Google/GitHub）・メール確認・APIキー管理                                       |
| POST                | `/api/etax/*`                                                         | 所得税・消費税のXTX出力、申告書PDF・開業届/青色申請書/納税地異動届PDFの出力                                                   |
| GET/POST/PUT/DELETE | `/api/invoices/*`・`/api/cash-flow`                                   | 請求書CRUD・発行・修正・PDF・入金消込、資金繰りレポート                                                                       |
| GET/POST/PUT/DELETE | `/api/taxpayer/{year}`・`/api/business-start-inputs`・`/api/filing-*` | 納税者情報・開業入力・申告入力・申告ステータス・確定スナップショット・提出の記録                                              |
| GET/POST/PUT/DELETE | `/api/receipts/*`・`/api/files/presign-upload`                        | 領収書の解析・証憑ファイルのアップロード/取得・取引への紐付け                                                                 |
| GET/POST/PUT/DELETE | `/api/fixed-assets`                                                   | 固定資産台帳・添付画像と減価償却の計算                                                                                        |
| GET/POST/PUT        | `/api/settings/*`                                                     | 科目判定AI・外部AI接続設定と接続テスト                                                                                        |
| GET/POST            | `/api/billing/*`                                                      | 課金（Stripe のチェックアウト・プラン状態・Webhook）                                                                          |
| GET                 | `/openapi.json`・`/api-docs`                                          | OpenAPI 定義（JSON）と、その閲覧ページ（静的 HTML）                                                                           |
| ALL                 | `/mcp`                                                                | MCP（外部エージェント連携。下記）                                                                                             |

### MCP（外部エージェント連携）

`/mcp` は MCP（Model Context Protocol）の Streamable HTTP エンドポイント（ステートレス）。
Muse・Codex 等の MCP クライアントから、REST API の全機能をツールとして使える。

- **OpenAPI から自動生成するツール**: 除外リスト（後述）以外の全オペレーションが対象で、
  ツール名は `operationId` の snake_case（例: `createInvoice` → `create_invoice`）、
  入力はパス・クエリ・ボディのプロパティを 1 つにまとめたもの、実行は同じプロセスの
  REST ルートへの内部リクエスト（検証・プランの制限・エラー文言は REST と同じ）。
  PDF などのファイルの応答は `content_base64` で返す。手書きの定義は持たない。
- **MCP 専用ツール（手書き、`services/mcp/`）**: 帳簿DBの取引を読んで集計・税額計算・
  申告書類を出す `aggregate_year` / `consumption_tax` / `income_tax` / `amendment_delta` /
  `get_trial_balance` / `export_ledger_xtx` / `export_ledger_return_pdf`、読み取りの補助
  `get_transaction` / `list_account_master` / `monthly_breakdown` / `search_tax_knowledge`、
  ファイル実体を Base64 で渡す `upload_file`（返った `file_id` を `analyze_receipt` /
  `attach_fixed_asset_image` / `attach_filing_receipt` などに渡す）。
  数字の計算は REST API と同じ決定的な関数のみで行う。e-Tax への提出は行わない。

認証はユーザーごとの API トークン（Bearer）。トークンはログイン後の設定画面
「外部エージェント連携（MCP）」で発行し、DB にはハッシュのみを保存する
（サインアップ時に自動発行する初回 API キーのみ、初回セットアップ画面を閉じるまで
平文を暗号化して一時保持し、閉じた時点で消去する）。
API キーは操作範囲（`scope`: `read` = 読み取り専用 / `write` = 読み書き）を持ち、
`/mcp` と REST API（`/api/*`）の双方で同じ権限境界を強制する（スコープ未指定のキーは
操作不可、テナント分離は発行ユーザーの文脈で実行される）。
サインアップ/ログイン等の認証フロー自体は MCP の対象外で、トークンがそれを代替する。
API キーの発行・取消と 2 要素認証の設定もトークンからは行えず、設定画面でのみ行う。
MCP 対象外（全 25 オペレーション、詳細は `docs/gaps.md` G13）: 認証の入口系（16 件）、
API キー管理（5 件）、課金のチェックアウト／Webhook（2 件）、`getMcpInfo`（1 件）、
署名付き URL の発行 `presignUploadFile`（1 件。代わりに `upload_file` を使う）。
他の全 API は MCP ツールとして提供している。
環境変数 MCP_TOKEN は単一テナントのローカル運用向けのマスタートークンとして利用できる。

## 税務知識ベース

エージェント（アプリ内・MCP 共通）が税制のルールや手続きの確認に使う知識ベース。
国税庁タックスアンサー86件を PostgreSQL（pg_trgm の部分一致検索）に収録し、
`search_tax_knowledge` ツールで検索する。エージェントは不確かな点を推測で答えず、
検索して出典（タックスアンサー No.XXXX）を添える。
法改正時の再収集手順など詳細は [docs/tax-knowledge-base.md](docs/tax-knowledge-base.md)。

クライアント設定例（Claude Code）:

```bash
claude mcp add --transport http etax-agent http://localhost:3001/mcp \
  --header "Authorization: Bearer <設定画面で発行したAPIキー>"
```

認証が無効なローカル運用（ETAX_AUTH_MODE 未設定かつ MCP_TOKEN 未設定）の
場合は `--header` は不要。

## 検証

```bash
bun run gate       # format（bun fmt）/ lint（ESLint）/ typecheck（bun check）/ build（vite build）/ test（bun test）
bun run build      # web の vite build（単体実行用）
```

検証済みの主な数値（消費税は国税・地方消費税を申告書と同じ端数処理で計算した合計）:

- 簡易課税: 課税売上（税込） ¥15,000,000 → 納付税額 ¥681,700 ／ 2割特例 → ¥272,600
- サンプル2024年分: 事業所得 ¥9,850,500、不動産所得 ¥1,487,000、青色申告特別控除 ¥650,000
- 同 消費税: 本則課税 ¥901,700 ／ 簡易課税 ¥518,000 ／ 2割特例 ¥207,100
- 修正申告サンプル: 税額の増減 +¥135,000
- 非標準ヘッダー（お取引日/ご利用内容/お支払い金額/お預かり金額/差引残高）の
  Shift_JIS 銀行風CSVを、キー無し・自動マッピングで正しく符号つき取引に変換できることを確認

※ サーバーのテスト（packages/server/test）は PostgreSQL に対して実行します。
`TEST_DATABASE_URL` が指すテスト専用DB（使い捨て前提）を用意してください。
AIマッピングも実キーでの疎通は未検証です（検証ロジックとフォールバックは実装済み）。

## 計算の前提（重要な仮定）

- 消費税は標準税率10%と軽減税率8%の両方を扱う。税込経理前提。
- 住宅の家賃は消費税**非課税**として課税売上から除外します
  （事業用賃貸は課税なので、その場合はデータ側で分けてください）。
- 本則課税の仕入税額（国税分）は、税込の課税仕入から 10%分は ×7.8/110、
  軽減8%分は ×6.24/108 で計算します（地方分は国税分の 22/78）。
  集計プレビュー側は経費CSVからの概算で、租税公課・保険料など
  課税仕入でない科目を除外します。正式な申告では請求書・インボイスで
  確定させてください。
- 簡易課税のみなし仕入率はサービス業（第5種）50%を既定としています。
- 2割特例・3割特例・簡易課税の**適用可否**（基準期間の課税売上、届出の有無、
  インボイス登録の経緯など）は本ツールでは判定しません。計算のみです。
- 青色申告特別控除の65万円は e-Tax申告または電子帳簿保存が前提の金額です
  （紙申告では55万円）。事業を営んでおらず不動産が事業的規模でない場合は10万円が限度です。
- 所得税の税額計算は、事業・不動産・農業・給与・公的年金等・雑・配当（総合／申告分離）・
  一時・株式等譲渡（申告分離）の各所得と主な所得控除・税額控除を対象にします
  （土地建物等の譲渡・退職所得・山林所得・先物取引・譲渡損失の繰越控除などは対象外）。
  amend の税額の増減は、入力JSONに含まれる税額フィールド同士の差です。
- CSV取込時の収入区分の推定は目安です（家賃まわり→不動産所得、
  科目が推定できた取引→事業所得、それ以外→その他）。必要に応じて見直してください。

## 境界（できること・しないこと）

- 本ツールは **計算と下書きの準備専用** です。
- **e-Tax への最終提出は納税者本人が行ってください。**
  税務代理（他人の申告手続きの代行）は税理士の独占業務のため、
  本ツールが提出自体を代行することはありませんし、実装もしていません。
- 出力値はサンプル・概算を含むため、実際の申告前に税務署・税理士への
  確認を推奨します。
