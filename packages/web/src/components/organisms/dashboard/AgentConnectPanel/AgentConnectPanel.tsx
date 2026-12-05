/**
 * AgentConnectPanel.tsx — ダッシュボードの AI エージェント接続ガイド。
 *
 * アカウント作成後の初期状態で、まだ API キーがないときにだけ出す。
 * 外部クライアント（Claude Code など）から MCP で接続する手順・
 * エンドポイント・クライアント別の設定スニペットをまとめ、キーの発行が
 * できる MCP設定画面へ誘導する。キーが発行済みになったら表示しない
 * （接続情報の正本は MCP設定画面）。ガイドの内容は utils/mcpClientGuide
 * を MCP設定画面と共用する。
 */
import { useEffect, useState } from "react";
import { Button, Card, Col, Icon, Input, Row, Text } from "@components/atoms";
import { Tabs } from "@components/molecules";
import { AppView, McpInfo, StatusMessage } from "@types";
import { fetchApiKeys, fetchMcpInfo, mcpClientGuideFor, mcpClientGuides } from "@utils";
import styles from "./AgentConnectPanel.css";

export interface AgentConnectPanelProps {
  onNavigate?: (view: AppView) => void;
}

/** loading は判定中（何も出さない）、hidden は対象外、ready はガイドを出す。 */
type LoadState = "loading" | "hidden" | "ready";

export const AgentConnectPanel = ({ onNavigate }: AgentConnectPanelProps) => {
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [info, setInfo] = useState<McpInfo | null>(null);
  const [clientId, setClientId] = useState<string>("claudeCode");
  const [message, setMessage] = useState<StatusMessage | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([fetchApiKeys(), fetchMcpInfo()])
      .then(([keys, mcpInfo]) => {
        if (cancelled) return;
        if (keys.some((key) => key.status === "active")) {
          setLoadState("hidden");
          return;
        }
        setInfo(mcpInfo);
        setLoadState("ready");
      })
      .catch(() => {
        if (!cancelled) setLoadState("hidden");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loadState !== "ready" || !info) return null;

  const endpoint = `${window.location.origin}${info.endpoint_path}`;
  const client = mcpClientGuideFor(clientId);
  const snippet = client.buildSnippet(endpoint);

  const handleCopy = async (text: string, doneText: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage({ ok: true, text: doneText });
    } catch {
      setMessage({
        ok: false,
        text: "コピーに失敗しました。表示されている内容を選択してコピーしてください",
      });
    }
  };

  return (
    <Card>
      <Col gap="md">
        <Col gap="sm">
          <Text variant="sectionTitle">AIエージェントと接続する</Text>
          <Text variant="body">
            eTaxAgent は、Claude Code などの外部 AI クライアントから MCP（Model Context
            Protocol）で操作できます。接続すると、帳簿の操作・集計・申告データの生成を、お使いの AI
            アプリのチャットから依頼できるようになります。
          </Text>
        </Col>
        <Col gap="sm">
          <Text variant="body" className={styles.fieldLabel}>
            接続手順
          </Text>
          <Text variant="body">1. MCP設定画面で APIキーを発行し、控えます。</Text>
          <Text variant="body">
            2. 使うクライアントの設定に、下のスニペットを貼り付け、YOUR_API_KEY
            を発行したキーに差し替えます。
          </Text>
          <Text variant="body">3. クライアントを再起動すると、ツールが使えるようになります。</Text>
          {onNavigate ? (
            <Row>
              <Button size="sm" onClick={() => onNavigate(AppView.McpSettings)}>
                MCP設定でAPIキーを発行する →
              </Button>
            </Row>
          ) : null}
        </Col>
        <Col gap="sm">
          <Text variant="body" className={styles.fieldLabel}>
            エンドポイント
          </Text>
          <div className={styles.fieldWrap}>
            <Input
              value={endpoint}
              readOnly
              aria-label="MCPエンドポイント"
              className={styles.endpointInput}
            />
            <Row
              as="button"
              gap="none"
              align="center"
              justify="center"
              wrap="never"
              type="button"
              className={styles.fieldCopyButton}
              onClick={() => void handleCopy(endpoint, "エンドポイントをコピーしました")}
              aria-label="エンドポイントをコピー"
            >
              <Icon name="copy" size={16} />
            </Row>
          </div>
          <Text variant="body">
            認証は Authorization: Bearer &lt;APIキー&gt; ヘッダーで行います。
          </Text>
        </Col>
        <Col gap="sm">
          <Text variant="body" className={styles.fieldLabel}>
            クライアント別の設定
          </Text>
          <Tabs items={mcpClientGuides} activeId={clientId} onChange={setClientId} />
          <pre className={styles.codeBlock}>{snippet}</pre>
          <Row gap="sm" align="center">
            <Button
              appearance="outline"
              tone="neutral"
              size="sm"
              onClick={() => void handleCopy(snippet, "設定スニペットをコピーしました")}
            >
              スニペットをコピー
            </Button>
          </Row>
          <Text variant="body">{client.hint}</Text>
        </Col>
        <Text variant="body">
          ※ 無料プランでは、eTaxAgent の画面内での画像の自動判定はできません。お手元の Claude Code
          などの AI アプリで画像を判定し、その結果を MCP 経由で eTaxAgent
          に登録することはできます（画像ファイルのアップロード自体は全プランで可能です）。
        </Text>
        {message ? (
          <Text variant="body">
            {message.ok ? "✓ " : "⚠ "}
            {message.text}
          </Text>
        ) : null}
      </Col>
    </Card>
  );
};
