/**
 * McpConnectionPanel.tsx — MCP 接続セクション（MCP設定ページ）。
 *
 * 提示の方向は初回セットアップのモーダルと揃える: お使いのAIを選ぶと、
 * そのAI向けの設定プロンプト／設定スニペット（発行直後のキーがあれば
 * 差し込み済み）を出し、コピーはコードブロック右上のアイコンで行う。
 * あわせてエンドポイント URL の表示とコピー、利用できるツールの一覧を出す。
 * クライアントごとの文面は utils/mcpClientGuide が正本。ツール一覧は
 * サーバーの /api/auth/mcp-info が正本（listMcpTools の写し）。
 */
import { useEffect, useState } from "react";
import {
  Button,
  Card,
  Col,
  Icon,
  Input,
  Row,
  Select,
  Table,
  TableCell,
  TableHeaderCell,
  Text,
} from "@components/atoms";
import { LoadingState } from "@components/molecules";
import { McpInfo, StatusMessage } from "@types";
import {
  ApiError,
  buildOnboardingText,
  fetchMcpInfo,
  mcpClientGuideFor,
  mcpClientGuides,
  mcpOnboardingFormatLabels,
} from "@utils";
import styles from "./McpConnectionPanel.css";

type LoadState = "loading" | "anonymous" | "error" | "ready";

/** 接続情報の読み込み結果。 */
interface InfoView {
  loadState: LoadState;
  info: McpInfo | null;
}

/** 接続情報を読み込み、表示状態にして返す。 */
async function loadInfoView(): Promise<InfoView> {
  try {
    return { loadState: "ready", info: await fetchMcpInfo() };
  } catch (e) {
    return {
      loadState: e instanceof ApiError && e.status === 401 ? "anonymous" : "error",
      info: null,
    };
  }
}

export interface McpConnectionPanelProps {
  /** 発行直後の平文キー。あれば設定テキストへ差し込む（無ければ YOUR_API_KEY のまま出す）。 */
  apiKey?: string | null;
}

export const McpConnectionPanel = ({ apiKey }: McpConnectionPanelProps) => {
  const [{ loadState, info }, setInfoView] = useState<InfoView>({
    loadState: "loading",
    info: null,
  });
  const [clientId, setClientId] = useState<string>("claudeCode");
  const [message, setMessage] = useState<StatusMessage | null>(null);

  const handleRetry = async () => {
    setInfoView({ loadState: "loading", info: null });
    setInfoView(await loadInfoView());
  };

  useEffect(() => {
    let cancelled = false;
    void loadInfoView().then((view) => {
      if (!cancelled) setInfoView(view);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const endpoint = info ? `${window.location.origin}${info.endpoint_path}` : "";
  const client = mcpClientGuideFor(clientId);
  const formatLabel = mcpOnboardingFormatLabels[client.onboardingFormat];
  const onboardingText = buildOnboardingText(client, endpoint, apiKey ?? "YOUR_API_KEY");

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
        <Text variant="sectionTitle">MCP接続</Text>
        <Text variant="body">
          MCP（Model Context
          Protocol）対応の外部エージェントから、このアカウントの帳簿・税額計算・XTX生成を使えるようにする接続情報です。接続には下のエンドポイントと、APIキー（このページの「APIキー」で発行）を使います。
        </Text>
        {loadState === "loading" ? (
          <LoadingState />
        ) : loadState === "error" ? (
          <Row gap="sm" align="center" wrap="always">
            <Text variant="body">
              接続情報を取得できませんでした。時間をおいて再度お試しください。
            </Text>
            <Button
              appearance="outline"
              tone="neutral"
              size="sm"
              onClick={() => void handleRetry()}
            >
              再試行
            </Button>
          </Row>
        ) : loadState === "anonymous" || !info ? (
          <Text variant="body">
            接続情報の表示にはログインが必要です（認証が有効な運用でのみ使えます）。
          </Text>
        ) : (
          <>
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
            </Col>
            <Col gap="sm">
              <Text variant="body" className={styles.fieldLabel}>
                お使いのAI
              </Text>
              <Select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                aria-label="お使いのAI"
              >
                {mcpClientGuides.map((guide) => (
                  <option key={guide.id} value={guide.id}>
                    {guide.label}
                  </option>
                ))}
              </Select>
            </Col>
            <Col gap="sm">
              <Text variant="body" className={styles.fieldLabel}>
                {formatLabel.heading}
              </Text>
              <div className={styles.promptWrap}>
                <pre className={styles.codeBlock}>{onboardingText}</pre>
                <Row
                  as="button"
                  gap="none"
                  align="center"
                  justify="center"
                  wrap="never"
                  type="button"
                  className={styles.copyIconButton}
                  onClick={() => void handleCopy(onboardingText, "設定内容をコピーしました")}
                  aria-label={formatLabel.copy}
                >
                  <Icon name="copy" size={16} />
                </Row>
              </div>
              {apiKey ? null : (
                <Text variant="body">
                  YOUR_API_KEY
                  は、上の「APIキー」で発行したキーに差し替えてください。キーを発行すると、ここへ自動で差し込まれます。
                </Text>
              )}
              <Text variant="body">{client.hint}</Text>
            </Col>
            <Col gap="sm">
              <Text variant="body" className={styles.fieldLabel}>
                利用できるツール（全{info.tool_count}件）
              </Text>
              <div className={styles.toolList}>
                <Table>
                  <thead>
                    <tr>
                      <TableHeaderCell>ツール</TableHeaderCell>
                      <TableHeaderCell>説明</TableHeaderCell>
                    </tr>
                  </thead>
                  <tbody>
                    {info.tools.map((tool) => (
                      <tr key={tool.name}>
                        <TableCell>{tool.name}</TableCell>
                        <TableCell>{tool.description}</TableCell>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
              <Text variant="body">
                e-Tax
                への提出はこの接続からは行いません（提出は納税者本人の操作です）。APIキーの発行・失効もこの画面でのみ行えます。
              </Text>
            </Col>
          </>
        )}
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
