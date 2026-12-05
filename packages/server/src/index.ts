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
import { OpenAPIHono } from "@hono/zod-openapi";
import { Context, Next } from "hono";
import { serveStatic } from "hono/bun";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { join } from "node:path";
import { accountCriteria } from "@etax/shared";
import {
  areTablesReady,
  closeDb,
  ensureTables,
  getDb,
  isDatabaseConfigured,
  tablesReady,
} from "./lib/db";
import { encryptionEnabled, validateEncryptionKey } from "./lib/encryption";
import {
  BusinessError,
  databaseErrorKind,
  databaseFailureMessage,
  databaseInputErrorMessage,
  databaseUnavailableMessage,
  formatSafeDbError,
} from "./lib/errors";
import { isSecureDeployment, publicBaseUrl } from "./lib/publicUrl";
import { defaultValidationHook } from "./lib/validationHook";
import { MAX_UPLOAD_BYTES } from "./lib/uploadTypes";
import { billingEnabled } from "./gateways/stripeGateway";
import { agentChatDenialReason, imageAnalysisDenialReason } from "./lib/accessProfile";
import { closeOcrWorker } from "./gateways/ocrGateway";
import {
  closeStorageClients,
  StorageError,
  StorageObjectNotFoundError,
} from "./gateways/storageGateway";
import { hasActivePlan } from "./repositories/subscriptionRepository";
import { authRequired, runWithTenant } from "./lib/tenantContext";
import {
  apiKeyRestDenialReason,
  requiresSessionCredential,
  resolveRequestCredential,
} from "./services/auth/authSession";
import {
  OPENAPI_DOCUMENT_PATH,
  createGetOpenApiDocumentHandler,
} from "./usecases/getOpenApiDocument";
import { seedTaxKnowledge } from "./services/knowledge/seedTaxKnowledge";
import { deleteExpiredAuthRows } from "./repositories/userRepository";
import { createSystemOneClient } from "./gateways/systemOneGateway";
import { loadSystemOneConfig } from "./lib/config";
import { loadSystemOneSettings } from "./repositories/systemOneSettingsRepository";
import { loadJevPromptOverride } from "./repositories/jevPromptRepository";
import { loadRegexRulesOverride } from "./repositories/regexRulesRepository";
import agentRoutes from "./routes/agent";
import authRoutes from "./routes/auth";
import billingRoutes from "./routes/billing";
import calcRoutes from "./routes/calc";
import cashFlowRoutes from "./routes/cashFlow";
import classifyRoutes from "./routes/classify";
import etaxRoutes from "./routes/etax";
import filesRoutes from "./routes/files";
import filingSnapshotsRoutes from "./routes/filingSnapshots";
import businessStartRoutes from "./routes/businessStart";
import filingInputsRoutes from "./routes/filingInputs";
import filingStatusRoutes from "./routes/filingStatus";
import filingSubmissionsRoutes from "./routes/filingSubmissions";
import fixedAssetsRoutes from "./routes/fixedAssets";
import freeeRoutes from "./routes/freee";
import healthRoutes from "./routes/health";
import importsRoutes from "./routes/imports";
import invoicesRoutes from "./routes/invoices";
import mcpRoutes from "./routes/mcp";
import receiptsRoutes from "./routes/receipts";
import settingsRoutes from "./routes/settings";
import taxpayerRoutes from "./routes/taxpayer";
import transactionsRoutes from "./routes/transactions";

// 子ルートのバリデーション失敗も、個別のフックが無ければこの defaultHook で
// { error } 形式の 400 にする（子アプリは親の defaultHook を辿る）。
const app = new OpenAPIHono({ defaultHook: defaultValidationHook });

/**
 * 他オリジンから API を使ってよいオリジン。画面は同一オリジン配信が前提なので、
 * 通常は不要。許可するのは公開オリジン（ETAX_PUBLIC_URL）と ETAX_CORS_ORIGINS
 * （カンマ区切り）だけで、認証オフのローカル運用に限って localhost の開発
 * オリジン（Vite の開発サーバーなど）も許可する。
 */
function isAllowedOrigin(origin: string): boolean {
  const fromEnv = (process.env.ETAX_CORS_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value !== "");
  if (fromEnv.includes(origin) || publicBaseUrl() === origin) return true;
  return !authRequired() && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

/** 共有キャッシュやブラウザ履歴に機微応答を残さない対象パスか。 */
function isSensitiveNoStorePath(path: string): boolean {
  return (
    path.startsWith("/api/auth/") ||
    path.startsWith("/api/taxpayer/") ||
    path.startsWith("/api/etax/") ||
    path.startsWith("/api/receipts/") ||
    path.startsWith("/api/fixed-assets/images/") ||
    path.startsWith("/api/filing-submissions/") ||
    path.startsWith("/api/invoices/") ||
    path === "/api/transactions/pdf"
  );
}

// 全応答に基本セキュリティヘッダを付与し、機微データ・認証応答のキャッシュを禁止する。
app.use("*", async (c, next) => {
  await next();
  if (!c.res.headers.has("X-Content-Type-Options")) {
    c.res.headers.set("X-Content-Type-Options", "nosniff");
  }
  if (!c.res.headers.has("X-Frame-Options")) {
    c.res.headers.set("X-Frame-Options", "DENY");
  }
  if (!c.res.headers.has("Referrer-Policy")) {
    c.res.headers.set("Referrer-Policy", "no-referrer");
  }
  if (isSecureDeployment(c) && !c.res.headers.has("Strict-Transport-Security")) {
    c.res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  if (isSensitiveNoStorePath(c.req.path) && !c.res.headers.has("Cache-Control")) {
    c.res.headers.set("Cache-Control", "private, no-store");
  }
});

// セッション Cookie を使うため credentials は true（ワイルドカードとは併用不可）。
app.use(
  "/api/*",
  cors({
    origin: (origin) => (isAllowedOrigin(origin) ? origin : undefined),
    credentials: true,
  }),
);

/**
 * 更新系リクエストの送信元検査（CSRF 対策）。CORS は他オリジンに応答を
 * 読ませないだけで処理は止めないため、プリフライトの要らない単純リクエスト
 * （text/plain の POST など）が他サイトから届くと、認証の無いローカル運用では
 * 帳簿を書き換えられてしまう。ブラウザが付ける Origin を見て、同一オリジン
 * （Sec-Fetch-Site か Host との一致）と許可オリジンだけを通す。Origin を付けない
 * クライアント（native アプリ・CLI・サーバー間の呼び出し）はそのまま通す。
 */
const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

function isSameOriginRequest(c: Context, origin: string): boolean {
  const fetchSite = c.req.header("sec-fetch-site");
  if (fetchSite === "same-origin") return true;
  try {
    const parsed = new URL(origin);
    if (isSecureDeployment(c) && parsed.protocol !== "https:") return false;
    return parsed.host === c.req.header("host");
  } catch {
    return false;
  }
}

async function csrfOriginGuard(c: Context, next: Next): Promise<Response | void> {
  const origin = c.req.header("origin");
  if (safeMethods.has(c.req.method) || origin === undefined) return next();
  if (isSameOriginRequest(c, origin) || isAllowedOrigin(origin)) return next();
  return c.json({ error: "許可されていない送信元からのリクエストです" }, 403);
}
app.use("/api/*", csrfOriginGuard);
app.use("/mcp", csrfOriginGuard);

// リクエストボディの上限（巨大ボディでのメモリ枯渇を防ぐ）。
// CSV 取込・領収書画像の PUT・MCP 経由の Base64 アップロードも同じ上限に揃える。
const uploadBodyLimit = bodyLimit({
  maxSize: MAX_UPLOAD_BYTES,
  onError: (c) => c.json({ error: "リクエストが大きすぎます（上限 25MB）" }, 413),
});
app.use("/api/*", uploadBodyLimit);
app.use("/mcp", uploadBodyLimit);

// 起動時初期化（テーブル自己修復）はバックグラウンドで進むため、
// DB を使う初回リクエストが初期化完了前に走ると失敗する。
// 完了を短時間だけ待ってから処理する（DB 未設定・疎通確認は待たない）。
/** リクエストがテーブル初期化の完了を待つ上限時間。 */
const TABLES_READY_WAIT_MS = 5000;

async function waitTablesReady(c: Context, next: Next): Promise<void> {
  if (c.req.path !== "/api/health" && isDatabaseConfigured() && !areTablesReady()) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        tablesReady(),
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, TABLES_READY_WAIT_MS);
        }),
      ]);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }
  await next();
}
app.use("/api/*", waitTablesReady);
app.use("/mcp", waitTablesReady);

/**
 * 認証ミドルウェア: セッション/APIキーからユーザーを解決し、テナント文脈を
 * 載せて後続を実行する。ETAX_AUTH_MODE=required（SaaS）のときは認証の無い
 * リクエストを 401 にする（/api/auth/* と /api/health は除く）。
 * API キーの発行・失効と2段階認証の設定は、API キーでは 403 にする。
 * 認証オフ（既定）のローカル運用では文脈だけ載せて素通しする。
 */
async function authMiddleware(c: Context, next: Next): Promise<Response | void> {
  const path = c.req.path;
  const isPublic =
    path.startsWith("/api/auth/") || path === "/api/health" || path === "/api/billing/webhook";
  const db = getDb();
  const credential = db ? await resolveRequestCredential(db, c) : undefined;
  if (credential === undefined) {
    if (authRequired() && !isPublic) {
      return c.json({ error: "ログインが必要です" }, 401);
    }
    return next();
  }
  if (credential.kind === "apiKey") {
    if (requiresSessionCredential(path)) {
      return c.json(
        { error: "この操作はAPIキーでは行えません。画面からログインして操作してください" },
        403,
      );
    }
    if (!isPublic && path.startsWith("/api/")) {
      const denial = apiKeyRestDenialReason(credential.apiKeyScope, c.req.method, path);
      if (denial !== null) {
        return c.json({ error: denial }, 403);
      }
    }
  }
  return runWithTenant(credential.userId, () => next(), {
    anonymous: credential.anonymous,
    // MCP の権限境界: API キー接続はキーのスコープに従う（未指定は none =
    // 操作不可）。セッション（本人）は読み書き可。
    mcpScope: credential.kind === "apiKey" ? (credential.apiKeyScope ?? "none") : "write",
  });
}
app.use("/api/*", authMiddleware);
app.use("/mcp", authMiddleware);

/**
 * AI 機能の制約ゲート: AI チャットと画像の自動判定（lib/accessProfile）を
 * API レベルで効かせる。どちらも匿名では不可。画像アップロード（保存・
 * 添付）自体は全プランで可能なため、ファイル系の受け口はここでは止めない。
 * 画面側の出し分けは補助で、制約の実効はここで担保する。
 */
async function capabilityGateMiddleware(c: Context, next: Next): Promise<Response | void> {
  const path = c.req.path;
  if (path === "/api/agent/chat" || path === "/api/settings/agent/test") {
    const reason = agentChatDenialReason();
    if (reason) return c.json({ error: reason }, 403);
  }
  if (path === "/api/receipts/analyze") {
    const reason = imageAnalysisDenialReason();
    if (reason) return c.json({ error: reason }, 403);
  }
  return next();
}
app.use("/api/*", capabilityGateMiddleware);

/**
 * プランゲート: SaaS モード（認証必須＋課金有効）のときだけ、XTX 出力などの
 * 有料機能は有効なプラン（active / trialing）を必須にする。
 * ローカル運用・課金未設定では制限しない。
 */
async function planGateMiddleware(c: Context, next: Next): Promise<Response | void> {
  if (!authRequired() || !billingEnabled()) return next();
  const db = getDb();
  if (!db) return c.json({ error: databaseUnavailableMessage }, 503);
  if (await hasActivePlan(db)) return next();
  return c.json({ error: "この機能は有料プラン（月額490円）への加入が必要です" }, 402);
}
app.use("/api/etax/*", planGateMiddleware);

app.route("/", healthRoutes);
app.route("/", authRoutes);
app.route("/", billingRoutes);
app.route("/", calcRoutes);
app.route("/", transactionsRoutes);
app.route("/", importsRoutes);
app.route("/", invoicesRoutes);
app.route("/", cashFlowRoutes);
app.route("/", agentRoutes);
app.route("/", classifyRoutes);
app.route("/", receiptsRoutes);
app.route("/", settingsRoutes);
app.route("/", filesRoutes);
app.route("/", freeeRoutes);
app.route("/", filingStatusRoutes);
app.route("/", filingSubmissionsRoutes);
app.route("/", filingSnapshotsRoutes);
app.route("/", filingInputsRoutes);
app.route("/", businessStartRoutes);
app.route("/", taxpayerRoutes);
app.route("/", fixedAssetsRoutes);
app.route("/", etaxRoutes);
app.route("/", mcpRoutes);

// OpenAPI ドキュメントの公開。全ルートの登録が済んだ後に載せる
// （ドキュメントは集約済みレジストリから生成する）。/api/* の認証
// ミドルウェアの対象外パスに置き、スペック自体は公開情報として返す。
app.get(OPENAPI_DOCUMENT_PATH, createGetOpenApiDocumentHandler(app));

// 画面（React のビルド成果物）を API と同一ポートで配信する。
// API ルートより後に登録するので、/api/* は上のルートが先に処理する。
// 画面の配信元。既定はソース配置（packages/web/dist）。
// デスクトップ同梱時は ETAX_WEB_ROOT で同梱先を指す。
const webDistRoot = process.env.ETAX_WEB_ROOT || join(import.meta.dir, "../../web/dist");
// Vite が生成するコンテンツハッシュ付き静的アセットは長期キャッシュ可能。
app.use("/assets/*", async (c, next) => {
  await next();
  if (c.res.status === 200) {
    c.res.headers.set("Cache-Control", "public, max-age=31536000, immutable");
  }
});
app.use("/*", serveStatic({ root: webDistRoot }));

/**
 * エラーは { error: string } 形式で返す。ユースケースは業務エラー・ストレージ・
 * DB の例外を個別に HTTP へ変換せずに投げ、ここでステータスを決める。
 * DB の例外は SQL 文とバインド値を含むので、応答は固定文言にしてログにだけ残す。
 */
/** バリデータが投げる、ボディの形式の不備を表す文言（利用者向けの文言へ置き換える）。 */
const bodyFormatErrors: ReadonlySet<string> = new Set([
  "Malformed JSON in request body",
  "Unsupported Media Type",
]);

app.onError((err, c) => {
  if (err instanceof HTTPException) {
    // JSON として読めない・JSON でないボディでバリデータが投げる文言は、他の不備と同じ文言にそろえる。
    const message = bodyFormatErrors.has(err.message) ? "JSONボディが必要です" : err.message;
    return c.json({ error: message }, err.status);
  }
  if (err instanceof BusinessError) return c.json({ error: err.message }, err.status);
  if (err instanceof StorageObjectNotFoundError) return c.json({ error: err.message }, 404);
  if (err instanceof StorageError) return c.json({ error: err.message }, 503);
  const dbErrorKind = databaseErrorKind(err);
  if (dbErrorKind !== null) {
    // SQL 文・バインド値（個人情報・機微情報を含む）をログに出さない。
    console.error(`DB エラー (${c.req.method} ${c.req.path}): ${formatSafeDbError(err)}`);
    return dbErrorKind === "input"
      ? c.json({ error: databaseInputErrorMessage }, 400)
      : c.json({ error: databaseFailureMessage }, 503);
  }
  const errSummary = err instanceof Error ? `${err.name}: ${err.message}` : "UnknownError";
  console.error(`未処理のエラー (${c.req.method} ${c.req.path}): ${errSummary}`);
  return c.json({ error: "Internal Server Error" }, 500);
});

// 未マッチ: /api/* は JSON の 404、それ以外の GET は画面の index.html
// （SPA フォールバック。dist が無い環境では JSON 404 のまま）。
app.notFound(async (c) => {
  if (!c.req.path.startsWith("/api/") && c.req.method === "GET") {
    const indexFile = Bun.file(join(webDistRoot, "index.html"));
    if (await indexFile.exists()) {
      return c.body(await indexFile.arrayBuffer(), 200, {
        "Content-Type": "text/html; charset=utf-8",
      });
    }
  }
  return c.json({ error: "not found" }, 404);
});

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
