import { useEffect, useRef, useState } from "react";
import { Button, Col, Icon, LoadingCircle, Row, Text } from "@components/atoms";
import { FixedAssetImageRecord } from "@types";
import styles from "./FixedAssetImages.css";

export interface FixedAssetImagesProps {
  images: FixedAssetImageRecord[] | undefined;
  busy: boolean;
  onUpload: (files: File[]) => void;
  onDelete: (fileId: string) => void;
  /** 画像アップロードが使えない形態（匿名・BYOK）のとき true。追加ボタンを無効化する。 */
  uploadDisabled?: boolean;
}

/**
 * 資産の画像ギャラリー。アップロードは署名付きURLでストレージへ直接行く。
 * クリックで拡大表示、ゴミ箱ボタンは2段階（確認）で削除する。
 */
export const FixedAssetImages = ({
  images,
  busy,
  onUpload,
  onDelete,
  uploadDisabled = false,
}: FixedAssetImagesProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [deleteArmedId, setDeleteArmedId] = useState<string | null>(null);

  useEffect(() => {
    if (!lightboxUrl) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxUrl(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [lightboxUrl]);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    const files = [...fileList];
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (files.length > 0) onUpload(files);
  };

  const handleDelete = (fileId: string) => {
    if (deleteArmedId !== fileId) {
      setDeleteArmedId(fileId);
      return;
    }
    setDeleteArmedId(null);
    onDelete(fileId);
  };

  return (
    <Col gap="sm">
      <Row justify="spaceBetween" align="center">
        <Text variant="sectionTitle">画像</Text>
        <Button
          appearance="outline"
          tone="neutral"
          onClick={() => fileInputRef.current?.click()}
          disabled={busy || uploadDisabled}
          disabledReason={
            uploadDisabled
              ? "画像アップロードは現在のご利用形態では使えません"
              : "アップロード中です"
          }
        >
          <Icon name="image" size={16} /> 画像を追加
        </Button>
        <input
          ref={fileInputRef}
          className={styles.hiddenFileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          onChange={(e) => handleFiles(e.target.files)}
        />
      </Row>
      {images === undefined ? (
        <LoadingCircle />
      ) : images.length === 0 ? (
        <Text variant="muted">
          まだ画像がありません。購入時の写真や納品書・請求書の画像を添付できます。
        </Text>
      ) : (
        <div className={styles.galleryGrid}>
          {images.map((image) => (
            <div key={image.file_id} className={styles.galleryItem}>
              <button
                type="button"
                className={styles.galleryButton}
                aria-label="画像を拡大表示"
                onClick={() => setLightboxUrl(image.url)}
              >
                <img className={styles.galleryImage} src={image.url} alt="" />
              </button>
              <Row
                as="button"
                gap="none"
                align="center"
                justify="center"
                wrap="never"
                type="button"
                className={styles.galleryDelete}
                aria-label={deleteArmedId === image.file_id ? "本当に削除しますか" : "画像を削除"}
                title={deleteArmedId === image.file_id ? "もう一度押すと削除します" : "削除"}
                disabled={busy}
                onClick={() => handleDelete(image.file_id)}
              >
                <Icon name="trash" size={15} />
              </Row>
            </div>
          ))}
        </div>
      )}
      {lightboxUrl ? (
        <Row
          gap="none"
          align="center"
          justify="center"
          className={styles.lightbox}
          role="dialog"
          aria-modal="true"
          aria-label="画像の拡大表示"
          onClick={() => setLightboxUrl(null)}
        >
          <Button
            appearance="outline"
            tone="neutral"
            size="sm"
            className={styles.lightboxClose}
            aria-label="拡大表示を閉じる"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxUrl(null);
            }}
          >
            <Icon name="close" size={16} />
          </Button>
          <img
            className={styles.lightboxImage}
            src={lightboxUrl}
            alt="固定資産の拡大画像"
            onClick={(e) => e.stopPropagation()}
          />
        </Row>
      ) : null}
    </Col>
  );
};
