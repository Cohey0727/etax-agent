import { accountNames } from "@etax/shared";
import { clsx } from "clsx";
import { Button, Input, Row, Select } from "@components/atoms";
import { RegexRuleItem } from "@types";
import { withCurrentOption } from "@utils";
import styles from "./AiMemoryRuleRow.css";

export interface AiMemoryRuleRowProps {
  index: number;
  rule: RegexRuleItem;
  busy: boolean;
  onChange: (patch: Partial<RegexRuleItem>) => void;
  onRemove: () => void;
}

/** 正規表現ルール1行の編集（パターン・科目・削除）。 */
export const AiMemoryRuleRow = ({
  index,
  rule,
  busy,
  onChange,
  onRemove,
}: AiMemoryRuleRowProps) => (
  <Row gap="sm" align="center">
    <Input
      className={clsx(styles.rulePatternInput, styles.mono)}
      value={rule.pattern}
      onChange={(e) => onChange({ pattern: e.target.value })}
      aria-label={`正規表現 ${index + 1}`}
      placeholder="正規表現"
    />
    <Select
      value={rule.category}
      onChange={(e) => onChange({ category: e.target.value })}
      aria-label={`科目 ${index + 1}`}
    >
      {withCurrentOption(accountNames, rule.category).map((name) => (
        <option key={name} value={name}>
          {name}
        </option>
      ))}
    </Select>
    <Button
      appearance="outline"
      tone="neutral"
      size="sm"
      disabled={busy}
      disabledReason="処理中です"
      onClick={onRemove}
    >
      削除
    </Button>
  </Row>
);
