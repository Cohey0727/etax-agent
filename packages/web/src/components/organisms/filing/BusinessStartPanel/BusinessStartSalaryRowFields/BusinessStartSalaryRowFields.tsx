import { Input, Row, Select, Text } from "@components/atoms";
import { SalarySituationRow } from "@types";
import { nullableBoolOfOption, optionOfNullableBool } from "@utils";
import styles from "./BusinessStartSalaryRowFields.css";

export interface BusinessStartSalaryRowFieldsProps {
  label: string;
  row: SalarySituationRow;
  onChange: (row: SalarySituationRow) => void;
}

/** 給与等の支払の状況の1行（人数・給与の定め方・税額の有無）。 */
export const BusinessStartSalaryRowFields = ({
  label,
  row,
  onChange,
}: BusinessStartSalaryRowFieldsProps) => (
  <Row gap="sm" align="center" wrap="always">
    <Row gap="none" align="center" className={styles.fieldLabel}>
      <Text variant="muted">給与等の支払（{label}）</Text>
    </Row>
    <Input
      className={styles.fieldInputNarrow}
      type="number"
      value={row.count === null ? "" : String(row.count)}
      placeholder="人数"
      onChange={(e) =>
        onChange({ ...row, count: e.target.value === "" ? null : Number(e.target.value) || 0 })
      }
      aria-label={`${label}の従事員数`}
    />
    <Input
      className={styles.fieldInput}
      type="text"
      value={row.terms}
      placeholder="給与の定め方（月給など）"
      onChange={(e) => onChange({ ...row, terms: e.target.value })}
      aria-label={`${label}の給与の定め方`}
    />
    <Select
      value={optionOfNullableBool(row.has_tax)}
      onChange={(e) => onChange({ ...row, has_tax: nullableBoolOfOption(e.target.value) })}
      aria-label={`${label}の税額の有無`}
    >
      <option value="">税額の有無</option>
      <option value="yes">有</option>
      <option value="no">無</option>
    </Select>
  </Row>
);
