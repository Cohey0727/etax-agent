# OCR サービス（packages/ocr）のコンテナイメージ。
#
# HTTP サーバーは Bun + TypeScript で動かし、日本語 OCR の推論だけを
# PaddleOCR の Python ワーカー（worker/paddle_worker.py）に担わせる
# （理由とベンチマークは docs/gaps.md の G20）。ベースイメージと
# Bun のバージョンはアプリ本体と揃える。
FROM oven/bun:1.4.5@sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18

WORKDIR /app

# Python ワーカーの実行環境（PaddleOCR 本体は venv に閉じ込める）。
# 依存は requirements.txt で間接依存まで全量ピン留めする。
COPY packages/ocr/requirements.txt /tmp/requirements.txt
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-venv libgl1 libglib2.0-0 libgomp1 \
  && rm -rf /var/lib/apt/lists/* \
  && python3 -m venv /opt/ocr-venv \
  && /opt/ocr-venv/bin/pip install --no-cache-dir -r /tmp/requirements.txt

# 依存解決（モノレポのロックファイルに従う。アプリ本体の Dockerfile と同じ並び）。
COPY package.json bun.lock ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/
COPY packages/web/package.json packages/web/
COPY packages/cli/package.json packages/cli/
COPY packages/ocr/package.json packages/ocr/
COPY packages/native/package.json packages/native/
COPY packages/api-client/package.json packages/api-client/
RUN bun install --frozen-lockfile --production --filter @etax/ocr

COPY --chown=bun:bun packages/ocr ./packages/ocr

# OCR モデル（PP-OCRv6 small 日本語 det/rec）をイメージに同梱する。
# 実行時の初回ダウンロード（数分かかる）をなくし、モデルの置き場
# （/home/bun/.paddlex）の所有権もイメージ側で確定させる。
RUN /opt/ocr-venv/bin/python -c "from paddleocr import PaddleOCR; PaddleOCR(lang='japan', enable_mkldnn=False, use_doc_orientation_classify=False, use_doc_unwarping=False, use_textline_orientation=False, text_detection_model_name='PP-OCRv6_small_det', text_recognition_model_name='PP-OCRv6_small_rec')" \
  && mv /root/.paddlex /home/bun/.paddlex \
  && chown -R bun:bun /home/bun/.paddlex

ENV OCR_ENGINE=paddle \
  OCR_PORT=8371 \
  OCR_WORKER_PYTHON=/opt/ocr-venv/bin/python

WORKDIR /app/packages/ocr
EXPOSE 8371
USER bun
CMD ["bun", "run", "src/index.ts"]
