/**
 * McpSetupOverlay.tsx — サインアップ直後の MCP セットアップ（全画面オーバーレイ）。
 *
 * eTaxAgent は MCP での操作が前提のため、初回到達では通常画面の前に
 * 全画面でセットアップを案内する。入場とスライド切り替えはフェードのみ。
 * 導入スライドのあと、使っている AI を選ぶと、その AI に即した設定
 * プロンプトか MCP 設定スニペット（発行済みキーとエンドポイントを
 * 差し込み済み）が出る。キーの平文はこの画面でだけ表示される。
 * 閉じたあとは設定画面のキー管理が正規経路になる。
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Button, Col, Icon, Input, Row, Select, Text } from "@components/atoms";
import { StatusMessage } from "@types";
import { buildOnboardingText, fetchMcpInfo, mcpClientGuides } from "@utils";
import styles from "./McpSetupOverlay.css";

type OnboardingFormat = (typeof mcpClientGuides)[number]["onboardingFormat"];

export interface McpSetupOverlayProps {
  /** 発行済みの初回 API キー（平文）。 */
  apiKey: string;
  onClose: () => void;
}

/** 導入スライド（趣旨は「MCP が既定、画面は閲覧と手動編集」）。 */
const introSlides = [
  {
    title: "すべての機能はMCPで利用できます。",
    body: "帳簿の記録や集計、申告データの生成まで、AIエージェント（MCP）から操作できます。画面を開かなくても、一通りの業務がそのまま完結します。",
    note: null as string | null,
  },
  {
    title: "お手持ちのAIに設定することで、そのまま利用できます。",
    body: "アカウントの作成にあわせて、接続用のAPIキーを発行しました。次へ進んでお使いのAIを選ぶと、そのAIに合わせた設定方法が表示されます。あとはコピーして貼るだけです。",
    note: "申告書PDFや帳簿を画面で見たいとき、手動で直したいときは、この画面（Web）を使います。",
  },
] as const;

/** 提示形式ごとの見出しとコピーボタンの文言。 */
const formatLabels: Record<OnboardingFormat, { heading: string; copy: string }> = {
  prompt: { heading: "設定プロンプト（お使いのAIに貼り付け）", copy: "プロンプトをコピー" },
  snippet: { heading: "設定スニペット（設定ファイルに貼り付け）", copy: "スニペットをコピー" },
};

export const McpSetupOverlay = ({ apiKey, onClose }: McpSetupOverlayProps) => {
  const [slide, setSlide] = useState(0);
  const [clientId, setClientId] = useState<string>("claudeCode");
  const [endpointPath, setEndpointPath] = useState("/mcp");
  const [message, setMessage] = useState<StatusMessage | null>(null);

  // Esc で閉じ、開いている間だけ背面スクロールを固定する（Modal と同じ作法）。
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  // エンドポイントのパスは MCP 接続情報（サーバー側の定義）に合わせる。
  useEffect(() => {
    let cancelled = false;
    void fetchMcpInfo()
      .then((info) => {
        if (!cancelled) setEndpointPath(info.endpoint_path);
      })
      .catch(() => {
        // 取得できない場合は既定のパスで案内する
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const endpoint = `${window.location.origin}${endpointPath}`;
  const client = mcpClientGuides.find((guide) => guide.id === clientId) ?? mcpClientGuides[0];
  const onboardingText = buildOnboardingText(client, endpoint, apiKey);
  const formatLabel = formatLabels[client.onboardingFormat];
  const isSetupSlide = slide >= introSlides.length;
  const intro = introSlides[Math.min(slide, introSlides.length - 1)];

  const handleCopy = async (text: string, doneText: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage({ ok: true, text: doneText });
    } catch {
      setMessage({
        ok: false,
        text: "コピーに失敗しました。表示されている内容を選択してコピーしてください",
      });
    }
  };

  // 祖先の transform があると position: fixed がずれるため body 直下へ描く（Modal と同じ）。
  return createPortal(
    <Row gap="none" align="center" justify="center" className={styles.root}>
      <div className={styles.backdrop} onClick={onClose} aria-hidden="true" />
      <Col
        gap="none"
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-label="MCPセットアップ"
      >
        <Row gap="none" align="center" justify="end" className={styles.header}>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="閉じる">
            <Icon name="close" size={16} />
          </Button>
        </Row>
        <div className={styles.body}>
          <div key={slide} className={styles.slide}>
            {isSetupSlide ? (
              <Col gap="md">
                <Col gap="sm">
                  <Text variant="title">AIを選んで設定する</Text>
                  <Text variant="caption">
                    お使いのAIを選ぶと、そのAIに合わせた設定方法が表示されます。
                  </Text>
                </Col>
                <Col gap="sm">
                  <Text variant="statLabel">お使いのAI</Text>
                  <Select
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    aria-label="お使いのAI"
                  >
                    {mcpClientGuides.map((guide) => (
                      <option key={guide.id} value={guide.id}>
                        {guide.label}
                      </option>
                    ))}
                  </Select>
                </Col>
                <Col gap="sm">
                  <Text variant="statLabel">{formatLabel.heading}</Text>
                  <pre className={styles.codeBlock}>{onboardingText}</pre>
                  <Row gap="sm" align="center">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleCopy(onboardingText, "設定内容をコピーしました")}
                    >
                      {formatLabel.copy}
                    </Button>
                  </Row>
                  <Text variant="caption">{client.hint}</Text>
                </Col>
                <Col gap="sm">
                  <Text variant="statLabel">APIキー（発行済み）</Text>
                  <Row gap="sm" align="center">
                    <Input
                      value={apiKey}
                      readOnly
                      aria-label="APIキー"
                      className={styles.keyInput}
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleCopy(apiKey, "APIキーをコピーしました")}
                    >
                      コピー
                    </Button>
                  </Row>
                  <Text variant="statLabel">エンドポイント</Text>
                  <Row gap="sm" align="center">
                    <Input
                      value={endpoint}
                      readOnly
                      aria-label="MCPエンドポイント"
                      className={styles.keyInput}
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleCopy(endpoint, "エンドポイントをコピーしました")}
                    >
                      コピー
                    </Button>
                  </Row>
                  <Text variant="caption">
                    このAPIキーの平文は、この画面でだけ表示されます。キーの追加・失効は、あとから
                    MCP設定画面で行えます。
                  </Text>
                </Col>
                {message ? (
                  <Text variant="caption">
                    {message.ok ? "✓ " : "⚠ "}
                    {message.text}
                  </Text>
                ) : null}
              </Col>
            ) : (
              <Col gap="md">
                <Text variant="title">{intro.title}</Text>
                <Text variant="body">{intro.body}</Text>
                {intro.note ? <Text variant="caption">{intro.note}</Text> : null}
              </Col>
            )}
          </div>
        </div>
        <Row gap="md" align="center" justify="spaceBetween" className={styles.footer}>
          <Row gap="sm" align="center" aria-hidden="true">
            {[...introSlides, null].map((_, index) => (
              <span
                key={index}
                className={index === slide ? `${styles.dot} ${styles.dotActive}` : styles.dot}
              />
            ))}
          </Row>
          <Row gap="sm" align="center">
            {slide > 0 ? (
              <Button variant="ghost" onClick={() => setSlide(slide - 1)}>
                戻る
              </Button>
            ) : null}
            {isSetupSlide ? (
              <Button variant="primary" onClick={onClose}>
                はじめる
              </Button>
            ) : (
              <Button variant="primary" onClick={() => setSlide(slide + 1)}>
                次へ
              </Button>
            )}
          </Row>
        </Row>
      </Col>
    </Row>,
    document.body,
  );
};
