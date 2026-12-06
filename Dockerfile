# eTaxAgent サーバー（API + 画面配信）のコンテナイメージ。
# モノレポ構成のままビルドし、画面（packages/web/dist）を同一ポートで配信する。
# ランタイムは Bun が本体。XTX 生成時の公式XSD常時検証もプロセス内の
# WebAssembly エンジンで行うため、追加のランタイムは入れない。
# ベースイメージはバージョン固定（mutable な latest は使わない）。
FROM oven/bun:1.4.5@sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18 AS builder

WORKDIR /app

# 依存解決を先に行う（ソース変更時のキャッシュ効率のため、清書だけ先にコピー）。
COPY package.json bun.lock ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/
COPY packages/web/package.json packages/web/
COPY packages/cli/package.json packages/cli/
COPY packages/ocr/package.json packages/ocr/
COPY packages/native/package.json packages/native/
COPY packages/api-client/package.json packages/api-client/
RUN bun install --frozen-lockfile

# ソース一式。画面はイメージ内でビルドする。
COPY . .
RUN cd packages/web && bun run build

# 実行ステージ。ビルド成果物と実行に要るものだけを持ち込み、
# 画面ソース・devDependencies 等はイメージに含めない。root では動かさない。
FROM oven/bun:1.4.5@sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18 AS runtime

# 申告書・帳簿・請求書 PDF 生成用の日本語フォント（IPAexゴシック）を同梱する。
RUN apt-get update \
  && apt-get install -y --no-install-recommends fonts-ipaexfont-gothic \
  && rm -rf /var/lib/apt/lists/*

ENV ETAX_FONT_PATH=/usr/share/fonts/opentype/ipaexfont-gothic/ipaexg.ttf

WORKDIR /app
# サーバー実行に必要なワークスペースの依存だけを入れる（mobile/web 依存や devDependencies は持ち込まない）。
COPY package.json bun.lock ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/
COPY packages/web/package.json packages/web/
COPY packages/cli/package.json packages/cli/
COPY packages/ocr/package.json packages/ocr/
COPY packages/native/package.json packages/native/
COPY packages/api-client/package.json packages/api-client/
RUN bun install --frozen-lockfile --production --filter @etax/server --filter @etax/shared
COPY --from=builder --chown=bun:bun /app/packages/shared ./packages/shared
COPY --from=builder --chown=bun:bun /app/packages/server ./packages/server
COPY --from=builder --chown=bun:bun /app/packages/web/dist ./packages/web/dist

WORKDIR /app/packages/server
EXPOSE 43107
USER bun
CMD ["bun", "run", "src/index.ts"]
