import { clsx } from "clsx";
import {
  balanceSheetAccountLabels,
  bsAssetAccounts,
  bsLiabilityAccounts,
  BalanceSheetAccount,
  BalanceSheetWireExtra,
  XtxBalanceSheetInput,
  buildTrialBalanceSheet,
  isBalanceSheetEmpty,
} from "@etax/shared";
import { Button, Col, Input, Row, Text } from "@components/atoms";
import { AlertBox } from "@components/molecules";
import { formatYen } from "@utils";
import { toAmount } from "@utils/amountInput";
import { BalanceSheetAmountRow } from "../BalanceSheetAmountRow";
import { BalanceSheetExtraRow } from "../BalanceSheetExtraRow";
import { BalanceSheetTotalRow } from "../BalanceSheetTotalRow";
import styles from "./BalanceSheetEditor.css";

type ExtraField = "extraAsset" | "extraLiability1" | "extraLiability2";

const emptyExtra: BalanceSheetWireExtra = { name: "", opening: 0, closing: 0 };

export interface BalanceSheetEditorProps {
  year: number;
  bs: XtxBalanceSheetInput;
  incomeBeforeBlue: number;
  hasPrevious: boolean;
  onCarryOver: () => void;
  onChange: (next: XtxBalanceSheetInput | null) => void;
}

export const BalanceSheetEditor = ({
  year,
  bs,
  incomeBeforeBlue,
  hasPrevious,
  onCarryOver,
  onChange,
}: BalanceSheetEditorProps) => {
  const sheet = buildTrialBalanceSheet(bs, incomeBeforeBlue);
  const nonEmpty = !isBalanceSheetEmpty(bs);
  const setAccount = (side: "opening" | "closing", key: BalanceSheetAccount, value: number) =>
    onChange({ ...bs, [side]: { ...bs[side], [key]: value } });
  const setExtra = (field: ExtraField, next: BalanceSheetWireExtra) =>
    onChange({ ...bs, [field]: next });
  const accountRow = (key: BalanceSheetAccount) => (
    <BalanceSheetAmountRow
      key={key}
      label={balanceSheetAccountLabels[key]}
      opening={bs.opening[key] ?? 0}
      closing={bs.closing[key] ?? 0}
      onOpening={(v) => setAccount("opening", key, v)}
      onClosing={(v) => setAccount("closing", key, v)}
    />
  );
  const extraRow = (field: ExtraField, nameLabel: string) => (
    <BalanceSheetExtraRow
      key={field}
      nameLabel={nameLabel}
      value={bs[field] ?? emptyExtra}
      onChange={(next) => setExtra(field, next)}
    />
  );

  return (
    <Col gap="sm">
      <div className={clsx(styles.row, styles.headRow)}>
        <span>科目</span>
        <span className={styles.cell}>期首（1月1日）</span>
        <span className={styles.cell}>期末（12月31日）</span>
      </div>

      <Text className={styles.subhead}>資産の部</Text>
      {bsAssetAccounts.map(([key]) => accountRow(key))}
      {extraRow("extraAsset", "その他の資産")}
      <BalanceSheetAmountRow
        label="事業主貸"
        opening={null}
        closing={bs.ownerLoan}
        onClosing={(v) => onChange({ ...bs, ownerLoan: v })}
      />
      <BalanceSheetTotalRow
        label="資産合計"
        opening={sheet.opening_assets}
        closing={sheet.closing_assets}
      />

      <Text className={styles.subhead}>負債・資本の部</Text>
      {bsLiabilityAccounts.map(([key]) => accountRow(key))}
      {accountRow("allowance_for_doubtful_accounts")}
      {extraRow("extraLiability1", "その他の負債（1）")}
      {extraRow("extraLiability2", "その他の負債（2）")}
      <BalanceSheetAmountRow
        label="事業主借"
        opening={null}
        closing={bs.ownerBorrowing}
        onClosing={(v) => onChange({ ...bs, ownerBorrowing: v })}
      />
      <div className={styles.row}>
        <Text variant="muted">元入金</Text>
        <Input
          className={styles.amountInput}
          type="number"
          value={bs.opening.capital ?? 0}
          onChange={(e) => setAccount("opening", "capital", toAmount(e.target.value))}
          aria-label="元入金（期首）"
        />
        <span className={styles.cell}>{formatYen(sheet.capital)}</span>
      </div>
      <div className={styles.row}>
        <Text variant="muted">所得金額（青色申告特別控除前）</Text>
        <span className={styles.cell}>―</span>
        <span className={styles.cell}>{formatYen(sheet.income_before_blue)}</span>
      </div>
      <BalanceSheetTotalRow
        label="負債・資本合計"
        opening={sheet.opening_liabilities_capital}
        closing={sheet.closing_liabilities_capital}
      />
      <Text variant="caption">
        元入金の期末欄には、様式の取扱いにより期首元入金と同額が記載されます。
        所得金額は帳簿（事業所得）から自動で入ります。
      </Text>

      {nonEmpty && (!sheet.opening_balanced || !sheet.closing_balanced) ? (
        <AlertBox variant="notice">
          <Col gap="sm">
            {sheet.opening_balanced ? null : (
              <Text>
                期首の貸借が一致していません（差額{" "}
                {formatYen(sheet.opening_assets - sheet.opening_liabilities_capital)}）。
              </Text>
            )}
            {sheet.closing_balanced ? null : (
              <Text>
                期末の貸借が一致していません（差額{" "}
                {formatYen(sheet.closing_assets - sheet.closing_liabilities_capital)}）。
              </Text>
            )}
            <Text>このまま保存はできますが、XTX出力ではエラーになります。</Text>
          </Col>
        </AlertBox>
      ) : null}
      {nonEmpty && sheet.opening_balanced && sheet.closing_balanced ? (
        <Text variant="caption">期首・期末とも貸借が一致しています。</Text>
      ) : null}

      <Row gap="sm">
        {hasPrevious ? (
          <Button onClick={onCarryOver}>{year - 1}年の期末残高を期首に取り込む</Button>
        ) : null}
        <Button appearance="outline" tone="neutral" onClick={() => onChange(null)}>
          入力をクリア
        </Button>
      </Row>
    </Col>
  );
};
