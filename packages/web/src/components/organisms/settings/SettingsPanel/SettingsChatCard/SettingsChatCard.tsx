import { Button, Card, Col, Row, Text } from "@components/atoms";
import { SendKeyMode } from "@types";

const sendKeyOptions: readonly { mode: SendKeyMode; label: string; caption: string }[] = [
  { mode: "enter", label: "Enter", caption: "Enterで送信します（Shift+Enterで改行）" },
  {
    mode: "modEnter",
    label: "⌘ + Enter",
    caption: "⌘+Enter（WindowsはCtrl+Enter）で送信します（Enterで改行）",
  },
];

export interface SettingsChatCardProps {
  sendKeyMode: SendKeyMode;
  onSendKeyModeChange: (mode: SendKeyMode) => void;
}

/** チャットの送信キーの設定。 */
export const SettingsChatCard = ({ sendKeyMode, onSendKeyModeChange }: SettingsChatCardProps) => {
  const activeSendKeyOption = sendKeyOptions.find((option) => option.mode === sendKeyMode);
  return (
    <Card>
      <Col gap="md">
        <Text variant="sectionTitle">チャット</Text>
        <Col gap="sm">
          <Text variant="statLabel">送信キー</Text>
          <Row gap="sm" wrap="always">
            {sendKeyOptions.map((option) => (
              <Button
                key={option.mode}
                appearance={option.mode === sendKeyMode ? "filled" : "outline"}
                tone={option.mode === sendKeyMode ? "accent" : "neutral"}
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
  );
};
