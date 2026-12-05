/**
 * common.ts — 共通スキーマ（schemas）。
 *
 * ErrorSchema: エラーレスポンスは `{ error }` 形式（web / native / 外部利用者が
 * error を文言として読む）。
 */
import { taxParametersByYear } from "@etax/shared";
import { z } from "@hono/zod-openapi";

export const ErrorSchema = z
  .object({
    error: z.string(),
  })
  .openapi("ErrorResponse");

export type ErrorResponse = z.infer<typeof ErrorSchema>;

/** 削除・取り外しなど、結果を文言だけで返す操作の応答。 */
export const MessageResponseSchema = z.object({ message: z.string() }).openapi("MessageResponse");

/** 税務パラメータを定義している年分。所得税額の計算と申告データの出力はこの年分だけを受ける。 */
export const TaxYearSchema = z
  .number()
  .int()
  .refine((year) => Object.hasOwn(taxParametersByYear, year))
  .openapi("TaxYear");

/** 暦として存在する日付（YYYY-MM-DD。13月・2月30日・平年の2月29日は通さない）。 */
export const CalendarDateSchema = z.iso.date().openapi("CalendarDate");

/** 取引の収入区分。 */
export const IncomeTypeSchema = z.enum(["business", "real_estate", "other"]).openapi("IncomeType");

/** PostgreSQL の integer 列の範囲。ID や金額をこの範囲で受け、範囲外を DB エラーにしない。 */
export const MIN_INT4 = -2_147_483_648;
export const MAX_INT4 = 2_147_483_647;

/** パスで受ける数値 ID（文字列で届くので受け取り時に数値にする）。 */
export const IdSchema = z.coerce.number().int().positive().max(MAX_INT4).openapi("Id");

/** パスで受ける対象年（西暦）。申告ステータス・提出の記録・納税者情報などの年度別の保存に使う。 */
export const YearSchema = z.coerce.number().int().min(1900).max(2200).openapi("Year");

/** ストレージのファイルID（UUID 形式に限定し、キーインジェクション・パストラバーサルを防ぐ）。 */
export const FileIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/)
  .openapi("FileId");

/** ファイルの中身（バイト列）。PDF・画像などバイナリの応答に使う。 */
export const BinaryFileSchema = z.string().openapi("BinaryFile", { format: "binary" });

/** 変更履歴の操作（登録・訂正・削除）。 */
export const HistoryActionSchema = z
  .enum(["created", "updated", "deleted"])
  .openapi("HistoryAction");
