import { Col, Input, Select, Text } from "@components/atoms";
import { AccountClassification } from "@types";
import { accountChoices, classificationSourceLabels, withCurrentOption } from "@utils";
import styles from "./ReceiptDraftFields.css";

/** 画像の読み取り結果から作る帳簿ドラフト（登録前に利用者が確認・修正する）。 */
export interface ReceiptDraft {
  date: string;
  /** 金額（税込・円）。空欄は null。 */
  amount: number | null;
  description: string;
  /** 解析で読み取った取引先。登録する取引の取引先にする。 */
  payee: string;
  account: string;
  classification: AccountClassification;
  /** 証憑台帳に記録された証憑。登録した取引へ紐付ける（Base64 で解析した場合は null）。 */
  fileId: string | null;
  /** 読み取り値の出所。ocr の場合は候補として確認を促す表示にする。 */
  extractionSource?: "ai" | "ocr" | "manual";
}

export interface ReceiptDraftFieldsProps {
  draft: ReceiptDraft;
  onChange: (draft: ReceiptDraft) => void;
}

/** 帳簿ドラフトの入力欄（日付・金額・摘要・勘定科目）と科目の根拠。 */
export const ReceiptDraftFields = ({ draft, onChange: setDraft }: ReceiptDraftFieldsProps) => (
  <Col gap="sm">
    <div className={styles.fieldRow}>
      <Text variant="statLabel">日付</Text>
      <Input
        type="date"
        aria-label="日付"
        value={draft.date}
        onChange={(e) => setDraft({ ...draft, date: e.target.value })}
      />
    </div>
    <div className={styles.fieldRow}>
      <Text variant="statLabel">金額（税込・円）</Text>
      <Input
        type="number"
        aria-label="金額（税込・円）"
        value={draft.amount ?? ""}
        onChange={(e) =>
          setDraft({
            ...draft,
            amount: Number.isNaN(e.target.valueAsNumber) ? null : e.target.valueAsNumber,
          })
        }
      />
    </div>
    <div className={styles.fieldRow}>
      <Text variant="statLabel">摘要</Text>
      <Input
        aria-label="摘要"
        value={draft.description}
        onChange={(e) => setDraft({ ...draft, description: e.target.value })}
      />
    </div>
    <div className={styles.fieldRow}>
      <Text variant="statLabel">勘定科目</Text>
      <Select
        value={draft.account}
        onChange={(e) => setDraft({ ...draft, account: e.target.value })}
        aria-label="勘定科目"
      >
        {withCurrentOption(accountChoices, draft.account).map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </Select>
    </div>
    <Text variant="muted">
      科目の根拠: {classificationSourceLabels[draft.classification.source]}
      {draft.classification.confidence !== null &&
        `（確信度 ${Math.round(draft.classification.confidence * 100)}%）`}
      {draft.classification.candidates.length > 1 &&
        ` ／ 候補: ${draft.classification.candidates
          .map((c) => `${c.account} ${Math.round(c.probability * 100)}%`)
          .join("、")}`}
    </Text>
  </Col>
);
