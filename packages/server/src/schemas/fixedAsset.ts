/**
 * fixedAsset.ts — 固定資産台帳エンドポイントのスキーマ（schemas）。
 */
import { z } from "@hono/zod-openapi";
import { CalendarDateSchema, FileIdSchema, IdSchema, MAX_INT4 } from "./common";

export const DepreciationMethodSchema = z
  .enum(["straight_line", "declining_balance", "lump_sum", "small_special"])
  .openapi("DepreciationMethod");

/** 固定資産の所得区分。 */
export const FixedAssetIncomeTypeSchema = z
  .enum(["business", "real_estate", "agriculture"])
  .openapi("FixedAssetIncomeType");

export const FixedAssetSchema = z
  .object({
    id: z.number(),
    name: z.string(),
    quantity: z.string(),
    income_type: FixedAssetIncomeTypeSchema,
    acquisition_date: z.string(),
    service_start_date: z.string().nullable(),
    cost: z.number(),
    useful_life_years: z.number(),
    method: DepreciationMethodSchema,
    business_ratio_percent: z.number(),
    disposed_date: z.string().nullable(),
    created_at: z.string(),
    updated_at: z.string(),
  })
  .openapi("FixedAsset");

export type FixedAssetResponse = z.infer<typeof FixedAssetSchema>;

export const FixedAssetIdParamSchema = z.object({ id: IdSchema }).openapi("FixedAssetIdParam");

export const CreateFixedAssetRequestSchema = z
  .object({
    name: z.string().min(1),
    quantity: z.string().optional(),
    income_type: FixedAssetIncomeTypeSchema.optional(),
    acquisition_date: CalendarDateSchema,
    service_start_date: z.union([CalendarDateSchema, z.null()]).optional(),
    cost: z.number().int().positive().max(MAX_INT4),
    useful_life_years: z.number().int().min(1).max(100),
    method: DepreciationMethodSchema.optional(),
    // DB 列は integer。小数を許すと保存時に型エラー（503）になるため、
    // ここで整数として検証して 400 で返す。
    business_ratio_percent: z.number().int().min(0).max(100).optional(),
    disposed_date: z.union([CalendarDateSchema, z.null()]).optional(),
  })
  .openapi("CreateFixedAssetRequest");

export type CreateFixedAssetRequest = z.infer<typeof CreateFixedAssetRequestSchema>;

export const UpdateFixedAssetRequestSchema =
  CreateFixedAssetRequestSchema.partial().openapi("UpdateFixedAssetRequest");

export type UpdateFixedAssetRequest = z.infer<typeof UpdateFixedAssetRequestSchema>;

export const FixedAssetListResponseSchema = z
  .object({ assets: z.array(FixedAssetSchema) })
  .openapi("FixedAssetListResponse");

export type FixedAssetListResponse = z.infer<typeof FixedAssetListResponseSchema>;

export const SingleFixedAssetResponseSchema = z
  .object({ asset: z.union([FixedAssetSchema, z.null()]) })
  .openapi("SingleFixedAssetResponse");

export type SingleFixedAssetResponse = z.infer<typeof SingleFixedAssetResponseSchema>;

export const FixedAssetImageSchema = z
  .object({
    id: z.number(),
    asset_id: z.number(),
    file_id: z.string(),
    mime_type: z.string(),
    /** 表示用URL。署名付きURL（s3）か、自前配信エンドポイントのパス（local）。 */
    url: z.string(),
    created_at: z.string(),
  })
  .openapi("FixedAssetImage");

export type FixedAssetImageResponse = z.infer<typeof FixedAssetImageSchema>;

export const AttachFixedAssetImageRequestSchema = z
  .object({
    /** アップロード時に発行されたファイルID。実体はストレージに直アップロード済み。 */
    file_id: FileIdSchema,
  })
  .openapi("AttachFixedAssetImageRequest");

export type AttachFixedAssetImageRequest = z.infer<typeof AttachFixedAssetImageRequestSchema>;

export const FixedAssetImageListResponseSchema = z
  .object({ images: z.array(FixedAssetImageSchema) })
  .openapi("FixedAssetImageListResponse");

export type FixedAssetImageListResponse = z.infer<typeof FixedAssetImageListResponseSchema>;

export const SingleFixedAssetImageResponseSchema = z
  .object({ image: z.union([FixedAssetImageSchema, z.null()]) })
  .openapi("SingleFixedAssetImageResponse");

export type SingleFixedAssetImageResponse = z.infer<typeof SingleFixedAssetImageResponseSchema>;

export const FixedAssetImageFileIdParamSchema = z
  .object({ fileId: FileIdSchema })
  .openapi("FixedAssetImageFileIdParam");

export const FixedAssetImageParamsSchema = z
  .object({ id: IdSchema, fileId: FileIdSchema })
  .openapi("FixedAssetImageParams");

export const DepreciationYearQuerySchema = z
  .object({ year: z.coerce.number().int().min(1900).max(2100) })
  .openapi("DepreciationYearQuery");

export const DepreciationRowSchema = z
  .object({
    asset_id: z.number(),
    name: z.string(),
    income_type: FixedAssetIncomeTypeSchema,
    year: z.number(),
    months: z.number(),
    opening_book_value: z.number(),
    basis_amount: z.number(),
    rate: z.number(),
    guarantee_amount: z.number().nullable(),
    ordinary: z.number(),
    deductible: z.number(),
    closing_book_value: z.number(),
  })
  .openapi("DepreciationRow");

export const DepreciationScheduleResponseSchema = z
  .object({
    year: z.number(),
    rows: z.array(DepreciationRowSchema),
    /** 所得区分ごとの必要経費算入額の合計 */
    deductible_totals: z.object({
      business: z.number(),
      real_estate: z.number(),
      agriculture: z.number(),
    }),
    /** 少額特例の年間上限（300万円）の使用状況 */
    small_special: z.object({
      total: z.number(),
      cap: z.number(),
      exceeded: z.boolean(),
    }),
  })
  .openapi("DepreciationScheduleResponse");

export type DepreciationScheduleResponse = z.infer<typeof DepreciationScheduleResponseSchema>;
