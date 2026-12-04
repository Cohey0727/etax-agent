/**
 * imageCompression.test.ts — 保存前画像圧縮（local ストレージ経由）。
 *
 * ストレージの save が共通で圧縮を通すことを、実物の画像バイトで担保する:
 * 大きな画像は長辺が上限以下になり容量が減る、小さな画像は寸法を保つ、
 * 圧縮で大きくなる場合は元を保つ、GIF・PDF は素通りする、壊れた画像は
 * 圧縮に失敗しても元がそのまま保存される。圧縮後もサイズの上限を超える
 * 場合は保存されずエラーになる。
 */
import { afterAll, describe, expect, test } from "bun:test";
import { randomFillSync } from "node:crypto";
import { join } from "node:path";
import sharp from "sharp";
import { createTempDir } from "./testEnv";
import {
  createStorageClient,
  StorageClient,
  StorageError,
} from "../src/gateways/storageGateway";
import { IMAGE_COMPRESSION_MAX_EDGE_PX } from "../src/lib/imageCompression";
import { MAX_UPLOAD_BYTES, UPLOAD_TOO_LARGE_MESSAGE } from "../src/lib/uploadTypes";

const tempDir = createTempDir("etax-image-compression-");
const dataDir = tempDir.dir;
afterAll(() => {
  tempDir.cleanup();
});

function createLocalStorage(): StorageClient {
  return createStorageClient({
    driver: "local",
    filesDir: join(dataDir, "files"),
    s3: null,
    configured: true,
  });
}

/** ノイズ画像の raw バッファ（圧縮が効きにくい＝大きなファイルになる）。 */
function noiseRaw(width: number, height: number): Buffer {
  const buffer = Buffer.alloc(width * height * 3);
  randomFillSync(buffer);
  return buffer;
}

async function noiseJpeg(width: number, height: number, quality: number): Promise<Buffer> {
  return sharp(noiseRaw(width, height), { raw: { width, height, channels: 3 } })
    .jpeg({ quality })
    .toBuffer();
}

async function downloadBytes(storage: StorageClient, key: string): Promise<Buffer> {
  const downloaded = await storage.download(key);
  return Buffer.from(downloaded.dataBase64, "base64");
}

describe("保存前画像圧縮", () => {
  test("大きな JPEG は長辺が上限以下になり、容量が減る", async () => {
    const storage = createLocalStorage();
    const original = await noiseJpeg(4000, 3000, 95);
    const storedType = await storage.save(
      "receipts/large-jpeg",
      new Uint8Array(original),
      "image/jpeg",
    );
    expect(storedType).toBe("image/jpeg");
    const head = await storage.head("receipts/large-jpeg");
    expect(head?.contentType).toBe("image/jpeg");
    expect(head!.size).toBeLessThan(original.length);
    const saved = await downloadBytes(storage, "receipts/large-jpeg");
    const metadata = await sharp(saved).metadata();
    expect(metadata.format).toBe("jpeg");
    expect(metadata.width).toBe(IMAGE_COMPRESSION_MAX_EDGE_PX);
    expect(metadata.height).toBe(1920);
  });

  test("大きな PNG は JPEG 化され、長辺が上限以下になる", async () => {
    const storage = createLocalStorage();
    const original = await sharp(noiseRaw(3000, 2000), {
      raw: { width: 3000, height: 2000, channels: 3 },
    })
      .png()
      .toBuffer();
    const storedType = await storage.save(
      "receipts/large-png",
      new Uint8Array(original),
      "image/png",
    );
    expect(storedType).toBe("image/jpeg");
    const head = await storage.head("receipts/large-png");
    expect(head?.contentType).toBe("image/jpeg");
    expect(head!.size).toBeLessThan(original.length);
    const saved = await downloadBytes(storage, "receipts/large-png");
    const metadata = await sharp(saved).metadata();
    expect(metadata.format).toBe("jpeg");
    expect(metadata.width).toBe(IMAGE_COMPRESSION_MAX_EDGE_PX);
    expect(metadata.height).toBeLessThan(2000);
    expect(metadata.height).toBeGreaterThan(1600);
  });

  test("EXIF の向きで自動回転してから上限に収める", async () => {
    const storage = createLocalStorage();
    // 3000x1500 のなめらかなグラデーション（再エンコードで確実に小さくなる）。
    const width = 3000;
    const height = 1500;
    const raw = Buffer.alloc(width * height * 3);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 3;
        raw[i] = Math.floor((x / width) * 255);
        raw[i + 1] = Math.floor((y / height) * 255);
        raw[i + 2] = 128;
      }
    }
    const original = await sharp(raw, { raw: { width, height, channels: 3 } })
      .withMetadata({ orientation: 6 })
      .jpeg({ quality: 95 })
      .toBuffer();
    await storage.save("receipts/oriented", new Uint8Array(original), "image/jpeg");
    const saved = await downloadBytes(storage, "receipts/oriented");
    const metadata = await sharp(saved).metadata();
    // 向き 6（90 度回転）: 保存後は縦長になり、長辺が上限に収まる。
    expect(metadata.height).toBe(IMAGE_COMPRESSION_MAX_EDGE_PX);
    expect(metadata.width).toBe(1280);
  });

  test("小さい JPEG は寸法を保つ", async () => {
    const storage = createLocalStorage();
    const original = await noiseJpeg(800, 600, 80);
    await storage.save("receipts/small-jpeg", new Uint8Array(original), "image/jpeg");
    const saved = await downloadBytes(storage, "receipts/small-jpeg");
    const metadata = await sharp(saved).metadata();
    expect(metadata.format).toBe("jpeg");
    expect(metadata.width).toBe(800);
    expect(metadata.height).toBe(600);
    expect(saved.length).toBeLessThanOrEqual(original.length);
  });

  test("圧縮で大きくなる小さい PNG は元をそのまま保存する", async () => {
    const storage = createLocalStorage();
    // 1x1 PNG
    const original = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    const storedType = await storage.save(
      "receipts/tiny-png",
      new Uint8Array(original),
      "image/png",
    );
    expect(storedType).toBe("image/png");
    const head = await storage.head("receipts/tiny-png");
    expect(head?.contentType).toBe("image/png");
    expect(head?.size).toBe(original.length);
    const saved = await downloadBytes(storage, "receipts/tiny-png");
    expect(saved.equals(original)).toBe(true);
  });

  test("GIF は圧縮対象外でそのまま保存される", async () => {
    const storage = createLocalStorage();
    const original = await sharp(noiseRaw(200, 150), {
      raw: { width: 200, height: 150, channels: 3 },
    })
      .gif()
      .toBuffer();
    const storedType = await storage.save(
      "receipts/anim-gif",
      new Uint8Array(original),
      "image/gif",
    );
    expect(storedType).toBe("image/gif");
    const saved = await downloadBytes(storage, "receipts/anim-gif");
    expect(saved.equals(original)).toBe(true);
  });

  test("PDF は圧縮対象外でそのまま保存される", async () => {
    const storage = createLocalStorage();
    const original = Buffer.from("%PDF-1.4\n%test fixture\n", "latin1");
    const storedType = await storage.save(
      "filing-receipts/doc",
      new Uint8Array(original),
      "application/pdf",
    );
    expect(storedType).toBe("application/pdf");
    const saved = await downloadBytes(storage, "filing-receipts/doc");
    expect(saved.equals(original)).toBe(true);
  });

  test("壊れた画像は圧縮に失敗しても元がそのまま保存される", async () => {
    const storage = createLocalStorage();
    const original = Buffer.from("this is not a jpeg", "utf8");
    const storedType = await storage.save(
      "receipts/broken",
      new Uint8Array(original),
      "image/jpeg",
    );
    expect(storedType).toBe("image/jpeg");
    const saved = await downloadBytes(storage, "receipts/broken");
    expect(saved.equals(original)).toBe(true);
  });

  test("圧縮できないまま上限を超える画像は保存されずエラーになる", async () => {
    const storage = createLocalStorage();
    // 画像として解釈できないバイト列は圧縮に失敗して元が返る。
    // 元が上限を超えている場合は、フォールバックで保存せずエラーにする。
    const original = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    await expect(
      storage.save("receipts/too-large-broken", original, "image/jpeg"),
    ).rejects.toThrow(UPLOAD_TOO_LARGE_MESSAGE);
    expect(await storage.head("receipts/too-large-broken")).toBeNull();
  });

  test("上限を超える PDF は保存されずエラーになる", async () => {
    const storage = createLocalStorage();
    const original = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    await expect(
      storage.save("filing-receipts/too-large", original, "application/pdf"),
    ).rejects.toThrow(StorageError);
    expect(await storage.head("filing-receipts/too-large")).toBeNull();
  });

  test("元が上限を超える PNG でも、圧縮で上限以下になれば保存できる", async () => {
    const storage = createLocalStorage();
    // ノイズ PNG はほぼ圧縮が効かないため、3000x3000 で上限を超える。
    const original = await sharp(noiseRaw(3000, 3000), {
      raw: { width: 3000, height: 3000, channels: 3 },
    })
      .png()
      .toBuffer();
    expect(original.length).toBeGreaterThan(MAX_UPLOAD_BYTES);
    const storedType = await storage.save(
      "receipts/large-but-compressible",
      new Uint8Array(original),
      "image/png",
    );
    expect(storedType).toBe("image/jpeg");
    const head = await storage.head("receipts/large-but-compressible");
    expect(head!.size).toBeLessThanOrEqual(MAX_UPLOAD_BYTES);
  });
});
