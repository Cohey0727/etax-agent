import { clsx } from "clsx";
/**
 * McpSetupOverlay.tsx — サインアップ直後の MCP セットアップ（全画面オーバーレイ）。
 *
 * eTaxAgent は MCP での操作が前提のため、初回到達では通常画面の前に
 * 全画面でセットアップを案内する。入場はフェード、スライド切り替えは
 * 紙がめくれるような動きで、ページ移動は右端のページングレールで行う。
 * 導入スライドのあと、使っている AI を選ぶと、その AI に即した設定
 * プロンプトか MCP 設定スニペット（発行済みキーとエンドポイントを
 * 差し込み済み）が出る。キーの平文はこの画面でだけ表示される。
 * 閉じたあとは設定画面のキー管理が正規経路になる。
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Button, Col, Icon, Input, Row, Select, Text, useMediaQuery } from "@components/atoms";
import { StatusMessage } from "@types";
import { buildOnboardingText, fetchMcpInfo, mcpClientGuides } from "@utils";
import styles from "./McpSetupOverlay.css";

type OnboardingFormat = (typeof mcpClientGuides)[number]["onboardingFormat"];

export interface McpSetupOverlayProps {
  /** 発行済みの初回 API キー（平文）。 */
  apiKey: string;
  onClose: () => void;
}

/** コピー結果の通知を自動で消すまでの時間。 */
const NOTICE_DISMISS_MS = 2600;

/** 導入スライド（趣旨は「MCP が既定、画面は閲覧と手動編集」）。 */
const introSlides = [
  {
    title: "すべての機能はMCPで利用できます。",
    body: "帳簿の記録や集計、申告データの生成まで、AIエージェント（MCP）から操作できます。すでにご利用のAIが、そのままあなたの経理担当になります。",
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
  const showPageDots = !useMediaQuery("sm");
  const [direction, setDirection] = useState(1);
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
  const pageCount = introSlides.length + 1;
  const isSetupSlide = slide >= introSlides.length;
  const intro = introSlides[Math.min(slide, introSlides.length - 1)];

  /** ページ移動。めくる向きを覚えて、スライドの入り方を変える。 */
  const goTo = (next: number) => {
    const clamped = Math.min(Math.max(next, 0), pageCount - 1);
    if (clamped === slide) return;
    setDirection(clamped > slide ? 1 : -1);
    setSlide(clamped);
  };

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

  // 通知は数秒で自動的に消す。
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), NOTICE_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [message]);

  // 祖先の transform があると position: fixed がずれるため body 直下へ描く（Modal と同じ）。
  return createPortal(
    <Row
      gap="none"
      align="center"
      justify="center"
      className={styles.root}
      role="dialog"
      aria-modal="true"
      aria-label="MCPセットアップ"
    >
      <div className={styles.backdrop} onClick={onClose} aria-hidden="true" />
      <Col gap="none" className={styles.panel}>
        <Col gap="none" align="stretch" className={styles.body}>
          <Col gap="none" align="stretch" key={slide} className={direction >= 0 ? styles.slideNext : styles.slidePrev}>
            {isSetupSlide ? (
              <Col gap="md">
                <Col gap="sm" align="center" className={styles.setupHead}>
                  <Text variant="title" className={styles.introTitle}>
                    AIを選んで設定する
                  </Text>
                  <Text variant="body" className={styles.onGlassSubtle}>
                    お使いのAIを選ぶと、そのAIに合わせた設定方法が表示されます。
                  </Text>
                </Col>
                <Col gap="sm">
                  <Text variant="body" className={styles.fieldLabel}>
                    お使いのAI
                  </Text>
                  <Select
                    className={styles.selectField}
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
                  <Text variant="body" className={styles.fieldLabel}>
                    {formatLabel.heading}
                  </Text>
                  <div className={styles.promptWrap}>
                    <pre className={styles.codeBlock}>{onboardingText}</pre>
                    <button
                      type="button"
                      className={styles.copyIconButton}
                      onClick={() => void handleCopy(onboardingText, "設定内容をコピーしました")}
                      aria-label={formatLabel.copy}
                    >
                      <Icon name="copy" size={16} />
                    </button>
                  </div>
                  <Text variant="body" className={styles.onGlassSubtle}>
                    {client.hint}
                  </Text>
                </Col>
                <Col gap="sm">
                  <Text variant="body" className={styles.fieldLabel}>
                    APIキー（発行済み）
                  </Text>
                  <div className={styles.fieldWrap}>
                    <Input
                      value={apiKey}
                      readOnly
                      aria-label="APIキー"
                      className={styles.keyInput}
                    />
                    <button
                      type="button"
                      className={styles.fieldCopyButton}
                      onClick={() => void handleCopy(apiKey, "APIキーをコピーしました")}
                      aria-label="APIキーをコピー"
                    >
                      <Icon name="copy" size={16} />
                    </button>
                  </div>
                  <Text variant="body" className={styles.fieldLabel}>
                    エンドポイント
                  </Text>
                  <div className={styles.fieldWrap}>
                    <Input
                      value={endpoint}
                      readOnly
                      aria-label="MCPエンドポイント"
                      className={styles.keyInput}
                    />
                    <button
                      type="button"
                      className={styles.fieldCopyButton}
                      onClick={() => void handleCopy(endpoint, "エンドポイントをコピーしました")}
                      aria-label="エンドポイントをコピー"
                    >
                      <Icon name="copy" size={16} />
                    </button>
                  </div>
                  <Text variant="body" className={styles.onGlassSubtle}>
                    このAPIキーの平文は、この画面でだけ表示されます。キーの追加・失効は、あとから
                    MCP設定画面で行えます。
                  </Text>
                </Col>
                <Row gap="none" justify="center">
                  <Button size="md" onClick={onClose} className={styles.startButton} >
                    はじめる
                  </Button>
                </Row>
              </Col>
            ) : (
              <Col gap="lg" align="center" className={styles.intro}>
                <Text variant="title" className={clsx(styles.introTitle, styles.fadeItem)}>
                  {intro.title}
                </Text>
                <Text
                  variant="body"
                  className={clsx(styles.introBody, styles.fadeItem, styles.fadeDelay1)}
                >
                  {intro.body}
                </Text>
                {intro.note ? (
                  <Text
                    variant="body"
                    className={clsx(styles.onGlassSubtle, styles.fadeItem, styles.fadeDelay2)}
                  >
                    {intro.note}
                  </Text>
                ) : null}
              </Col>
            )}
          </Col>
        </Col>
      </Col>
      <button
        type="button"
        className={styles.railPrev}
        onClick={() => goTo(slide - 1)}
        disabled={slide === 0}
        aria-label="前のページ"
      >
        <Row as="span" gap="none" align="stretch" className={styles.chevronPrev}>
          <Icon name="chevronDown" size={22} />
        </Row>
      </button>
      <button
        type="button"
        className={styles.railNext}
        onClick={() => goTo(slide + 1)}
        disabled={isSetupSlide}
        aria-label="次のページ"
      >
        <Row as="span" gap="none" align="stretch" className={styles.chevronNext}>
          <Icon name="chevronDown" size={22} />
        </Row>
      </button>
      {showPageDots && (
        <Row gap="sm" align="center" className={styles.pageDots} aria-hidden="true">
          {Array.from({ length: pageCount }, (_, index) => (
            <span key={index} className={index === slide ? styles.pageDotActive : styles.pageDot} />
          ))}
        </Row>
      )}
      {message ? (
        <div className={styles.toast} role="status">
          {message.ok ? "✓ " : "⚠ "}
          {message.text}
        </div>
      ) : null}
    </Row>,
    document.body,
  );
};
