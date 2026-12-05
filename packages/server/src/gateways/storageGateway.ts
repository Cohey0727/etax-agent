/**
 * storageGateway.ts — ファイルストレージへの接続（gateways）。
 *
 * ドライバは2つ（lib/config の StorageConfig）:
 *   - local: データフォルダ配下のローカルフォルダ。アップロード実体は
 *     このサーバーの PUT /api/files/content/<key> が受け取る。
 *   - s3: S3互換ストレージ（本番は Garage）。アップロードと固定資産画像の表示は
 *     署名付きURLでブラウザがストレージと直接やり取りする。証憑・受信通知の閲覧や
 *     サーバー自身が中身を要する処理（領収書の解析など）は内部エンドポイント経由で取得する。
 *
 * MIMEタイプは local では本体ファイルの隣に <key>.meta（テキスト）として
 * 保存し、s3 ではオブジェクトの ContentType として保存する。
 *
 * 画像の保存はドライバ共通で lib/imageCompression の圧縮を通す
 * （createStorageClient が save を包む）。どちらのドライバでも、
 * サーバーが受け取った画像は保存前に一律に圧縮される。圧縮後の
 * サイズが上限（lib/uploadTypes の MAX_UPLOAD_BYTES）を超える場合は
 * 保存せずエラーにする。
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { S3StorageConfig, StorageConfig } from "../lib/config";
import { compressImageForStorage } from "../lib/imageCompression";
import { currentUserId } from "../lib/tenantContext";
import { MAX_UPLOAD_BYTES, UPLOAD_TOO_LARGE_MESSAGE } from "../lib/uploadTypes";

/** ストレージ操作の失敗を表す例外。 */
export class StorageError extends Error {}

/** 指定したファイルが存在しない場合の例外。 */
export class StorageObjectNotFoundError extends StorageError {}

export interface DownloadedObject {
  dataBase64: string;
  mimeType: string;
}

export interface DownloadedBytes {
  bytes: Uint8Array;
  mimeType: string;
}

/** オブジェクトの実在確認結果（HEAD）。 */
export interface ObjectHead {
  size: number;
  contentType: string;
}

export interface StorageClient {
  /**
   * ブラウザ直アップロード用の署名付きURLを返す。
   * s3 はストレージの公開エンドポイントを指す絶対URL、local はこの
   * サーバーの PUT エンドポイントを指す相対URL（同一オリジン）。
   */
  presignUpload(key: string, contentType: string, expiresInSeconds: number): Promise<string>;
  /**
   * ブラウザ直表示用の署名付きURLを返す。local ドライバは署名URLを
   * 持たないため null（呼び出し側は自前の配信エンドポイントへ誘導する）。
   */
  presignDownload(key: string, expiresInSeconds: number): Promise<string | null>;
  /**
   * アップロード実体を保存し、実際に保存した実体の Content-Type を返す。
   * 画像は保存前に圧縮され、形式が変わることがある（例: PNG → JPEG）
   * ため、呼び出し側はメタ情報の記録にこの返り値を使う。
   */
  save(key: string, data: Uint8Array, contentType: string): Promise<string>;
  /** ファイルを取得して Base64 で返す。 */
  download(key: string): Promise<DownloadedObject>;
  /** ファイルを生バイト列で返す（HTTP 配信など Base64 変換が不要な経路向け）。 */
  downloadBytes(key: string): Promise<DownloadedBytes>;
  /** オブジェクトの実在とメタ情報を返す。無ければ null。 */
  head(key: string): Promise<ObjectHead | null>;
  /** オブジェクトを削除する。無くても失敗にしない。 */
  deleteObject(key: string): Promise<void>;
}

/** 領収書アップロードのオブジェクトキー。ファイルIDから決定的に決まる。 */
export function receiptObjectKey(fileId: string): string {
  return `receipts/${fileId}`;
}

/** 固定資産画像のオブジェクトキー。ファイルIDから決定的に決まる。 */
export function fixedAssetObjectKey(fileId: string): string {
  return `fixed-assets/${fileId}`;
}

/** 受信通知PDFのオブジェクトキー。ファイルIDから決定的に決まる。 */
export function filingReceiptObjectKey(fileId: string): string {
  return `filing-receipts/${fileId}`;
}

let fallbackUploadSecret: Buffer | null = null;

/** ローカル直アップロード URL の署名鍵（用途分離のため専用ドメインで導出）。 */
function localUploadSigningKey(): Buffer {
  const fromEnv = process.env.ETAX_AUTH_SECRET || process.env.ETAX_ENCRYPTION_KEY;
  if (fromEnv) {
    return createHash("sha256").update("etax-agent:local-upload-v1:").update(fromEnv).digest();
  }
  if (!fallbackUploadSecret) fallbackUploadSecret = randomBytes(32);
  return fallbackUploadSecret;
}

function localUploadSignature(key: string, owner: string, exp: string): string {
  return createHmac("sha256", localUploadSigningKey())
    .update(`${key}\n${owner}\n${exp}`)
    .digest("base64url");
}

/**
 * ストレージキーの形式を検証する（local / s3 共通）。
 * パストラバーサル（..）、先頭・末尾スラッシュ、空セグメントを拒否する。
 */
export function assertValidStorageKey(key: string): void {
  if (
    !/^[A-Za-z0-9][A-Za-z0-9/_-]*$/.test(key) ||
    key.includes("..") ||
    key.includes("//") ||
    key.endsWith("/")
  ) {
    throw new StorageError(`不正なファイルキーです: ${key}`);
  }
}

/** ローカル直アップロード URL に署名（期限・所有者）を検証する。 */
export function verifyLocalUploadSignature(
  key: string,
  query: { exp?: string; owner?: string; sig?: string },
  currentOwnerId: number | undefined,
  now: number = Date.now(),
): { ok: true } | { ok: false; message: string } {
  const { exp, owner, sig } = query;
  if (!exp || !owner || !sig) {
    return { ok: false, message: "アップロード署名が必要です" };
  }
  const expMs = Number(exp);
  if (!Number.isFinite(expMs) || expMs < now) {
    return { ok: false, message: "アップロードURLの有効期限が切れています" };
  }
  const expectedOwner = currentOwnerId !== undefined ? String(currentOwnerId) : "0";
  if (owner !== expectedOwner) {
    return { ok: false, message: "このアップロードURLは使用できません" };
  }
  const expectedSig = localUploadSignature(key, owner, exp);
  if (
    sig.length !== expectedSig.length ||
    !timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))
  ) {
    return { ok: false, message: "アップロード署名が不正です" };
  }
  return { ok: true };
}

/** キーが保存先フォルダの外を指していないか検証し、実パスを返す。 */
function resolveKeyPath(filesDir: string, key: string): string {
  assertValidStorageKey(key);
  const root = resolve(filesDir);
  const path = resolve(join(root, key));
  if (path !== root && !path.startsWith(root + sep)) {
    throw new StorageError(`不正なファイルキーです: ${key}`);
  }
  return path;
}

function createLocalStorageClient(filesDir: string): StorageClient {
  return {
    async presignUpload(key, _contentType, expiresInSeconds) {
      resolveKeyPath(filesDir, key);
      const owner = currentUserId() !== undefined ? String(currentUserId()) : "0";
      const exp = String(Date.now() + expiresInSeconds * 1000);
      const sig = localUploadSignature(key, owner, exp);
      const params = new URLSearchParams({ exp, owner, sig });
      return `/api/files/content/${key}?${params.toString()}`;
    },
    async presignDownload() {
      return null;
    },
    async save(key, data, contentType) {
      const path = resolveKeyPath(filesDir, key);
      const storedContentType = contentType || "application/octet-stream";
      try {
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, data);
        await writeFile(`${path}.meta`, storedContentType, "utf8");
      } catch (e) {
        throw new StorageError(
          `ファイルの保存に失敗しました: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
      return storedContentType;
    },
    async downloadBytes(key) {
      const path = resolveKeyPath(filesDir, key);
      let bytes: Buffer;
      try {
        bytes = await readFile(path);
      } catch {
        throw new StorageObjectNotFoundError(`ファイルが見つかりません: ${key}`);
      }
      let mimeType = "application/octet-stream";
      try {
        const meta = (await readFile(`${path}.meta`, "utf8")).trim();
        if (meta) mimeType = meta;
      } catch {
        // メタが無ければ既定のMIMEを使う。
      }
      return { bytes: new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), mimeType };
    },
    async download(key) {
      const { bytes, mimeType } = await this.downloadBytes(key);
      return {
        dataBase64: Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString(
          "base64",
        ),
        mimeType,
      };
    },
    async head(key) {
      const path = resolveKeyPath(filesDir, key);
      try {
        const info = await stat(path);
        let contentType = "application/octet-stream";
        try {
          const meta = (await readFile(`${path}.meta`, "utf8")).trim();
          if (meta) contentType = meta;
        } catch {
          // メタが無ければ既定のMIMEを使う。
        }
        return { size: info.size, contentType };
      } catch {
        return null;
      }
    },
    async deleteObject(key) {
      const path = resolveKeyPath(filesDir, key);
      await rm(path, { force: true });
      await rm(`${path}.meta`, { force: true });
    },
  };
}

function createS3Client(config: S3StorageConfig, endpoint: string): S3Client {
  return new S3Client({
    endpoint,
    region: config.region,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    // Garage はパス形式アドレスが必須。
    forcePathStyle: true,
    // 署名付きPUTに空ボディのチェックサムが付くと Garage が弾くため、
    // チェックサムは必須の場合だけ計算する。
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

interface CachedS3Pair {
  publicClient: S3Client;
  internalClient: S3Client;
}

const s3ClientPool = new Map<string, CachedS3Pair>();

function s3PoolKey(config: S3StorageConfig): string {
  return JSON.stringify([
    config.endpoint,
    config.internalEndpoint,
    config.region,
    config.bucket,
    config.accessKeyId,
    config.secretAccessKey,
  ]);
}

function getOrCreateS3Pair(config: S3StorageConfig): CachedS3Pair {
  const key = s3PoolKey(config);
  const existing = s3ClientPool.get(key);
  if (existing) return existing;
  // 署名付きURLはブラウザが到達する公開エンドポイントで発行し、
  // サーバー自身の操作は内部エンドポイントで行う。
  const pair: CachedS3Pair = {
    publicClient: createS3Client(config, config.endpoint),
    internalClient: createS3Client(config, config.internalEndpoint),
  };
  s3ClientPool.set(key, pair);
  return pair;
}

/** 保持している S3 クライアントの HTTP 接続プールを破棄する（プロセス終了時用）。 */
export function closeStorageClients(): void {
  for (const pair of s3ClientPool.values()) {
    pair.publicClient.destroy();
    pair.internalClient.destroy();
  }
  s3ClientPool.clear();
}

function createS3StorageClient(config: S3StorageConfig): StorageClient {
  const { publicClient, internalClient } = getOrCreateS3Pair(config);
  const bucket = config.bucket;
  return {
    async presignUpload(key, contentType, expiresInSeconds) {
      assertValidStorageKey(key);
      try {
        return await getSignedUrl(
          publicClient,
          new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType }),
          { expiresIn: expiresInSeconds },
        );
      } catch (e) {
        throw new StorageError(
          `アップロードURLの発行に失敗しました: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    },
    async presignDownload(key, expiresInSeconds) {
      assertValidStorageKey(key);
      try {
        return await getSignedUrl(
          publicClient,
          new GetObjectCommand({
            Bucket: bucket,
            Key: key,
            ResponseContentDisposition: "inline",
            ResponseCacheControl: "private, no-store",
          }),
          { expiresIn: expiresInSeconds },
        );
      } catch (e) {
        throw new StorageError(
          `ダウンロードURLの発行に失敗しました: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    },
    async save(key, data, contentType) {
      assertValidStorageKey(key);
      const storedContentType = contentType || "application/octet-stream";
      try {
        await internalClient.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: data,
            ContentType: storedContentType,
          }),
        );
      } catch (e) {
        throw new StorageError(
          `ファイルの保存に失敗しました: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
      return storedContentType;
    },
    async downloadBytes(key) {
      assertValidStorageKey(key);
      try {
        const object = await internalClient.send(
          new GetObjectCommand({ Bucket: bucket, Key: key }),
        );
        if (!object.Body) {
          throw new StorageObjectNotFoundError(`ファイルが見つかりません: ${key}`);
        }
        const bytes = await object.Body.transformToByteArray();
        return {
          bytes,
          mimeType: object.ContentType || "application/octet-stream",
        };
      } catch (e) {
        if (e instanceof StorageObjectNotFoundError) throw e;
        if (e instanceof Error && (e.name === "NoSuchKey" || e.name === "NotFound")) {
          throw new StorageObjectNotFoundError(`ファイルが見つかりません: ${key}`);
        }
        throw new StorageError(
          `ファイルの取得に失敗しました: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    },
    async download(key) {
      const { bytes, mimeType } = await this.downloadBytes(key);
      return {
        dataBase64: Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString(
          "base64",
        ),
        mimeType,
      };
    },
    async head(key) {
      assertValidStorageKey(key);
      try {
        const object = await internalClient.send(
          new HeadObjectCommand({ Bucket: bucket, Key: key }),
        );
        return {
          size: object.ContentLength ?? 0,
          contentType: object.ContentType || "application/octet-stream",
        };
      } catch (e) {
        if (e instanceof Error && (e.name === "NotFound" || e.name === "NoSuchKey")) {
          return null;
        }
        throw new StorageError(
          `ファイルの確認に失敗しました: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    },
    async deleteObject(key) {
      assertValidStorageKey(key);
      try {
        await internalClient.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
      } catch (e) {
        throw new StorageError(
          `ファイルの削除に失敗しました: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    },
  };
}

export function createStorageClient(config: StorageConfig): StorageClient {
  let client: StorageClient;
  if (config.driver === "s3") {
    if (!config.s3) {
      throw new StorageError(
        "S3ストレージの設定が不足しています（ETAX_STORAGE_S3_* を確認してください）",
      );
    }
    client = createS3StorageClient(config.s3);
  } else {
    client = createLocalStorageClient(config.filesDir);
  }
  // 保存はドライバ共通で画像圧縮を通す。アップロードの経路
  // （Web の受け口・API・MCP）によらず、サーバーが受け取った画像は
  // ここで一律に圧縮されてからドライバへ渡る。圧縮後のサイズが
  // 上限を超える場合は保存せずエラーにする（圧縮に失敗して元を
  // 保った場合も、元が上限を超えていれば同じくエラー）。
  return {
    ...client,
    async save(key, data, contentType) {
      const compressed = await compressImageForStorage(data, contentType);
      if (compressed.data.length > MAX_UPLOAD_BYTES) {
        throw new StorageError(UPLOAD_TOO_LARGE_MESSAGE);
      }
      return client.save(key, compressed.data, compressed.contentType);
    },
  };
}
