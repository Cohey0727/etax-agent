import { LabeledSelectField } from "@components/molecules";
import { nullableBoolOfOption, optionOfNullableBool } from "@utils";

export interface BusinessStartNullableBoolFieldProps {
  label: string;
  value: boolean | null;
  onChange: (value: boolean | null) => void;
}

/** 有・無・未選択の3値選択（様式の「有無」欄用）。 */
export const BusinessStartNullableBoolField = ({
  label,
  value,
  onChange,
}: BusinessStartNullableBoolFieldProps) => (
  <LabeledSelectField
    label={label}
    value={optionOfNullableBool(value)}
    options={[
      { value: "", label: "未選択" },
      { value: "yes", label: "有" },
      { value: "no", label: "無" },
    ]}
    onChange={(v) => onChange(nullableBoolOfOption(v))}
  />
);
