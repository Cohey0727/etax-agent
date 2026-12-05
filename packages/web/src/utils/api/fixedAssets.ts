/**
 * fixedAssets.ts — 固定資産台帳の API 呼び出し。
 */
import * as sdk from "@etax/api-client";
import {
  DepreciationSummary,
  FixedAssetImageRecord,
  FixedAssetInput,
  FixedAssetRecord,
} from "@types";
import { dataOf, dataOrNull, isUploadableImageType, uploadViaPresignedUrl } from "./apiResult";

/** 固定資産の一覧を取得する。帳簿DBが未接続（503）の場合は null。 */
export async function fetchFixedAssets(): Promise<FixedAssetRecord[] | null> {
  const data = await dataOrNull(sdk.listFixedAssets());
  return data ? data.assets : null;
}

/** 指定年度の償却サマリを取得する。DB未接続の場合は null。 */
export async function fetchDepreciationSummary(year: number): Promise<DepreciationSummary | null> {
  return dataOrNull(sdk.getDepreciationSchedule({ query: { year } }));
}

/** 固定資産を1件登録する。 */
export async function createFixedAsset(input: FixedAssetInput): Promise<FixedAssetRecord> {
  const data = await dataOf(sdk.createFixedAsset({ body: input }));
  if (!data.asset) throw new Error("固定資産の登録に失敗しました");
  return data.asset;
}

/** 固定資産を1件更新する。 */
export async function updateFixedAsset(
  id: number,
  input: FixedAssetInput,
): Promise<FixedAssetRecord> {
  const data = await dataOf(sdk.updateFixedAsset({ path: { id }, body: input }));
  if (!data.asset) throw new Error("固定資産の更新に失敗しました");
  return data.asset;
}

/** 固定資産を1件削除する（添付画像も一緒に消える）。 */
export async function deleteFixedAsset(id: number): Promise<void> {
  await dataOf(sdk.deleteFixedAsset({ path: { id } }));
}

/** 固定資産の画像一覧を取得する（表示用URLつき）。 */
export async function fetchFixedAssetImages(assetId: number): Promise<FixedAssetImageRecord[]> {
  const data = await dataOf(sdk.listFixedAssetImages({ path: { id: assetId } }));
  return data.images;
}

/** 画像を固定資産へ添付する。署名付きURLでストレージへ直接アップロードし、完了後に台帳へ登録する。 */
export async function uploadFixedAssetImage(
  assetId: number,
  file: File,
): Promise<FixedAssetImageRecord> {
  if (!isUploadableImageType(file.type)) {
    throw new Error("対応していないファイル形式です（JPEG / PNG / WebP / GIF のみ）");
  }
  const fileId = await uploadViaPresignedUrl(file, "fixed_asset");
  const data = await dataOf(
    sdk.attachFixedAssetImage({ path: { id: assetId }, body: { file_id: fileId } }),
  );
  if (!data.image) throw new Error("画像の添付に失敗しました");
  return data.image;
}

/** 固定資産の画像を1件取り外す（実体も削除される）。 */
export async function deleteFixedAssetImage(assetId: number, fileId: string): Promise<void> {
  await dataOf(sdk.detachFixedAssetImage({ path: { id: assetId, fileId } }));
}
