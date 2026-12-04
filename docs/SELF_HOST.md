# セルフホスト手順書（AI エージェント向け）

eTaxAgent は、AI が正確に確定申告を行える「能力」と、そのための
「箱」を用意するプロダクトです。この手順書は、そのセルフホスト
プランを自分の環境に無料で立てるためのものです。
この文書は AI コーディングエージェント（Claude Code 等）が読み、
そのまま自律的に実行できる粒度で書かれています。人間が読んでも
同じ手順で構築できます。

## セルフホストの仕様

セルフホストは、eTaxAgent の3つのプラン（セルフホスト／無料／Pro）の
1つで、自分の環境で動かすプランです。Pro の契約は不要です。

- 利用料は無料です（本リポジトリのライセンスに従います）。
- 帳簿・集計・計算・CSV 取込・画像アップロード・MCP 連携に加え、
  申告データ（XTX）・申告書 PDF の生成も利用できます。AI 機能は、
  自分の API キーを設定（トークン持ち込み）すると有効になります。
- e-Tax への直接送信は本ツールでは実装しておらず（セルフホスト・公式サービス共通）、
  提出は利用者本人の操作とします。生成した申告データ（XTX）は
  e-Tax ソフト（WEB版）等に取り込んで提出してください。
- AI 機能（対話エージェント・領収書画像の AI 解析・CSV の AI マッピング）には、
  利用者自身の LLM API キー（OpenRouter 等）が必要です。キーが無くても
  集計・計算・CSV 取込（ヒューリスティクス判定）・領収書画像の文字読み取り（同梱の OCR コンテナによる候補抽出）は動作します。

## 前提

- Docker（`docker compose` v2）が使えること。
- Git が使えること。
- LLM API キー（任意。AI 機能を使う場合のみ）。

## 手順

### 1. リポジトリを取得する

```bash
git clone <このリポジトリのURL> etax-agent
cd etax-agent
```

### 2. 環境変数ファイルを作る

リポジトリ直下の `.env`（compose の DB 用）と
`packages/server/.env`（アプリ用）の2つを作ります。

`.env`:

```dotenv
POSTGRES_PASSWORD=<英数字のみの任意のパスワード>
```

`packages/server/.env`:

```dotenv
# 機微項目（マイナンバー等）の保存時暗号化キー（Base64 の 32 バイト）
ETAX_ENCRYPTION_KEY=<次のコマンドで生成した値>

# LLM（任意。AI 機能を使う場合のみ）
AGENT_SCHEMA=openai
AGENT_API_KEY=<自分の OpenRouter 等の API キー>
```

暗号化キーの生成:

```bash
openssl rand -base64 32
```

認証について: セルフホストは単一ユーザー運用が前提で、既定では
ログインなしで使えます（`ETAX_AUTH_MODE` は設定しません）。
複数人で使う場合は `ETAX_AUTH_MODE=required`・`ETAX_ENCRYPTION_KEY`・
`ETAX_PUBLIC_URL` に加え、メール確認用の `RESEND_API_KEY`（および
`RESEND_FROM`）または OAuth 設定（Google / GitHub）を設定してください
（`RESEND_API_KEY` が未設定だと確認メールが送られず、パスワード登録
アカウントの確認を完了できません）。

オブジェクトストレージ（Garage）は任意です。未設定（`ETAX_STORAGE_DRIVER` 未指定）では
アップロードファイルはローカルフォルダ（`packages/server/data`）に保存されます。
`docker-compose.yml` には `garage` サービスも含まれるため、Garage を使う場合は
`garage.toml.example` を `garage.toml` にコピーして `rpc_secret`・`admin_token`・
`root_domain` を編集し、起動後に公開エンドポイントを指定して
`./scripts/provision-garage.sh https://files.example.com` を実行してください。
Garage を使わない場合は下の起動コマンドで `app db ocr` だけを指定します。

### 3. 起動する

```bash
# Garage を使う場合（事前に garage.toml を作成済み）
docker compose up -d --build

# Garage を使わずローカル保存だけで動かす場合
docker compose up -d --build app db ocr
```

アプリは DB のヘルスチェック完了を待って起動します（`depends_on` 設定済み）。
DB のテーブルはアプリ起動時に自動で用意されます（マイグレーション操作は不要）。
あわせて領収書読み取り用の OCR コンテナ（`ocr` サービス、PP-OCRv6 small モデル同梱・推論時ピークメモリ約 960MB）もビルド・起動されます。

### 4. 動作確認する

```bash
curl http://127.0.0.1:43107/api/health
```

`{"ok":true,"dbConfigured":true,"dbReady":true,...}` が返れば DB 接続とテーブル初期化を含めて起動完了しています（初期化進行中は `dbReady: false`、DB 接続不可は HTTP 503 になります）。ブラウザで
`http://127.0.0.1:43107/` を開くと画面が表示されます。
なお、コンテナイメージには日本語フォント（IPAexゴシック）を同梱済みのため、申告書・帳簿・請求書の PDF 生成もそのまま利用できます。

### 5. AI 機能を使う場合

`AGENT_API_KEY` を設定していれば、対話エージェントと領収書の読み取りが
そのまま使えます。環境変数ではなく画面から設定する場合は、設定画面の
「外部接続（AI）」に自分の接続先・モデル・APIキーを入力し、
「サーバーに保存（自分のキーで使う）」で保存します（外部 AI および
SystemOne の保存済み API キーは `ETAX_ENCRYPTION_KEY` で暗号化して
サーバーに保管されます）。

### 6. MCP で外部エージェントから使う場合

認証なし運用では、環境変数 `MCP_TOKEN` に任意のトークンを設定し、
MCP クライアントから `http://127.0.0.1:43107/mcp` へ
`Authorization: Bearer <トークン>` で接続します。
`ETAX_AUTH_MODE=required` の運用では、設定画面の「外部エージェント連携
（MCP）」で発行したユーザーごとの API キーを使います。

## 更新

```bash
git pull
# Garage を使う場合
docker compose up -d --build
# Garage を使わない場合
docker compose up -d --build app db ocr
```

データは名前付きボリューム（DB・Garage）と `packages/server/data`（運用データ）に
残るため、再構築しても消えません。

## バックアップ

- DB（リポジトリ外の安全な場所へ出力する）:
  `docker compose exec db pg_dump -U etax etaxagent > /path/to/backup.sql`
- 運用データ: `packages/server/data` フォルダ一式
- Garage（利用時）: 名前付きボリューム `etax-garagedata` とリポジトリ直下の `garage.toml`
- 設定: リポジトリ直下の `.env` と `packages/server/.env`
