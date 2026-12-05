import { Col, Text } from "@components/atoms";

/** 提出のしかた（e-Tax 等での提出導線と、受信通知の保管の案内）。 */
export const BusinessStartSubmissionGuide = () => (
  <Col gap="sm">
    <Text variant="sectionTitle">提出のしかた</Text>
    <Text variant="muted">
      提出は e-Tax ソフト（WEB版）またはマイナポータルのワンストップサービスで、
      この PDF と同じ内容を入力して送信します（この PDF は紙で提出する場合と、
      送信前の記入内容の確認用です）。紙の場合は、住所地を所轄する税務署へ
      持参または郵送してください。
    </Text>
    <Text variant="muted">
      2025年1月から、税務署が控えに収受日付印を押す取扱いは廃止されています。
      提出の証跡は e-Tax の受信通知（PDF）です。受信通知は印刷した届出書と
      一緒に必ず保管してください。
    </Text>
  </Col>
);
