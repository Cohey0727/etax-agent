import { businessStartDeadlines } from "@etax/shared";
import { useEffect, useState } from "react";
import { Button, Card, Col, Row, SkeletonBar, Text, Textarea } from "@components/atoms";
import { RetryNotice } from "@components/molecules/RetryNotice";
import { BusinessStartIncomeType, XtxTaxpayerInput } from "@types";
import { LabeledTextField } from "@components/molecules";
import { formatJapaneseDate } from "@utils";
import { BusinessStartCheckRow } from "./BusinessStartCheckRow";
import { BusinessStartDeadlineRow } from "./BusinessStartDeadlineRow";
import { BusinessStartSubmissionGuide } from "./BusinessStartSubmissionGuide";
import { exportBlueReturnPdfFile, exportOpeningNoticePdfFile } from "@utils/api";
import { downloadPdfFile } from "@utils/fileDownload";
import { todayIso } from "@utils/localDate";
import { loadTaxpayer } from "@utils/taxpayerStorage";
import { useBusinessStartInputs } from "../hooks";
import { BusinessStartBlueFields } from "./BusinessStartBlueFields";
import { BusinessStartOpeningFields } from "./BusinessStartOpeningFields";
import styles from "./BusinessStartPanel.css";

export interface BusinessStartPanelProps {
  year: number;
}

const skeletonRows: readonly number[] = [1, 2, 3];

const incomeTypeOptions: readonly { key: BusinessStartIncomeType; label: string }[] = [
  { key: "business", label: "事業（農業）所得" },
  { key: "real_estate", label: "不動産所得" },
  { key: "forest", label: "山林所得" },
];

/**
 * 開業届（個人事業の開業・廃業等届出書）と青色申告承認申請書のパネル。
 * プロフィールに無い項目だけを専用入力として持ち、サーバーのDBへ所有者
 * ごとに保存する（年度には属さない）。開業日から各届出の期限を計算して
 * 表示し、公式様式へ値を重ねた印刷用 PDF を出力する。提出そのものは
 * e-Tax 等で本人が行う（アプリ内送信はしない）。
 */
export const BusinessStartPanel = ({ year }: BusinessStartPanelProps) => {
  const { inputs, loaded, loadFailed, update, retry } = useBusinessStartInputs();
  const [taxpayer, setTaxpayer] = useState<XtxTaxpayerInput | null>(null);
  const [exporting, setExporting] = useState<"opening" | "blue" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    void loadTaxpayer(year).then((next) => {
      if (!cancelled && next) setTaxpayer(next.taxpayer);
    });
    return () => {
      cancelled = true;
    };
  }, [year]);

  const toggleIncomeType = (key: BusinessStartIncomeType, checked: boolean) => {
    const next = checked
      ? [...inputs.income_types, key]
      : inputs.income_types.filter((type) => type !== key);
    update({ income_types: next });
  };

  const handleExport = async (kind: "opening" | "blue") => {
    if (!taxpayer) {
      setError("納税者プロフィールを読み込めていないため、出力できません。");
      return;
    }
    setExporting(kind);
    setMessage(null);
    setError(null);
    try {
      const request = { submission_date: todayIso(), taxpayer, inputs };
      const result =
        kind === "opening"
          ? await exportOpeningNoticePdfFile(request)
          : await exportBlueReturnPdfFile(request);
      downloadPdfFile(result.filename, result.pdf_base64);
      setMessage(
        `${result.filename} をダウンロードしました。公式様式に記入した印刷用 PDF です。提出は下の「提出のしかた」に沿って e-Tax 等で行ってください。`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF の出力に失敗しました");
    } finally {
      setExporting(null);
    }
  };

  if (!loaded) {
    return (
      <Card>
        <Col gap="md">
          <Text variant="sectionTitle">開業届・青色申告承認申請書</Text>
          {loadFailed ? (
            <RetryNotice
              message="開業届・青色申告承認申請書の入力をサーバーから読み込めませんでした。"
              onRetry={retry}
            />
          ) : (
            skeletonRows.map((row) => (
              <Row key={row} gap="sm">
                <SkeletonBar width="120px" height={14} />
                <SkeletonBar height={36} />
              </Row>
            ))
          )}
        </Col>
      </Card>
    );
  }

  const deadlines = businessStartDeadlines(inputs.start_date);

  return (
    <Card>
      <Col gap="md">
        <Col gap="sm">
          <Text variant="sectionTitle">開業届・青色申告承認申請書</Text>
          <Text variant="muted">
            開業したときの届出2点を作成します。氏名・住所などは納税者情報（プロフィール）を使い、
            ここでは様式ごとの項目だけを入力します。入力は自動で保存されます（対象年には属しません）。
          </Text>
        </Col>

        <LabeledTextField
          label="開業日"
          type="date"
          value={inputs.start_date}
          onChange={(v) => update({ start_date: v })}
        />
        <LabeledTextField
          label="屋号のフリガナ"
          placeholder="ヤマダシステム"
          value={inputs.shop_name_kana}
          onChange={(v) => update({ shop_name_kana: v })}
        />
        <Row gap="sm">
          <Row gap="none" align="center" className={styles.fieldLabel}>
            <Text variant="muted">事業の概要（開業届）</Text>
          </Row>
          <Textarea
            className={styles.fieldInput}
            value={inputs.business_overview}
            placeholder="Webアプリケーションの受託開発など、できるだけ具体的に"
            onChange={(e) => update({ business_overview: e.target.value })}
            aria-label="事業の概要"
          />
        </Row>
        <Row gap="sm" align="center" wrap="always">
          <Row gap="none" align="center" className={styles.fieldLabel}>
            <Text variant="muted">所得の種類</Text>
          </Row>
          {incomeTypeOptions.map((option) => (
            <BusinessStartCheckRow
              key={option.key}
              label={option.label}
              checked={inputs.income_types.includes(option.key)}
              onChange={(checked) => toggleIncomeType(option.key, checked)}
            />
          ))}
        </Row>

        {deadlines ? (
          <Col gap="sm">
            <Text variant="muted">
              開業日（{formatJapaneseDate(deadlines.startDate)}）から計算した提出期限の目安です。
            </Text>
            <BusinessStartDeadlineRow
              name="個人事業の開業・廃業等届出書"
              deadline={deadlines.openingNotice}
            />
            <BusinessStartDeadlineRow
              name="所得税の青色申告承認申請書"
              deadline={deadlines.blueReturnApplication}
            />
            <BusinessStartDeadlineRow
              name="給与支払事務所等の開設届出書"
              deadline={deadlines.salaryOffice}
            />
          </Col>
        ) : (
          <Text variant="muted">開業日を入力すると、各届出の提出期限の目安を表示します。</Text>
        )}

        <BusinessStartOpeningFields inputs={inputs} onChange={update} />

        <BusinessStartBlueFields inputs={inputs} onChange={update} />

        <Row gap="sm" wrap="always">
          <Button
            onClick={() => void handleExport("opening")}
            disabled={exporting !== null}
            disabledReason="出力中です"
          >
            開業届 PDF を作成
          </Button>
          <Button
            onClick={() => void handleExport("blue")}
            disabled={exporting !== null}
            disabledReason="出力中です"
          >
            青色申告承認申請書 PDF を作成
          </Button>
        </Row>
        {message ? <Text variant="muted">{message}</Text> : null}
        {error ? <Text variant="muted">{error}</Text> : null}

        <BusinessStartSubmissionGuide />
      </Col>
    </Card>
  );
};
