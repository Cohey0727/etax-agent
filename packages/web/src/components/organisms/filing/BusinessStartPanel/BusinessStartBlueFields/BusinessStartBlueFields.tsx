import { blueBookOptions } from "@etax/shared";
import { Col, Row, Text } from "@components/atoms";
import { LabeledSelectField, LabeledTextField } from "@components/molecules";
import { BusinessStartInputs } from "@types";
import { BusinessStartCheckRow } from "../BusinessStartCheckRow";
import { BusinessStartNullableBoolField } from "../BusinessStartNullableBoolField";
import styles from "./BusinessStartBlueFields.css";

const bookkeepingOptions: readonly { value: string; label: string }[] = [
  { value: "", label: "未選択" },
  { value: "double", label: "複式簿記" },
  { value: "simple", label: "簡易簿記" },
  { value: "other", label: "その他" },
];

export interface BusinessStartBlueFieldsProps {
  inputs: BusinessStartInputs;
  onChange: (patch: Partial<BusinessStartInputs>) => void;
}

/** 青色申告承認申請書だけにある項目（開始年分・事業所・簿記方式・備付帳簿など）。 */
export const BusinessStartBlueFields = ({
  inputs,
  onChange: update,
}: BusinessStartBlueFieldsProps) => {
  const toggleBook = (key: string, checked: boolean) => {
    const next = checked ? [...inputs.books, key] : inputs.books.filter((book) => book !== key);
    update({ books: next });
  };

  const updateOffice = (index: number, patch: Partial<{ name: string; location: string }>) => {
    const offices = inputs.offices.map((office, i) =>
      i === index ? { ...office, ...patch } : office,
    );
    update({ offices });
  };

  return (
    <Col gap="md">
      <Text variant="sectionTitle">青色申告承認申請書の項目</Text>
      <LabeledTextField
        label="青色申告を開始する年分"
        type="number"
        value={inputs.blue_start_year === 0 ? "" : String(inputs.blue_start_year)}
        placeholder="空欄なら開業年"
        onChange={(v) => update({ blue_start_year: v === "" ? 0 : Number(v) || 0 })}
      />
      {inputs.offices.map((office, index) => (
        <Col key={index} gap="sm">
          <LabeledTextField
            label={`事業所${index + 1}の名称`}
            placeholder="ヤマダシステム"
            value={office.name}
            onChange={(v) => updateOffice(index, { name: v })}
          />
          <LabeledTextField
            label={`事業所${index + 1}の所在地`}
            placeholder="東京都千代田区千代田1-1"
            value={office.location}
            onChange={(v) => updateOffice(index, { location: v })}
          />
        </Col>
      ))}
      <BusinessStartNullableBoolField
        label="青色申告承認の取消し・取りやめを受けたことがある"
        value={inputs.blue_cancellation_has}
        onChange={(v) => update({ blue_cancellation_has: v })}
      />
      <LabeledTextField
        label="取消し・取りやめの日"
        type="date"
        value={inputs.blue_cancellation_date}
        onChange={(v) => update({ blue_cancellation_date: v })}
      />
      <BusinessStartNullableBoolField
        label="相続による事業承継がある"
        value={inputs.inheritance_has}
        onChange={(v) => update({ inheritance_has: v })}
      />
      <LabeledTextField
        label="相続開始年月日"
        type="date"
        value={inputs.inheritance_date}
        onChange={(v) => update({ inheritance_date: v })}
      />
      <LabeledTextField
        label="被相続人の氏名"
        value={inputs.predecessor_name}
        onChange={(v) => update({ predecessor_name: v })}
      />
      <LabeledSelectField
        label="簿記方式"
        value={inputs.bookkeeping ?? ""}
        options={bookkeepingOptions}
        onChange={(v) =>
          update({ bookkeeping: v === "" ? null : (v as BusinessStartInputs["bookkeeping"]) })
        }
      />
      {inputs.bookkeeping === "other" ? (
        <LabeledTextField
          label="簿記方式（その他）"
          value={inputs.bookkeeping_other}
          onChange={(v) => update({ bookkeeping_other: v })}
        />
      ) : null}
      <Row gap="sm" wrap="always">
        <Row gap="none" align="center" className={styles.fieldLabel}>
          <Text variant="muted">備付帳簿名</Text>
        </Row>
        {blueBookOptions.map((option) => (
          <BusinessStartCheckRow
            key={option.key}
            label={option.label}
            checked={inputs.books.includes(option.key)}
            onChange={(checked) => toggleBook(option.key, checked)}
          />
        ))}
      </Row>
      <LabeledTextField
        label="その他参考事項（青色）"
        value={inputs.blue_other_notes}
        onChange={(v) => update({ blue_other_notes: v })}
      />
    </Col>
  );
};
