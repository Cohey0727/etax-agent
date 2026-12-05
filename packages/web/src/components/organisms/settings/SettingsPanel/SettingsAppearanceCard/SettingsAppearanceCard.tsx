import { Button, Card, Col, Icon, IconName, Row, Text } from "@components/atoms";
import { ThemeMode } from "@types";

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

export interface SettingsAppearanceCardProps {
  themeMode: ThemeMode;
  onThemeModeChange: (mode: ThemeMode) => void;
}

/** 外観（テーマ）の設定。 */
export const SettingsAppearanceCard = ({
  themeMode,
  onThemeModeChange,
}: SettingsAppearanceCardProps) => {
  const activeOption = themeOptions.find((option) => option.mode === themeMode);
  return (
    <Card>
      <Col gap="md">
        <Text variant="sectionTitle">外観</Text>
        <Col gap="sm">
          <Text variant="statLabel">テーマ</Text>
          <Row gap="sm" wrap="always">
            {themeOptions.map((option) => (
              <Button
                key={option.mode}
                appearance={option.mode === themeMode ? "filled" : "outline"}
                tone={option.mode === themeMode ? "accent" : "neutral"}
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
  );
};
