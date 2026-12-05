/**
 * validationHook.ts — zod-openapi のバリデーション失敗を `{ error: string }`
 * 形式の 400 レスポンスへ変換するフック（lib）。
 *
 * フレームワーク既定の応答は error が zod エラーのオブジェクトで、画面は
 * 文言として表示できない。ルートアプリの defaultHook に defaultValidationHook
 * を置いて全ルートに効かせ、エンドポイント固有の文言が要るルートだけ
 * validationHook(messageFor) を個別に渡す。
 */
import { taxParametersByYear } from "@etax/shared";
import { Hook } from "@hono/zod-openapi";
import { Env } from "hono";
import { HTTPException } from "hono/http-exception";

/**
 * バリデーション失敗時の文言を決めるフックを作る。
 * messageFor には issue のパス（"." 連結文字列）一覧と、検証対象（json / param / query 等）が渡される。
 * 失敗は HTTPException（既定 400）で投げ、app.onError が `{ error }` の応答にする。
 */
export function validationHook<T, E extends Env, P extends string>(
  messageFor: (issuePaths: string[], target: string) => string,
  status: 400 | 404 = 400,
): Hook<T, E, P, undefined> {
  return (result) => {
    if (result.success) return undefined;
    const issuePaths = result.error.issues.map((issue) =>
      issue.path.map((p) => String(p)).join("."),
    );
    throw new HTTPException(status, { message: messageFor(issuePaths, result.target) });
  };
}

/** 失敗した項目名を並べた文言。項目を指さない失敗はボディ全体の不備とみなす。 */
export function defaultValidationMessage(issuePaths: string[]): string {
  const named = [...new Set(issuePaths.filter((path) => path !== ""))];
  return named.length > 0 ? `${named.join("・")} が不正です` : "JSONボディが必要です";
}

/** 年分（TaxYearSchema）を受けるルートの文言。年分以外の不備はボディ全体の不備とみなす。 */
export function taxYearValidationMessage(issuePaths: string[]): string {
  if (issuePaths.includes("year")) {
    return `year は対応年分（${Object.keys(taxParametersByYear).join(", ")}）で指定してください`;
  }
  return "JSONボディが必要です";
}

/**
 * ボディの項目が不正なときの文言を1つに決めたフック。ボディ自体が無い・JSON で
 * ないとき（項目を指さない失敗）は「JSONボディが必要です」にし、パスやクエリの
 * 不備は既定の文言（項目名を並べる）にする。
 */
export function bodyValidationHook(message: string) {
  return validationHook((issuePaths, target) => {
    if (target !== "json") return defaultValidationMessage(issuePaths);
    return issuePaths.some((path) => path !== "") ? message : "JSONボディが必要です";
  });
}

/** 個別の文言を持たないルートに使う defaultHook。 */
export const defaultValidationHook = validationHook(defaultValidationMessage);
