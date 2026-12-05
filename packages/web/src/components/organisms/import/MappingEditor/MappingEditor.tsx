import { useState } from "react";
import {
  Button,
  Card,
  Col,
  Row,
  Select,
  Table,
  TableCell,
  TableHeaderCell,
  Text,
} from "@components/atoms";
import { CsvMapping } from "@types";
import styles from "./MappingEditor.css";

export interface MappingEditorProps {
  /** CSV のヘッダー（列名の一覧）。 */
  headers: string[];
  /** 先頭行のサンプル（対応付けの判断材料）。 */
  sampleRows: string[][];
  submitting: boolean;
  onSubmit: (mapping: CsvMapping) => void;
  onCancel: () => void;
}

/** マッピングの各項目。列挙はこの表に集約する。 */
const columnFields = [
  { key: "dateColumn", label: "日付（必須）" },
  { key: "descriptionColumn", label: "摘要" },
  { key: "amountColumn", label: "金額（符号つき1列）" },
  { key: "debitColumn", label: "出金（支払）" },
  { key: "creditColumn", label: "入金" },
  { key: "balanceColumn", label: "残高" },
  { key: "accountColumn", label: "口座" },
  { key: "categoryColumn", label: "勘定科目" },
  { key: "incomeTypeColumn", label: "収入区分" },
  { key: "taxCategoryColumn", label: "税区分" },
  { key: "counterpartyColumn", label: "取引先" },
] as const;

type ColumnKey = (typeof columnFields)[number]["key"];

type Selections = Record<ColumnKey, string>;

const emptySelections = (): Selections =>
  Object.fromEntries(columnFields.map(({ key }) => [key, ""])) as Selections;

/**
 * 列マッピングの手動指定エディタ。サーバー側の自動判定が使えない使い方で、
 * CSV の各列がどの項目に対応するかをユーザーに指定してもらう。
 * 日付列と金額列（符号つき1列、または出金/入金のいずれか）が必須。
 */
export const MappingEditor = ({
  headers,
  sampleRows,
  submitting,
  onSubmit,
  onCancel,
}: MappingEditorProps) => {
  const [selections, setSelections] = useState<Selections>(emptySelections);
  const [amountSign, setAmountSign] = useState<"as-is" | "inverted">("as-is");

  const hasAmount =
    selections.amountColumn !== "" ||
    selections.debitColumn !== "" ||
    selections.creditColumn !== "";
  const canSubmit = selections.dateColumn !== "" && hasAmount && !submitting;
  const usesSingleAmountColumn =
    selections.amountColumn !== "" &&
    selections.debitColumn === "" &&
    selections.creditColumn === "";

  const handleSubmit = () => {
    const col = (key: ColumnKey): string | null => selections[key] || null;
    onSubmit({
      dateColumn: col("dateColumn"),
      descriptionColumn: col("descriptionColumn"),
      amountColumn: col("amountColumn"),
      debitColumn: col("debitColumn"),
      creditColumn: col("creditColumn"),
      balanceColumn: col("balanceColumn"),
      accountColumn: col("accountColumn"),
      categoryColumn: col("categoryColumn"),
      incomeTypeColumn: col("incomeTypeColumn"),
      taxCategoryColumn: col("taxCategoryColumn"),
      counterpartyColumn: col("counterpartyColumn"),
      // 日付書式は空にするとサーバーが実データから検出する
      dateFormat: "",
      amountSign:
        selections.debitColumn !== "" || selections.creditColumn !== "" ? "split" : amountSign,
    });
  };

  return (
    <Card>
      <Col gap="sm">
        <Text variant="sectionTitle">列の対応付けを指定してください</Text>
        <Text variant="muted">
          このプランでは列マッピングの自動判定が使えないため、CSV のどの列がどの項目かを
          指定してください。お手元の AI を MCP で接続して取り込むと、AI が判定した
          マッピングでそのまま取り込めます。
        </Text>
        {sampleRows.length > 0 && (
          <div className={styles.previewWrap}>
            <Table>
              <thead>
                <tr>
                  {headers.map((h, j) => (
                    <TableHeaderCell key={`${h}-${j}`}>{h}</TableHeaderCell>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sampleRows.map((row, i) => (
                  <tr key={i}>
                    {headers.map((h, j) => (
                      <TableCell key={`${h}-${j}`}>{row[j] ?? ""}</TableCell>
                    ))}
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        )}
        <Table>
          <tbody>
            {columnFields.map(({ key, label }) => (
              <tr key={key}>
                <TableHeaderCell className={styles.labelCell}>{label}</TableHeaderCell>
                <TableCell>
                  <Select
                    className={styles.select}
                    value={selections[key]}
                    onChange={(e) => setSelections({ ...selections, [key]: e.target.value })}
                    aria-label={label}
                  >
                    <option value="">—（なし）</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </Select>
                </TableCell>
              </tr>
            ))}
            {usesSingleAmountColumn && (
              <tr>
                <TableHeaderCell className={styles.labelCell}>金額の符号</TableHeaderCell>
                <TableCell>
                  <Select
                    className={styles.select}
                    value={amountSign}
                    onChange={(e) => setAmountSign(e.target.value as "as-is" | "inverted")}
                    aria-label="金額の符号"
                  >
                    <option value="as-is">そのまま使用（収入が正）</option>
                    <option value="inverted">反転して使用（支出が正で記録されている）</option>
                  </Select>
                </TableCell>
              </tr>
            )}
          </tbody>
        </Table>
        {!canSubmit && !submitting && (
          <Text variant="muted">
            日付の列と、金額の列（符号つき1列、または出金/入金のいずれか）を指定してください。
          </Text>
        )}
        <Row gap="sm" align="center" wrap="always">
          <Button
            disabled={!canSubmit}
            disabledReason="日付と金額の列を指定してください"
            onClick={handleSubmit}
          >
            {submitting ? "取込中…" : "この対応付けで取り込む"}
          </Button>
          <Button appearance="outline" tone="neutral" disabled={submitting} onClick={onCancel}>
            やめる
          </Button>
        </Row>
      </Col>
    </Card>
  );
};
