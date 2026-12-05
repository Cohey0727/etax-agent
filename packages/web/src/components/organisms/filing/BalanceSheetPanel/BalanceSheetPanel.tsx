import {
  DeductionState,
  FilingType,
  XtxBalanceSheetInput,
  carryOverBalanceSheet,
  emptyBalanceSheetInput,
  isBalanceSheetEmpty,
  parseDeductionState,
} from "@etax/shared";
import { useEffect, useState } from "react";
import { Button, Card, Col, Row, Text } from "@components/atoms";
import { fetchFilingInputs } from "@utils";
import { BalanceSheetEditor } from "./BalanceSheetEditor";

export interface BalanceSheetPanelProps {
  year: number;
  /** 貸借対照表の入力（未入力は null）。保存は申告入力として年度別に行われる。 */
  balanceSheet: XtxBalanceSheetInput | null;
  /** 青色申告特別控除前の事業所得（期末の貸借チェックに使う） */
  incomeBeforeBlue: number;
  /** 前年の青色申告特別控除前の事業所得（繰越の元入金計算に使う） */
  previousIncomeBeforeBlue: number;
  filingType: FilingType;
  onChange: (next: XtxBalanceSheetInput | null) => void;
}

/**
 * 貸借対照表（青色申告決算書4面）の入力。期首（1月1日）・期末（12月31日）の
 * 残高を入れると、試算表とXTX出力（KOA210-4）に反映される。
 * 前年の保存値があれば、期末残高を期首へ取り込む繰越もできる。
 * 貸借が一致しなくても保存はでき、警告だけを出す（XTX出力時は
 * サーバー側で不整合としてエラーになる）。
 */
export const BalanceSheetPanel = ({
  year,
  balanceSheet,
  incomeBeforeBlue,
  previousIncomeBeforeBlue,
  filingType,
  onChange,
}: BalanceSheetPanelProps) => {
  const [previous, setPrevious] = useState<XtxBalanceSheetInput | null>(null);

  // 前年の貸借対照表（繰越の提案用）。サーバーの申告入力から読む。
  useEffect(() => {
    let cancelled = false;
    void fetchFilingInputs(year - 1).then((res) => {
      if (cancelled || res.status !== "loaded") return;
      const prev = parseDeductionState(res.value as Partial<DeductionState>).balanceSheet;
      if (prev && !isBalanceSheetEmpty(prev)) setPrevious(prev);
    });
    return () => {
      cancelled = true;
    };
  }, [year]);

  const carryOver = () => {
    if (previous) onChange(carryOverBalanceSheet(previous, balanceSheet, previousIncomeBeforeBlue));
  };

  return (
    <Card>
      <Col gap="md">
        <Col gap="sm">
          <Text variant="sectionTitle">貸借対照表</Text>
          <Text variant="muted">
            青色申告決算書（4面）の貸借対照表です。期首・期末の残高を入力すると、
            試算表とXTX出力に反映されます。貸借が一致しなくても保存はできます。
          </Text>
          {filingType === "white" ? (
            <Text variant="muted">
              白色申告（収支内訳書）では貸借対照表は提出しません。青色申告で
              65万円・55万円控除を受ける場合に入力してください。
            </Text>
          ) : null}
        </Col>
        {balanceSheet === null ? (
          <>
            <Text variant="muted">まだ入力がありません。</Text>
            <Row gap="sm">
              <Button onClick={() => onChange(emptyBalanceSheetInput())}>
                入力をはじめる
              </Button>
              {previous ? (
                <Button onClick={carryOver}>
                  {year - 1}年の期末残高を取り込んで始める
                </Button>
              ) : null}
            </Row>
          </>
        ) : (
          <BalanceSheetEditor
            year={year}
            bs={balanceSheet}
            incomeBeforeBlue={incomeBeforeBlue}
            hasPrevious={previous !== null}
            onCarryOver={carryOver}
            onChange={onChange}
          />
        )}
      </Col>
    </Card>
  );
};
