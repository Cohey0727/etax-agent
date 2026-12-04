# packages/ocr — OCR サービス

全体ルールはルートの `AGENTS.md` にもある。本ファイルは OCR サービス固有のルール。

- 独立した HTTP サービス（`GET /health`、`POST /ocr`）。本番では別
  コンテナで起動し、backend（packages/server）が内部ネットワーク
  経由でのみ呼ぶ。公開ポートに出さない前提のため認証は持たない。
- HTTP の受け口とエンジンの差し替えは TypeScript（Bun）で行う。
  エンジンは `src/engines/` の `OcrEngine` インターフェースの奥に置く。
- `worker/paddle_worker.py` は本リポジトリで唯一の Python コード。
  PaddleOCR の推論だけを担い、標準入出力の JSON Lines で TS 側と
  通信する。この例外の理由とベンチマークは `docs/gaps.md` の G20。
  Python 側に業務ロジック（抽出・判定）を持ち込まない。候補値の
  抽出は backend 側（services/receipts）の責務。
- エンジンの応答は `{ text, confidence（0〜100） }` に統一する。
  信頼度の解釈（候補にするか抽出なしにするか）は backend 側の責務。
