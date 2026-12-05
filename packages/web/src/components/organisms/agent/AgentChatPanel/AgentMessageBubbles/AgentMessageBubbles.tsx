import { clsx } from "clsx";
import { memo } from "react";
import ReactMarkdown, { Components } from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { agentToolLabel } from "@etax/shared";
import { Col, Icon, Row } from "@components/atoms";
import { ChatMessage, ChatRole } from "@types";
import { summarizeToolArgs } from "./AgentMessageBubbles.utils";
import styles from "./AgentMessageBubbles.css";

const markdownRemarkPlugins = [remarkGfm];
const markdownRehypePlugins = [rehypeRaw, rehypeSanitize];
const markdownComponents: Components = {
  // 外部画像は読み込まない（読み込み自体がビーコンになり、
  // 閲覧情報が外部へ漏れるため）。代替テキストだけ出す。
  img: ({ alt }) => <span>[画像{alt ? `: ${alt}` : ""}]</span>,
};

/** 会話の吹き出し列。進行中の会話と履歴閲覧で共用する（助手は Markdown で描く）。 */
export const AgentMessageBubbles = memo(function AgentMessageBubbles({
  items,
}: {
  items: ChatMessage[];
}) {
  return (
    <>
      {items.map((m, i) =>
        m.role === ChatRole.Assistant ? (
          <Col gap="xs" align="stretch" key={i} className={styles.assistantBlock}>
            <div className={clsx(styles.bubble, styles.role[m.role], styles.assistantBubble)}>
              <div className={styles.markdown}>
                <ReactMarkdown
                  remarkPlugins={markdownRemarkPlugins}
                  rehypePlugins={markdownRehypePlugins}
                  components={markdownComponents}
                >
                  {m.content}
                </ReactMarkdown>
              </div>
            </div>
            {m.toolCalls && m.toolCalls.length > 0 ? (
              <Row gap="xs" align="stretch" wrap="always" className={styles.toolList}>
                {m.toolCalls.map((tc, j) => (
                  <span key={j} className={styles.toolChip} title={tc.name}>
                    🔧 {agentToolLabel(tc.name)}
                    {summarizeToolArgs(tc.arguments)
                      ? `（${summarizeToolArgs(tc.arguments)}）`
                      : ""}
                  </span>
                ))}
              </Row>
            ) : null}
          </Col>
        ) : (
          <div key={i} className={clsx(styles.bubble, styles.role[m.role])}>
            {m.content}
            {m.attachments && m.attachments.length > 0 ? (
              <Row gap="xs" align="stretch" wrap="always" className={styles.bubbleAttachments}>
                {m.attachments.map((attachment, j) => (
                  <Row
                    as="span"
                    gap="xs"
                    align="center"
                    inline
                    wrap="never"
                    key={j}
                    className={styles.bubbleAttachmentChip}
                  >
                    <Icon name="fileCheck" size={13} />
                    <span className={styles.attachmentName}>{attachment.name}</span>
                  </Row>
                ))}
              </Row>
            ) : null}
          </div>
        ),
      )}
    </>
  );
});
