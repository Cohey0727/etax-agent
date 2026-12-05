import { StockTransferCategoryInput } from "@etax/shared";
import { LabeledAmountField } from "@components/molecules";

export interface ExpandedIncomeStockCategoryFieldsProps {
  category: StockTransferCategoryInput;
  onPatch: (patch: Partial<StockTransferCategoryInput>) => void;
}

/** 区分（一般／上場）共通の金額入力5項目。 */
export const ExpandedIncomeStockCategoryFields = ({
  category,
  onPatch,
}: ExpandedIncomeStockCategoryFieldsProps) => (
  <>
    <LabeledAmountField
      label="譲渡による収入金額"
      value={category.revenue}
      onChange={(v) => onPatch({ revenue: v })}
    />
    <LabeledAmountField
      label="その他の収入金額"
      value={category.otherRevenue}
      onChange={(v) => onPatch({ otherRevenue: v })}
    />
    <LabeledAmountField
      label="取得費（取得価額）"
      value={category.acquisitionCost}
      onChange={(v) => onPatch({ acquisitionCost: v })}
    />
    <LabeledAmountField
      label="譲渡のための委託手数料"
      value={category.transferFees}
      onChange={(v) => onPatch({ transferFees: v })}
    />
    <LabeledAmountField
      label="その他の費用"
      value={category.otherExpenses}
      onChange={(v) => onPatch({ otherExpenses: v })}
    />
  </>
);
