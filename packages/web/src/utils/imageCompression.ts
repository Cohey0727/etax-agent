/**
 * imageCompression.ts — アップロード前の画像圧縮（utils）。
 *
 * サーバーの保存前圧縮と同じ条件（長辺 2560px・JPEG 品質 80）で、
 * アップロード前にブラウザ側で圧縮する。圧縮できない環境・形式では
 * 元ファイルをそのまま返す（サイズ上限の判定はサーバー側が行う）。
 */

/** 圧縮後の長辺の上限（ピクセル）。サーバーの保存前圧縮と同値。 */
const MAX_EDGE_PX = 2560;

/** JPEG 再エンコードの品質（0〜1）。サーバーの保存前圧縮と同値。 */
const JPEG_QUALITY = 0.8;

/** 圧縮対象の Content-Type。GIF（アニメーション）と PDF は対象外。 */
const COMPRESSIBLE_TYPES: ReadonlySet<string> = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

/**
 * アップロード用に画像を圧縮する。対象外の形式・圧縮で大きくなる
 * 場合・圧縮に失敗した場合は、元ファイルをそのまま返す。
 * 返る Blob の type は実際に送る形式（JPEG 化した場合は image/jpeg）。
 */
export async function compressImageForUpload(file: File): Promise<Blob> {
  if (!COMPRESSIBLE_TYPES.has(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    try {
      const scale = Math.min(1, MAX_EDGE_PX / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) return file;
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY);
      });
      // 圧縮結果が元より大きくなる場合は元を送る（小さな画像の
      // 再エンコードで容量が増えるのを防ぐ）。
      if (!blob || blob.size >= file.size) return file;
      return blob;
    } finally {
      bitmap.close();
    }
  } catch {
    return file;
  }
}
