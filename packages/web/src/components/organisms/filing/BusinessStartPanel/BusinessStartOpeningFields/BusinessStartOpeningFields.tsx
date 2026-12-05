import { Col, Text } from "@components/atoms";
import { LabeledTextField } from "@components/molecules";
import { BusinessStartInputs } from "@types";
import { BusinessStartCheckRow } from "../BusinessStartCheckRow";
import { BusinessStartNullableBoolField } from "../BusinessStartNullableBoolField";
import { BusinessStartSalaryRowFields } from "../BusinessStartSalaryRowFields";

type SalaryRowKey = "salary_family" | "salary_employee" | "salary_other";

const salaryRows: readonly { key: SalaryRowKey; label: string }[] = [
  { key: "salary_family", label: "専従者" },
  { key: "salary_employee", label: "使用人" },
  { key: "salary_other", label: "その他" },
];

export interface BusinessStartOpeningFieldsProps {
  inputs: BusinessStartInputs;
  onChange: (patch: Partial<BusinessStartInputs>) => void;
}

/** 開業届だけにある項目（同時提出の届出・納税地以外の所在地・給与の状況など）。 */
export const BusinessStartOpeningFields = ({
  inputs,
  onChange: update,
}: BusinessStartOpeningFieldsProps) => (
  <Col gap="md">
    <Text variant="sectionTitle">開業届の項目</Text>
    <BusinessStartCheckRow
      label="「青色申告承認申請書」をあわせて提出する"
      wide
      checked={inputs.submits_blue_application}
      onChange={(checked) => update({ submits_blue_application: checked })}
    />
    <BusinessStartCheckRow
      label="消費税の「課税事業者選択届出書」をあわせて提出する"
      wide
      checked={inputs.submits_consumption_election}
      onChange={(checked) => update({ submits_consumption_election: checked })}
    />
    <LabeledTextField
      label="納税地以外の郵便番号"
      placeholder="1000001"
      value={inputs.other_zip_code}
      onChange={(v) => update({ other_zip_code: v })}
    />
    <LabeledTextField
      label="納税地以外の住所地・事業所等"
      placeholder="東京都千代田区千代田1-1"
      value={inputs.other_address}
      onChange={(v) => update({ other_address: v })}
    />
    <LabeledTextField
      label="納税地以外の電話番号"
      placeholder="03-1234-5678"
      value={inputs.other_phone}
      onChange={(v) => update({ other_phone: v })}
    />
    {salaryRows.map((row) => (
      <BusinessStartSalaryRowFields
        key={row.key}
        label={
          row.key === "salary_other" && inputs.salary_other_label
            ? inputs.salary_other_label
            : row.label
        }
        row={inputs[row.key]}
        onChange={(next) => update({ [row.key]: next } as Partial<BusinessStartInputs>)}
      />
    ))}
    <LabeledTextField
      label="給与の状況・3行目の区分名"
      placeholder="その他行の区分名（任意）"
      value={inputs.salary_other_label}
      onChange={(v) => update({ salary_other_label: v })}
    />
    <BusinessStartNullableBoolField
      label="源泉所得税の納期の特例の申請書を提出する"
      value={inputs.withholding_special}
      onChange={(v) => update({ withholding_special: v })}
    />
    <LabeledTextField
      label="給与支払を開始する年月日"
      type="date"
      value={inputs.salary_start_date}
      onChange={(v) => update({ salary_start_date: v })}
    />
    <LabeledTextField
      label="その他参考事項（開業届）"
      value={inputs.other_notes}
      onChange={(v) => update({ other_notes: v })}
    />
  </Col>
);
