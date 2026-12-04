import { useEffect, useState } from "react";
import { Button, Card, Col, Icon, IconName, Input, Row, Text } from "@components/atoms";
import {
  AgentConnectionConfig,
  AgentConnectionSettings,
  SendKeyMode,
  StatusMessage,
  ThemeMode,
} from "@types";
import {
  fetchAgentConnectionSettings,
  testAgentSettings,
  updateAgentConnectionSettings,
} from "@utils";
import { AiMemoryPanel } from "../AiMemoryPanel";
import { AccountPanel } from "../AccountPanel";
import { SystemOneSettingsPanel } from "../SystemOneSettingsPanel";
import styles from "./SettingsPanel.css";

export interface SettingsPanelProps {
  themeMode: ThemeMode;
  onThemeModeChange: (mode: ThemeMode) => void;
  sendKeyMode: SendKeyMode;
  onSendKeyModeChange: (mode: SendKeyMode) => void;
  agentConnection: AgentConnectionConfig;
  onAgentConnectionChange: (config: AgentConnectionConfig) => void;
}

const themeOptions: readonly {
  mode: ThemeMode;
  label: string;
  icon: IconName;
  caption: string;
}[] = [
  {
    mode: "system",
    label: "端末に合わせる",
    icon: "settings",
    caption: "端末の外観設定（ライト/ダーク）に追随します",
  },
  { mode: "light", label: "ライト", icon: "sun", caption: "常に明るいテーマで表示します" },
  { mode: "dark", label: "ダーク", icon: "moon", caption: "常に暗いテーマで表示します" },
];

const sendKeyOptions: readonly { mode: SendKeyMode; label: string; caption: string }[] = [
  { mode: "enter", label: "Enter", caption: "Enterで送信します（Shift+Enterで改行）" },
  {
    mode: "modEnter",
    label: "⌘ + Enter",
    caption: "⌘+Enter（WindowsはCtrl+Enter）で送信します（Enterで改行）",
  },
];

const infoRows: readonly { label: string; value: string }[] = [
  { label: "アプリ", value: "eTaxAgent — 確定申告 準備ツール" },
  {
    label: "サービスの役割",
    value: "税務のルールに基づく計算エンジンと帳簿の提供（推論はあなたのAIエージェントが担います）",
  },
  { label: "データの保存先", value: "このブラウザとサーバー（帳簿・学習履歴）" },
  { label: "申告の提出", value: "e-Tax での最終提出は納税者本人が行います" },
];

export const SettingsPanel = ({
  themeMode,
  onThemeModeChange,
  sendKeyMode,
  onSendKeyModeChange,
  agentConnection,
  onAgentConnectionChange,
}: SettingsPanelProps) => {
  const activeOption = themeOptions.find((option) => option.mode === themeMode);
  const activeSendKeyOption = sendKeyOptions.find((option) => option.mode === sendKeyMode);
  const [agentTestBusy, setAgentTestBusy] = useState(false);
  const [agentTestMessage, setAgentTestMessage] = useState<StatusMessage | null>(null);
  // サーバー保存済みの接続設定（トークン持ち込み / BYOK）。取得できない環境では null。
  const [serverSettings, setServerSettings] = useState<AgentConnectionSettings | null>(null);
  const [serverSaveBusy, setServerSaveBusy] = useState(false);
  const [serverSaveMessage, setServerSaveMessage] = useState<StatusMessage | null>(null);

  useEffect(() => {
    fetchAgentConnectionSettings()
      .then(setServerSettings)
      .catch(() => setServerSettings(null));
  }, []);

  const handleServerSave = async (clearApiKey = false) => {
    setServerSaveBusy(true);
    setServerSaveMessage(null);
    try {
      const saved = await updateAgentConnectionSettings({
        baseUrl: agentConnection.baseUrl.trim(),
        model: agentConnection.model.trim(),
        apiKey: clearApiKey ? undefined : agentConnection.apiKey ? agentConnection.apiKey : undefined,
        clearApiKey,
      });
      setServerSettings(saved);
      setServerSaveMessage({
        ok: true,
        text: clearApiKey
          ? "サーバー保存済みのAPIキーを削除しました"
          : "サーバーに保存しました（暗号化して保管されます）",
      });
    } catch {
      setServerSaveMessage({ ok: false, text: "サーバーへの保存に失敗しました" });
    } finally {
      setServerSaveBusy(false);
    }
  };

  const handleAgentTest = async () => {
    setAgentTestBusy(true);
    setAgentTestMessage(null);
    try {
      const result = await testAgentSettings({
        baseUrl: agentConnection.baseUrl.trim() || undefined,
        model: agentConnection.model.trim() || undefined,
        apiKey: agentConnection.apiKey ? agentConnection.apiKey : undefined,
      });
      setAgentTestMessage(
        result.ok
          ? {
              ok: true,
              text: `接続できました（モデル: ${result.model ?? "—"}、応答: ${result.reply ?? "—"}）`,
            }
          : { ok: false, text: `接続できませんでした: ${result.error ?? "不明なエラー"}` },
      );
    } catch {
      setAgentTestMessage({ ok: false, text: "接続テストに失敗しました" });
    } finally {
      setAgentTestBusy(false);
    }
  };
  return (
    <Col gap="lg">
      <AccountPanel />
      <Card>
        <Col gap="md">
          <Text variant="sectionTitle">外観</Text>
          <Col gap="sm">
            <Text variant="statLabel">テーマ</Text>
            <Row gap="sm" wrap>
              {themeOptions.map((option) => (
                <Button
                  key={option.mode}
                  appearance={option.mode === themeMode ? "filled" : "outline"} tone={option.mode === themeMode ? "accent" : "neutral"}
                  size="sm"
                  onClick={() => onThemeModeChange(option.mode)}
                  aria-pressed={option.mode === themeMode}
                >
                  <Icon name={option.icon} size={15} />
                  {option.label}
                </Button>
              ))}
            </Row>
            {activeOption ? <Text variant="caption">{activeOption.caption}</Text> : null}
          </Col>
        </Col>
      </Card>
      <Card>
        <Col gap="md">
          <Text variant="sectionTitle">チャット</Text>
          <Col gap="sm">
            <Text variant="statLabel">送信キー</Text>
            <Row gap="sm" wrap>
              {sendKeyOptions.map((option) => (
                <Button
                  key={option.mode}
                  appearance={option.mode === sendKeyMode ? "filled" : "outline"} tone={option.mode === sendKeyMode ? "accent" : "neutral"}
                  size="sm"
                  onClick={() => onSendKeyModeChange(option.mode)}
                  aria-pressed={option.mode === sendKeyMode}
                >
                  {option.label}
                </Button>
              ))}
            </Row>
            {activeSendKeyOption ? (
              <Text variant="caption">{activeSendKeyOption.caption}</Text>
            ) : null}
            <Text variant="caption">
              日本語入力の変換確定（Enter）では、どちらの設定でも送信しません。
            </Text>
          </Col>
        </Col>
      </Card>
      <Card>
        <Col gap="md">
          <Text variant="sectionTitle">外部接続（AI）</Text>
          <Col gap="sm">
            <Text variant="statLabel">ベースURL</Text>
            <Input
              value={agentConnection.baseUrl}
              onChange={(e) =>
                onAgentConnectionChange({ ...agentConnection, baseUrl: e.target.value })
              }
              aria-label="外部接続のベースURL" placeholder="AIサービスのベースURL"
              autoComplete="off"
            />
          </Col>
          <Col gap="sm">
            <Text variant="statLabel">モデル</Text>
            <Input
              value={agentConnection.model}
              onChange={(e) =>
                onAgentConnectionChange({ ...agentConnection, model: e.target.value })
              }
              aria-label="外部接続のモデル" placeholder="モデル名"
              autoComplete="off"
            />
          </Col>
          <Col gap="sm">
            <Text variant="statLabel">APIキー</Text>
            <Input
              type="password"
              value={agentConnection.apiKey}
              onChange={(e) =>
                onAgentConnectionChange({ ...agentConnection, apiKey: e.target.value })
              }
              aria-label="外部接続のAPIキー" placeholder="未入力ならサーバーの設定を使います"
              autoComplete="off"
            />
          </Col>
          <Row gap="sm">
            <Button
              appearance="outline" tone="neutral"
              size="sm"
              onClick={() => void handleAgentTest()}
              disabled={agentTestBusy}
              disabledReason="テスト中です"
            >
              {agentTestBusy ? "接続テスト中…" : "接続テスト"}
            </Button>
            <Button
              appearance="outline" tone="neutral"
              size="sm"
              onClick={() => void handleServerSave()}
              disabled={serverSaveBusy}
              disabledReason="保存中です"
            >
              {serverSaveBusy ? "保存中…" : "サーバーに保存（自分のキーで使う）"}
            </Button>
            {serverSettings?.apiKeySet ? (
              <Button
                appearance="outline" tone="neutral"
                size="sm"
                onClick={() => void handleServerSave(true)}
                disabled={serverSaveBusy}
                disabledReason="処理中です"
              >
                サーバーのキーを削除
              </Button>
            ) : null}
          </Row>
          {agentTestMessage ? (
            <Text variant="caption">
              {agentTestMessage.ok ? "✓ " : "⚠ "}
              {agentTestMessage.text}
            </Text>
          ) : null}
          {serverSaveMessage ? (
            <Text variant="caption">
              {serverSaveMessage.ok ? "✓ " : "⚠ "}
              {serverSaveMessage.text}
            </Text>
          ) : null}
          {serverSettings ? (
            <Text variant="caption">
              サーバー保存済み: {serverSettings.apiKeySet ? "APIキーあり" : "APIキーなし"}
              {serverSettings.baseUrl ? `（接続先: ${serverSettings.baseUrl}）` : ""}
              {serverSettings.model ? `（モデル: ${serverSettings.model}）` : ""}
            </Text>
          ) : null}
          <Text variant="caption">
            入力した項目だけがサーバーの設定より優先されます。ここで入力したAPIキーは画面を開いている間だけメモリ上に保持され（再読み込みで消去）、チャット送信時にのみサーバーへ送られます。「サーバーに保存」を使うと、自分のAPIキーを暗号化してサーバーに保管し、どの端末からでもそのキーでAI機能を使えます（トークン持ち込み）。
          </Text>
        </Col>
      </Card>
      <SystemOneSettingsPanel />
      <AiMemoryPanel />
      <Card>
        <Col gap="md">
          <Text variant="sectionTitle">アプリについて</Text>
          <div>
            {infoRows.map((row) => (
              <Row key={row.label} gap="md" justify="spaceBetween" className={styles.infoRow}>
                <Text variant="statLabel">{row.label}</Text>
                <Text variant="body">{row.value}</Text>
              </Row>
            ))}
          </div>
        </Col>
      </Card>
    </Col>
  );
};
