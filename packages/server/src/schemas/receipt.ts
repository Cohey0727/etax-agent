/**
 * receipt.ts — 領収書画像の解析APIのスキーマ（schemas）。
 *
 * 解析依頼は2経路ある:
 *   1. fileId: 署名付きURLでストレージへ直アップロード済みのファイルを指定する。
 *   2. imageBase64 + mimeType: 画像を直接渡す（ストレージ未設定時のフォールバック）。
 * どちらか一方を指定する（ハンドラ側で検証する）。
 */
import { z } from "@hono/zod-openapi";
import { AccountClassificationSchema } from "./classify";
import { FileIdSchema, IdSchema } from "./common";
import { UploadableImageMimeTypeSchema } from "./file";

export const AnalyzeReceiptRequestSchema = z
  .object({
    /** 署名付きURLでアップロード済みのファイルID。 */
    fileId: FileIdSchema.optional(),
    /** 画像の Base64（data: プレフィックスなし）。fileId と排他。 */
    imageBase64: z.string().min(1).optional(),
    mimeType: UploadableImageMimeTypeSchema.optional(),
  })
  .openapi("AnalyzeReceiptRequest");

/** 読み取り値の出所。ai = サーバー側AIの自動判定、ocr = 軽量OCRの候補、manual = 利用者側で付けた値の登録。 */
export const ReceiptExtractionSourceSchema = z
  .enum(["ai", "ocr", "manual"])
  .openapi("ReceiptExtractionSource");

export type ReceiptExtractionSource = z.infer<typeof ReceiptExtractionSourceSchema>;

export const AnalyzeReceiptResponseSchema = z
  .object({
    date: z.string().nullable(),
    amount: z.number().nullable(),
    payee: z.string(),
    description: z.string(),
    classification: AccountClassificationSchema,
    /** 読み取り値の出所（記録が古い証憑では欠けることがある）。 */
    extractionSource: ReceiptExtractionSourceSchema.optional(),
  })
  .openapi("AnalyzeReceiptResponse");

export type AnalyzeReceiptResponse = z.infer<typeof AnalyzeReceiptResponseSchema>;

/**
 * 証憑の読み取り結果の登録。アップロード済みの画像（fileId）に対して、
 * 利用者側（MCP で接続した自分の AI 等）が読み取った日付・金額・支払先・
 * 摘要をそのまま証憑台帳へ記録する。サーバー側の判定は行わない。
 */
export const RegisterReceiptRequestSchema = z
  .object({
    /** 署名付きURLでアップロード済みのファイルID。 */
    fileId: z
      .string()
      .regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/),
    /** 日付（YYYY-MM-DD）。読み取れていなければ null。 */
    date: z.string().nullable().optional(),
    /** 合計金額（税込・円・正の数）。読み取れていなければ null。 */
    amount: z.number().nullable().optional(),
    /** 支払先（店名・発行者）。 */
    payee: z.string().optional(),
    /** 摘要（品目の要約）。 */
    description: z.string().optional(),
    /** 勘定科目（判定済みのものがあれば）。 */
    category: z.string().optional(),
  })
  .openapi("RegisterReceiptRequest");

export type RegisterReceiptRequest = z.infer<typeof RegisterReceiptRequestSchema>;

/** 証憑レコード（解析結果と紐付け先の取引）。 */
export const ReceiptSchema = z
  .object({
    id: z.number(),
    file_id: z.string(),
    mime_type: z.string(),
    extracted: z.union([AnalyzeReceiptResponseSchema, z.null()]),
    transaction_id: z.number().nullable(),
    created_at: z.string(),
    updated_at: z.string(),
    /** 証憑の中身（画像・PDF）を取得する URL。 */
    content_url: z.string(),
  })
  .openapi("Receipt");

export type ReceiptResponse = z.infer<typeof ReceiptSchema>;

export const ReceiptListResponseSchema = z
  .object({ receipts: z.array(ReceiptSchema) })
  .openapi("ReceiptListResponse");

export type ReceiptListResponse = z.infer<typeof ReceiptListResponseSchema>;

export const SingleReceiptResponseSchema = z
  .object({ receipt: z.union([ReceiptSchema, z.null()]) })
  .openapi("SingleReceiptResponse");

export type SingleReceiptResponse = z.infer<typeof SingleReceiptResponseSchema>;

export const ReceiptFileIdParamSchema = z
  .object({ fileId: FileIdSchema })
  .openapi("ReceiptFileIdParam");

export const LinkReceiptRequestSchema = z
  .object({ transaction_id: z.number().int().positive() })
  .openapi("LinkReceiptRequest");

export type LinkReceiptRequest = z.infer<typeof LinkReceiptRequestSchema>;

export const ReceiptIdParamSchema = z.object({ id: IdSchema }).openapi("ReceiptIdParam");

export type ReceiptIdParam = z.infer<typeof ReceiptIdParamSchema>;

/** 証憑の変更履歴1件（登録・訂正・紐付けの記録）。 */
export const ReceiptHistoryEntrySchema = z
  .object({
    id: z.number(),
    receipt_id: z.number(),
    action: z.enum(["created", "updated", "linked", "unlinked"]).openapi("ReceiptHistoryAction"),
    before: z.union([ReceiptSchema, z.null()]),
    after: z.union([ReceiptSchema, z.null()]),
    created_at: z.string(),
  })
  .openapi("ReceiptHistoryEntry");

export type ReceiptHistoryEntryResponse = z.infer<typeof ReceiptHistoryEntrySchema>;

export const ListReceiptHistoryResponseSchema = z
  .object({
    count: z.number(),
    history: z.array(ReceiptHistoryEntrySchema),
  })
  .openapi("ReceiptHistoryList");

export type ListReceiptHistoryResponse = z.infer<typeof ListReceiptHistoryResponseSchema>;

/**
 * 証憑の検索条件（電子帳簿保存法の検索要件: 日付・金額・取引先）。
 * 解析結果（extracted）の項目で絞り込む。範囲指定とキーワードは組み合わせて使える。
 * 不正な値は未指定として扱う。
 */
export const ListReceiptsQuerySchema = z
  .object({
    date_from: z.string().optional().catch(undefined).openapi({ type: "string" }),
    date_to: z.string().optional().catch(undefined).openapi({ type: "string" }),
    amount_min: z.coerce.number().optional().catch(undefined).openapi({ type: "number" }),
    amount_max: z.coerce.number().optional().catch(undefined).openapi({ type: "number" }),
    payee: z.string().optional().catch(undefined).openapi({ type: "string" }),
  })
  .openapi("ListReceiptsQuery");

export type ListReceiptsQuery = z.infer<typeof ListReceiptsQuerySchema>;
