/**
 * index.ts — eTaxAgent サーバー（Hono / Bun）のエントリーポイント。
 *
 * 構成:
 *   routes/       ルート登録のみ（usecases を組み合わせる）
 *   usecases/     ルート定義＋ハンドラ（1ファイル1ユースケース）
 *   schemas/      Zod スキーマ（@hono/zod-openapi の .openapi 名つき）
 *   gateways/     外部API接続（LLM / AgentModel / SystemOne / OCR / S3 / Stripe / Resend / OAuth）
 *   repositories/ Drizzle データアクセスと運用設定ファイル管理
 *   services/     複数ユースケースで共有する業務ロジック（ドメイン別）
 *   lib/          共通インスタンス・設定（DB / AGENT_* / 認証・暗号化）
 *
 * 主なルート群（全エンドポイント仕様は GET /openapi.json を正とする）:
 *   /api/health                疎通・DB初期化状態の確認
 *   /api/auth/*                認証・APIキー・2要素認証・OAuth・MCP接続情報
 *   /api/calc/*                所得集計・消費税・所得税・試算表・修正申告の計算（ステートレス）
 *   /api/transactions/*        帳簿 CRUD・年度置換・履歴・PDF・紐付け証憑
 *   /api/import/* / /api/imports CSV 取込・取込履歴
 *   /api/receipts/* / /api/files/* 領収書解析・証憑台帳・ファイルアップロード/配信
 *   /api/fixed-assets/*        固定資産台帳・減価償却・添付画像
 *   /api/invoices/* / /api/cash-flow 請求書 CRUD・発行・修正・PDF・入金消込・資金繰り
 *   /api/taxpayer/* / /api/business-start-inputs / /api/filing-* 納税者情報・開業・申告入力/提出記録
 *   /api/etax/*                所得税・消費税 XTX 出力、申告書・届出 PDF 出力
 *   /api/classify/* / /api/settings/* / /api/agent/* 勘定科目判定・設定・対話エージェント
 *   /api/billing/* / /api/freee/* 課金（Stripe）・freee 試算表
 *   /openapi.json / /mcp       OpenAPI 仕様・MCP（Streamable HTTP）
 *
 * DB は PostgreSQL（DATABASE_URL）で、起動時にテーブルを自己修復する。
 * 起動時は packages/web のビルド成果物（dist）も同一ポートで配信する
 * （React は静的ファイルなので、公開するポートはこの1つで足りる）。
 * 最終提出（e-Tax）は本サーバーでは行わない（納税者本人の操作）。
 */
import { accountCriteria } from "@etax/shared";
import { closeDb, ensureTables, getDb } from "./lib/db";
import { encryptionEnabled, validateEncryptionKey } from "./lib/encryption";
import { formatSafeDbError } from "./lib/errors";
import { closeOcrWorker } from "./gateways/ocrGateway";
import { closeStorageClients } from "./gateways/storageGateway";
import { authRequired } from "./lib/tenantContext";
import { seedTaxKnowledge } from "./services/knowledge/seedTaxKnowledge";
import { deleteExpiredAuthRows } from "./repositories/userRepository";
import { createSystemOneClient } from "./gateways/systemOneGateway";
import { loadSystemOneConfig } from "./lib/config";
import { loadSystemOneSettings } from "./repositories/systemOneSettingsRepository";
import { loadJevPromptOverride } from "./repositories/jevPromptRepository";
import { loadRegexRulesOverride } from "./repositories/regexRulesRepository";
import { app } from "./app";

function parseServerPort(raw: string | undefined): number {
  const parsed = Number(raw ?? 3001);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
    throw new Error(`PORT が不正です: ${String(raw)}（0〜65535 の整数）`);
  }
  return parsed;
}

const port = parseServerPort(process.env.PORT);
console.log(`eTaxAgent server listening on port ${port}`);

// 暗号化ガード: SaaS 運用（認証必須）では機微項目（マイナンバー・TOTP 秘密）を
// 平文で保存しないため、鍵が無ければ起動を止める。単一ユーザーのローカル運用は
// 鍵なしでも動かせるよう、警告に留める。
if (!encryptionEnabled()) {
  if (authRequired()) {
    console.error(
      "ETAX_AUTH_MODE=required では ETAX_ENCRYPTION_KEY が必須です（機微項目を平文保存しないため）。起動を中止します。",
    );
    process.exit(1);
  }
  console.warn(
    "ETAX_ENCRYPTION_KEY が未設定のため、機微項目（マイナンバー・TOTP秘密）は平文で保存されます。公開運用では必ず設定してください。",
  );
} else {
  try {
    validateEncryptionKey();
  } catch (e) {
    console.error(
      `ETAX_ENCRYPTION_KEY の形式が不正です: ${e instanceof Error ? e.message : String(e)}`,
    );
    process.exit(1);
  }
}

// 起動時に帳簿DB（PostgreSQL）のテーブルを自己修復しておく。
// コンテナ構成では DB の起動完了がアプリより遅れることがあるため、
// しばらくリトライする。最終的に失敗してもサーバー自体は起動を続け、
// DB必須の処理だけが 503 になる。
/** 起動時のテーブル確認を試みる回数の上限。 */
const STARTUP_DB_MAX_ATTEMPTS = 15;
/** 起動時のテーブル確認の再試行までの間隔。 */
const STARTUP_DB_RETRY_DELAY_MS = 2000;
/** 期限切れセッション/トークンを掃除する間隔。 */
const EXPIRED_AUTH_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

void (async () => {
  for (let attempt = 1; attempt <= STARTUP_DB_MAX_ATTEMPTS; attempt++) {
    try {
      await ensureTables();
      console.log("帳簿DBのテーブルを確認しました");
      const knowledgeCount = await seedTaxKnowledge();
      console.log(`税務知識ベースを準備しました（${knowledgeCount}件）`);
      // 期限切れセッション/トークンの掃除（起動時＋1時間ごと）。
      const db = getDb();
      if (db) {
        await deleteExpiredAuthRows(db).catch(() => 0);
        const timer = setInterval(() => {
          void deleteExpiredAuthRows(db).catch(() => 0);
        }, EXPIRED_AUTH_CLEANUP_INTERVAL_MS);
        timer.unref();
      }
      return;
    } catch (e) {
      if (attempt === STARTUP_DB_MAX_ATTEMPTS) {
        console.warn(`帳簿DBのテーブル確認に失敗しました (${formatSafeDbError(e)})`);
        return;
      }
      await new Promise<void>((resolve) => {
        setTimeout(resolve, STARTUP_DB_RETRY_DELAY_MS);
      });
    }
  }
})();

// SystemOne の判定モデル（Ollama）はアイドルが続くとアンロードされ、
// 初回の科目判定がコールドスタートで遅くなる。起動時に一度ダミー判定を
// 投げてモデルを読み込ませておく。失敗しても起動は続行する
// （判定自体は履歴→ルールへフォールバックする）。
// その前に、設定画面で保存された接続設定を読み込んでおく。
void (async () => {
  try {
    await loadSystemOneSettings();
    await loadJevPromptOverride();
    await loadRegexRulesOverride();
  } catch (e) {
    console.warn(
      `SystemOne の保存済み設定の読み込みに失敗しました: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
  // SaaS モードでは特定テナント（ID=1）のカスタム接続先へ起動時リクエストを送らない。
  if (authRequired() && !process.env.SYSTEMONE_BASE_URL) return;
  try {
    const warmupConfig = authRequired()
      ? {
          baseUrl: process.env.SYSTEMONE_BASE_URL ?? "http://127.0.0.1:11434",
          apiKey: process.env.SYSTEMONE_API_KEY || null,
          model: process.env.SYSTEMONE_MODEL || null,
        }
      : loadSystemOneConfig();
    const systemOne = createSystemOneClient(warmupConfig);
    await systemOne.judgeAccount("コーヒー 打ち合わせ", accountCriteria);
    console.log("SystemOne の判定モデルをウォームアップしました");
  } catch (e) {
    console.warn(
      `SystemOne のウォームアップに失敗しました: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
})();

/** 終了処理がこの時間を超えたら強制終了する。 */
const SHUTDOWN_FORCE_EXIT_MS = 8_000;

let shuttingDown = false;
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`eTaxAgent サーバーを終了します (${signal})`);
    const forceExit = setTimeout(() => {
      console.error("終了処理が制限時間を超えたため強制終了します");
      process.exit(1);
    }, SHUTDOWN_FORCE_EXIT_MS);
    forceExit.unref();
    closeStorageClients();
    void Promise.allSettled([closeOcrWorker(), closeDb()]).finally(() => {
      clearTimeout(forceExit);
      process.exit(0);
    });
  });
}

export default {
  port,
  fetch: app.fetch,
  // エージェント対話・科目判定・接続テストは外部 LLM を何度も呼び、応答を
  // 書き始めるまで 10 秒（Bun の既定）を超えることがある。Bun の上限まで延ばす。
  idleTimeout: 255,
};
