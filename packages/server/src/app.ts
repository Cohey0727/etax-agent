/**
 * app.ts — API アプリの組み立て（ミドルウェア・ルート・エラー処理・画面配信）。
 *
 * 起動（ポート・バックグラウンド処理・終了処理）は index.ts が受け持つ。ここは
 * 副作用を持たないため、OpenAPI 定義の書き出しやテストから読み込める。
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import { Context, Next } from "hono";
import { serveStatic } from "hono/bun";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { join } from "node:path";
import { areTablesReady, getDb, isDatabaseConfigured, tablesReady } from "./lib/db";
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
import { StorageError, StorageObjectNotFoundError } from "./gateways/storageGateway";
import { hasActivePlan } from "./repositories/subscriptionRepository";
import { authRequired, runWithTenant } from "./lib/tenantContext";
import {
  apiKeyRestDenialReason,
  requiresSessionCredential,
  resolveRequestCredential,
} from "./services/auth/authSession";
import {
  OPENAPI_DOCUMENT_PATH,
  API_DOCS_PATH,
  buildOpenApiDocument,
  createGetApiDocsHandler,
  createGetOpenApiDocumentHandler,
} from "./usecases/getOpenApiDocument";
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
import { registerMcpApp } from "./services/mcp/mcpApp";
import { isInternalRequest } from "./lib/internalRequest";
import receiptsRoutes from "./routes/receipts";
import settingsRoutes from "./routes/settings";
import taxpayerRoutes from "./routes/taxpayer";
import transactionsRoutes from "./routes/transactions";

// 子ルートのバリデーション失敗も、個別のフックが無ければこの defaultHook で
// { error } 形式の 400 にする（子アプリは親の defaultHook を辿る）。
export const app = new OpenAPIHono({ defaultHook: defaultValidationHook });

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
  // MCP ツールからの内部リクエストは、呼び出し元の MCP 接続で認証・スコープの
  // 判定を済ませ、テナント文脈も引き継いでいる。
  if (isInternalRequest()) return next();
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
app.get(API_DOCS_PATH, createGetApiDocsHandler(app));

// MCP ツールは OpenAPI 定義から生成し、REST ルートを内部リクエストで呼ぶ。
registerMcpApp({
  fetch: (request) => app.fetch(request),
  openApiDocument: () => buildOpenApiDocument(app),
});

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
