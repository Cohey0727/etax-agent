/**
 * imageCompression.ts — 保存前画像圧縮のポリシーと実装（lib）。
 *
 * 証憑・固定資産画像などのアップロードは、ストレージへ保存する前に
 * ここで一律に圧縮する（保存経路の共通処理は gateways/storageGateway）。
 * 証憑の可読性を損なわない範囲で、寸法の上限と JPEG 再エンコードで
 * 容量を抑える。圧縮自体は失敗しても元データを返し（警告をログに
 * 残す）、サイズ上限の判定は保存経路が行う: 圧縮後のサイズが上限を
 * 超える場合は保存せずエラーになる。
 */
import sharp from "sharp";
import { normalizeContentType } from "./uploadTypes";

/** 圧縮後の長辺の上限（ピクセル）。これ以下には拡大しない。 */
export const IMAGE_COMPRESSION_MAX_EDGE_PX = 2560;
/** デコード時のピクセル数上限（圧縮爆弾による OOM 防止）。 */
export const IMAGE_COMPRESSION_MAX_INPUT_PIXELS = 40_000_000;

/** JPEG 再エンコードの品質。 */
export const IMAGE_COMPRESSION_JPEG_QUALITY = 80;

/** 圧縮対象の Content-Type。GIF（アニメーション）と SVG は対象外。 */
const COMPRESSIBLE_CONTENT_TYPES: ReadonlySet<string> = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export interface CompressedImage {
  data: Uint8Array;
  contentType: string;
}

/**
 * 保存用に画像を圧縮する。対象外の形式・圧縮で大きくなる場合・
 * 圧縮に失敗した場合は、元データをそのまま返す。
 * 返る contentType は実際に保存すべき形式（JPEG 化した場合は
 * image/jpeg、元を保った場合は入力の正規化済み形式）。
 */
export async function compressImageForStorage(
  data: Uint8Array,
  contentType: string,
): Promise<CompressedImage> {
  const normalized = normalizeContentType(contentType);
  const original: CompressedImage = { data, contentType: normalized || contentType };
  if (!COMPRESSIBLE_CONTENT_TYPES.has(normalized) || data.length === 0) {
    return original;
  }
  try {
    const compressed = await sharp(data, {
      limitInputPixels: IMAGE_COMPRESSION_MAX_INPUT_PIXELS,
      sequentialRead: true,
    })
      .rotate()
      .resize({
        width: IMAGE_COMPRESSION_MAX_EDGE_PX,
        height: IMAGE_COMPRESSION_MAX_EDGE_PX,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: IMAGE_COMPRESSION_JPEG_QUALITY })
      .toBuffer();
    // 圧縮結果が元より大きくなる場合は元を保存する（小さな画像の
    // 再エンコードで容量が増えるのを防ぐ）。
    if (compressed.length >= data.length) {
      return original;
    }
    return { data: new Uint8Array(compressed), contentType: "image/jpeg" };
  } catch (e) {
    console.warn(
      `[storage] 画像の圧縮に失敗したため元データを保存します: ${e instanceof Error ? e.message : String(e)}`,
    );
    return original;
  }
}
