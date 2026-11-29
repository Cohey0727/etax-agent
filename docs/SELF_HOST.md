# セルフホスト手順書（AI エージェント向け）

eTaxAgent を自分の環境に無料で立てるための手順書です。
この文書は AI コーディングエージェント（Claude Code 等）が読み、
そのまま自律的に実行できる粒度で書かれています。人間が読んでも
同じ手順で構築できます。

## セルフホスト版の仕様

- 利用料は無料です（本リポジトリのライセンスに従います）。
- **e-Tax 連携（XTX・申告書 PDF の出力）は利用できません。**
  セルフホスト構成では `ETAX_DEPLOYMENT_MODE=selfhost` を設定し、
  サーバー側で e-Tax 連携の API / MCP ツールを無効化します。
  帳簿・集計・計算・CSV 取込・AI チャット・MCP 連携は利用できます。
- AI 機能（対話エージェント・領収書の読み取り・CSV の AI マッピング）には、
  利用者自身の LLM API キー（OpenRouter 等）が必要です。キーが無くても
  集計・計算・CSV 取込（ヒューリスティクス判定）は動作します。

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
# セルフホスト構成の明示（e-Tax 連携を無効化する）
ETAX_DEPLOYMENT_MODE=selfhost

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
複数人で使う場合は `ETAX_AUTH_MODE=required` と `ETAX_PUBLIC_URL` を
設定してください（その場合も `ETAX_DEPLOYMENT_MODE=selfhost` は
維持してください。e-Tax 連携は引き続き無効です）。

オブジェクトストレージ（Garage）は任意です。未設定ではアップロード
ファイルはローカルフォルダ（`packages/server/data`）に保存されます。
Garage を使う場合だけ `garage.toml.example` を `garage.toml` に
コピーして編集し、`scripts/provision-garage.sh` を実行してください。

### 3. 起動する

```bash
docker compose up -d --build
```

アプリは DB のヘルスチェック完了を待って起動します（`depends_on` 設定済み）。
DB のテーブルはアプリ起動時に自動で用意されます（マイグレーション操作は不要）。

### 4. 動作確認する

```bash
curl http://127.0.0.1:43107/api/health
```

`{"ok":true,...}` が返れば起動しています。ブラウザで
`http://127.0.0.1:43107/` を開くと画面が表示されます。

e-Tax 連携が無効であることも確認できます（403 が正しい応答です）:

```bash
curl -X POST http://127.0.0.1:43107/api/etax/export-xtx \
  -H 'Content-Type: application/json' -d '{"year":2026}'
# → {"error":"e-Tax連携はセルフホストでは利用できません"}（403）
```

### 5. AI 機能を使う場合

`AGENT_API_KEY` を設定していれば、対話エージェントと領収書の読み取りが
そのまま使えます。環境変数ではなく画面から設定する場合は、設定画面の
「外部接続（AI）」に自分の接続先・モデル・APIキーを入力し、
「サーバーに保存（自分のキーで使う）」で保存します（キーは暗号化して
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
docker compose up -d --build
```

データは名前付きボリューム（DB）と `packages/server/data`（運用データ）に
残るため、再構築しても消えません。

## バックアップ

- DB: `docker compose exec db pg_dump -U etax etaxagent > backup.sql`
- 運用データ: `packages/server/data` フォルダ一式
- 設定: リポジトリ直下の `.env` と `packages/server/.env`
