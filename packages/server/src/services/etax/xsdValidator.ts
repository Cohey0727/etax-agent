/**
 * xsdValidator.ts — 生成した XTX の公式 XML スキーマ検証（services/etax）。
 *
 * XTX 生成時に常時実行する。検証エンジンは libxml2-wasm（libxml2 の
 * WebAssembly 版）で、プロセス内で同期的に動く。公式 XSD は shared の
 * assets/etax-xsd に同梱し、環境変数 ETAX_XSD_DIR があればそちらを
 * 優先する。XSD の schemaLocation による相対参照は、実ファイル
 * システムを読む input provider 経由で解決する。コンパイル済み
 * スキーマは再利用のためキャッシュする。
 *
 * 結果は3値で返す:
 * - valid: 公式スキーマを通った
 * - invalid: スキーマ違反（生成を止める。理由は errors に入る）
 * - unavailable: 検証できなかった（XSD 未同梱・スキーマのコンパイル
 *   失敗など）。呼び出し側は必ず警告として表面化させること
 *   （無言スキップ禁止）。
 *   例: 所得税2026年分の RKO0010-260.xsd は令和9年1月受付開始分で
 *   公開予定のため、公開までは同梱できず unavailable になる。
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  XmlDocument,
  XmlParseError,
  XmlValidateError,
  XsdValidator,
} from "libxml2-wasm";
import { xmlRegisterFsInputProviders } from "libxml2-wasm/lib/nodejs.mjs";

export type XtxXsdValidation =
  | { kind: "valid" }
  | { kind: "invalid"; errors: string[] }
  | { kind: "unavailable"; reason: string };

/** 生成した XTX が公式スキーマに適合しなかったことを表すエラー。 */
export class XtxXsdInvalidError extends Error {
  readonly errors: string[];

  constructor(errors: string[]) {
    super(`生成したXTXが公式XMLスキーマに適合しませんでした: ${errors.slice(0, 3).join(" / ")}`);
    this.name = "XtxXsdInvalidError";
    this.errors = errors;
  }
}

/**
 * 生成ユースケース向けの入口: 検証を通れば警告なし（null）、
 * 検証できなければ警告文を返し、スキーマ違反なら XtxXsdInvalidError
 * を投げる（呼び出し側で 400 に変換して生成を止める）。
 */
export async function xsdWarningOrThrow(xtx: string): Promise<string | null> {
  const result = await validateXtxWithOfficialXsd(xtx);
  if (result.kind === "valid") return null;
  if (result.kind === "invalid") throw new XtxXsdInvalidError(result.errors);
  return result.reason;
}

/** 手続ルート要素のプレフィックス → XSD フォルダ名。 */
const PROCEDURE_FOLDERS: Record<string, string> = {
  RKO: "shotoku",
  RSH: "shohi",
};

/**
 * XTX の手続ルート要素（例: <RKO0010 VR="25.0.1"）から、対応する公式
 * XSD の相対パス（例: shotoku/RKO0010-250.xsd）を決める。ファイル名の
 * 末尾3桁は手続 VR の上位2要素（25.0.1 → 250、26.0.0 → 260）。
 * 手続要素が見つからなければ null。
 */
export function etaxSchemaRelativePath(xtx: string): string | null {
  const match = /<((?:RKO|RSH)\d{4})\s+VR="(\d+)\.(\d+)\./.exec(xtx);
  if (!match) return null;
  const procedure = match[1]!;
  const folder = PROCEDURE_FOLDERS[procedure.slice(0, 3)];
  if (!folder) return null;
  return `${folder}/${procedure}-${match[2]}${match[3]}.xsd`;
}

/** 同梱 XSD ディレクトリ（shared パッケージの assets）。 */
function bundledXsdDir(): string {
  return join(import.meta.dir, "../../../../shared/assets/etax-xsd");
}

/**
 * 使用する XSD ディレクトリを決める。ETAX_XSD_DIR があればそちら、
 * 無ければ同梱資産。どちらも存在しなければ null。
 */
export function resolveEtaxXsdDir(): string | null {
  const fromEnv = process.env.ETAX_XSD_DIR;
  if (fromEnv) return existsSync(fromEnv) ? fromEnv : null;
  const bundled = bundledXsdDir();
  return existsSync(bundled) ? bundled : null;
}

let inputProviderRegistered = false;

/** XSD の相対参照を実ファイルシステムから解決するための登録（初回のみ）。 */
function ensureInputProvider(): void {
  if (inputProviderRegistered) return;
  xmlRegisterFsInputProviders();
  inputProviderRegistered = true;
}

/**
 * コンパイル済みスキーマのキャッシュ。スキーマ文書はバリデータが
 * 参照し続けるため、バリデータと一緒にプロセスの生存期間中保持する。
 */
const validatorCache = new Map<string, XsdValidator>();

function compiledValidator(xsdDir: string, relativePath: string): XsdValidator {
  const key = `${xsdDir}::${relativePath}`;
  const cached = validatorCache.get(key);
  if (cached) return cached;
  const schemaPath = join(xsdDir, relativePath);
  const schemaDoc = XmlDocument.fromString(readFileSync(schemaPath, "utf-8"), {
    url: schemaPath,
  });
  try {
    const validator = XsdValidator.fromDoc(schemaDoc);
    validatorCache.set(key, validator);
    return validator;
  } catch (e) {
    schemaDoc.dispose();
    throw e;
  }
}

function errorMessages(error: XmlParseError | XmlValidateError): string[] {
  const messages = error.details
    .map((detail) => detail.message.trim())
    .filter((message) => message.length > 0);
  return messages.length > 0 ? messages : [error.message];
}

/** 生成直後の XTX を公式スキーマで検証する。 */
export async function validateXtxWithOfficialXsd(xtx: string): Promise<XtxXsdValidation> {
  const relativePath = etaxSchemaRelativePath(xtx);
  if (!relativePath) {
    return { kind: "unavailable", reason: "XTXから手続とバージョンを特定できませんでした" };
  }
  const xsdDir = resolveEtaxXsdDir();
  if (!xsdDir) {
    return {
      kind: "unavailable",
      reason: "公式XMLスキーマ（XSD）が配置されていないため、スキーマ検証を行えませんでした",
    };
  }
  if (!existsSync(join(xsdDir, relativePath))) {
    return {
      kind: "unavailable",
      reason: `公式XMLスキーマ ${relativePath} が未同梱のため、スキーマ検証を行えませんでした（未公開の年分では公開後に同梱されます）`,
    };
  }
  ensureInputProvider();
  let validator: XsdValidator;
  try {
    validator = compiledValidator(xsdDir, relativePath);
  } catch (e) {
    return {
      kind: "unavailable",
      reason: `公式XMLスキーマ ${relativePath} を読み込めなかったため、スキーマ検証を行えませんでした: ${e instanceof Error ? e.message : String(e)}`,
    };
  }
  let doc: XmlDocument;
  try {
    doc = XmlDocument.fromString(xtx);
  } catch (e) {
    // XML として解析できない生成物はスキーマ違反として扱う。
    if (e instanceof XmlParseError) return { kind: "invalid", errors: errorMessages(e) };
    throw e;
  }
  try {
    validator.validate(doc);
    return { kind: "valid" };
  } catch (e) {
    if (e instanceof XmlValidateError) return { kind: "invalid", errors: errorMessages(e) };
    throw e;
  } finally {
    doc.dispose();
  }
}
