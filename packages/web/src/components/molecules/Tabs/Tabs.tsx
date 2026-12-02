import { Button, Row } from "@components/atoms";

export interface TabsProps<ViewId extends string> {
  items: readonly { id: ViewId; label: string }[];
  activeId: ViewId;
  onChange: (id: ViewId) => void;
}

export const Tabs = <ViewId extends string>({ items, activeId, onChange }: TabsProps<ViewId>) => {
  return (
    <Row gap="sm" wrap>
      {items.map((item) => (
        <Button
          key={item.id}
          appearance={item.id === activeId ? "filled" : "plain"} tone={item.id === activeId ? "accent" : "muted"} shape="pill"
          size="md"
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </Button>
      ))}
    </Row>
  );
};
