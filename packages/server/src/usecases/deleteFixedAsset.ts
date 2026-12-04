/**
 * deleteFixedAsset.ts — 固定資産の削除ユースケース（usecases）。DB必須。
 * 台帳からの完全な誤登録の削除用。除却・売却は disposed_date の更新で表す。
 */
import { createRoute, RouteHandler } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { createStorageClient, fixedAssetObjectKey } from "../gateways/storageGateway";
import { loadStorageConfig } from "../lib/config";
import { requireDb } from "../lib/errors";
import { deleteFixedAssetWithImages } from "../repositories/fixedAssetRepository";
import { ErrorSchema, MessageResponseSchema } from "../schemas/common";
import { FixedAssetIdParamSchema } from "../schemas/fixedAsset";

export const deleteFixedAssetRoute = createRoute({
  method: "delete",
  path: "/api/fixed-assets/{id}",
  operationId: "deleteFixedAsset",
  tags: ["FixedAssets"],
  summary: "固定資産を削除（DB必須）",
  request: { params: FixedAssetIdParamSchema },
  responses: {
    200: {
      content: { "application/json": { schema: MessageResponseSchema } },
      description: "削除した",
    },
    404: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "対象の固定資産が無い",
    },
    503: {
      content: { "application/json": { schema: ErrorSchema } },
      description: "DB未設定または接続不可",
    },
  },
});

export const deleteFixedAssetHandler: RouteHandler<typeof deleteFixedAssetRoute> = async (c) => {
  const db = requireDb();
  const { id } = c.req.valid("param");
  const { deleted, imageFileIds } = await deleteFixedAssetWithImages(db, id);
  if (!deleted) throw new HTTPException(404, { message: "固定資産が見つかりません" });
  const storage = createStorageClient(loadStorageConfig());
  for (const fileId of imageFileIds) {
    await storage.deleteObject(fixedAssetObjectKey(fileId)).catch(() => undefined);
  }
  return c.json({ message: "削除しました" }, 200);
};
