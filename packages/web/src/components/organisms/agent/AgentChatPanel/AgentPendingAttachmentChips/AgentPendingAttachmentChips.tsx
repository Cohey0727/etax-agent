import { Badge, Icon, Row } from "@components/atoms";
import { PendingAttachment } from "@utils/chatAttachments";
import styles from "./AgentPendingAttachmentChips.css";

export interface AgentPendingAttachmentChipsProps {
  pending: PendingAttachment[];
  onRemove: (id: string) => void;
}

/** 送信前の添付ファイル一覧。チップごとに取り消せる。 */
export const AgentPendingAttachmentChips = ({
  pending,
  onRemove,
}: AgentPendingAttachmentChipsProps) => {
  if (pending.length === 0) return null;
  return (
    <Row gap="xs" align="stretch" wrap="always" className={styles.attachmentList}>
      {pending.map((file) => (
        <Badge key={file.id} className={styles.attachmentChip}>
          <Row as="span" inline gap="xs" align="center" wrap="never">
            <Icon name="fileCheck" size={13} />
            <span className={styles.attachmentName}>{file.name}</span>
            <Row
              as="button"
              gap="none"
              align="center"
              justify="center"
              wrap="never"
              type="button"
              className={styles.attachmentRemove}
              onClick={() => onRemove(file.id)}
              aria-label={`${file.name} を取り消す`}
            >
              <Icon name="close" size={12} />
            </Row>
          </Row>
        </Badge>
      ))}
    </Row>
  );
};
