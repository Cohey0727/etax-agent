/**
 * AccountPanel.tsx — アカウントと課金（organisms/settings）。
 * ログイン中のユーザー表示、TOTP 2要素認証の設定/解除、ログアウトと、
 * 課金プラン（月額490円）の状態表示・Stripe Checkout への導線を持つ。
 * 匿名ユーザーにはメールアドレス表示と TOTP を出さず、アカウント連携
 * （メールアドレス＋パスワードの紐付け）フォームを出す。
 * 認証が必須でないローカル運用では、未ログインとして案内だけを出す。
 * Stripe 未設定（billing_enabled=false）のときは「準備中」と表示する。
 */
import { useEffect, useState } from "react";
import { Button, Card, Col, Input, LoadingCircle, Row, Text } from "@components/atoms";
import { cancelPendingDeductionSaves } from "@utils";
import { AuthUser, BillingPlan } from "@types";
import { BillingPlanCard } from "../BillingPlanCard";
import { LinkAccountForm } from "../LinkAccountForm";
import styles from "./AccountPanel.css";
import {
  clearCurrentUserStorage,
  clearStoredAgentApiKey,
  createBillingCheckout,
  disableTotp,
  enableTotp,
  fetchBillingPlan,
  fetchMe,
  logoutAccount,
  setStorageUserId,
  setupTotp,
} from "@utils";

type LoadState = "loading" | "anonymous" | "ready";

/** アカウントと課金プランの読み込み結果。 */
interface AccountView {
  loadState: LoadState;
  user: AuthUser | null;
  billing: BillingPlan | null;
}

/** ログイン中のユーザーと課金プランを読み込み、表示状態にして返す。 */
async function loadAccountView(): Promise<AccountView> {
  const me = await fetchMe().catch(() => null);
  if (!me) return { loadState: "anonymous", user: null, billing: null };
  const billing = await fetchBillingPlan().catch(() => null);
  return { loadState: "ready", user: me, billing };
}

export const AccountPanel = () => {
  const [{ loadState, user, billing }, setAccountView] = useState<AccountView>({
    loadState: "loading",
    user: null,
    billing: null,
  });
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // TOTP 設定フロー
  const [totpSetup, setTotpSetup] = useState<{ otpauth_url: string; secret: string } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [totpDisableCode, setTotpDisableCode] = useState("");

  const reload = async () => {
    setAccountView(await loadAccountView());
  };

  useEffect(() => {
    let cancelled = false;
    void loadAccountView().then((view) => {
      if (!cancelled) setAccountView(view);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = async () => {
    setBusy(true);
    setMessage(null);
    try {
      cancelPendingDeductionSaves();
      await logoutAccount();
      // このユーザーの端末キャッシュを消してから再読み込みする
      // （別アカウントが同じブラウザで開いても前の値が残らない）
      clearCurrentUserStorage();
      clearStoredAgentApiKey();
      setStorageUserId(null);
      window.location.reload();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "ログアウトに失敗しました");
      setBusy(false);
    }
  };

  const handleTotpSetup = async () => {
    setBusy(true);
    setMessage(null);
    try {
      setTotpSetup(await setupTotp());
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "TOTP の設定開始に失敗しました");
    } finally {
      setBusy(false);
    }
  };

  const handleTotpEnable = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await enableTotp(totpCode);
      setTotpSetup(null);
      setTotpCode("");
      setMessage("2要素認証を有効にしました");
      await reload();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "コードが違います");
    } finally {
      setBusy(false);
    }
  };

  const handleTotpDisable = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await disableTotp(totpDisableCode);
      setTotpDisableCode("");
      setMessage("2要素認証を無効にしました");
      await reload();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "コードが違います");
    } finally {
      setBusy(false);
    }
  };

  const handleCheckout = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const { url } = await createBillingCheckout();
      window.location.href = url;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "決済画面を開けませんでした");
    } finally {
      setBusy(false);
    }
  };

  if (loadState === "loading") {
    return (
      <Card>
        <LoadingCircle />
      </Card>
    );
  }

  if (loadState === "anonymous" || !user) {
    return (
      <Card>
        <Col gap="sm">
          <Text variant="sectionTitle">アカウント</Text>
          <Text variant="caption">
            ローカル運用モードです（ログインなしで利用中）。公開運用ではメール＋パスワード、
            マジックリンク、Google / GitHub ログインと TOTP 2要素認証が使えます。
          </Text>
        </Col>
      </Card>
    );
  }

  return (
    <Col gap="lg">
      <Card>
        <Col gap="md">
          <Text variant="sectionTitle">アカウント</Text>
          {user.anonymous ? null : (
            <Row gap="md">
              <Text variant="statLabel">メールアドレス</Text>
              <Text className={styles.longValue}>{user.email}</Text>
            </Row>
          )}
          {message ? <Text variant="caption">{message}</Text> : null}

          {user.anonymous ? (
            <LinkAccountForm
              onMessage={setMessage}
              onLinked={() => {
                void reload();
              }}
            />
          ) : (
            <Col gap="sm">
              <Text variant="statLabel">2要素認証（Authenticator アプリ）</Text>
              {user.totp_enabled ? (
                <Row gap="sm">
                  <Input
                    inputMode="numeric"
                    aria-label="2要素認証を無効にする6桁コード"
                    placeholder="6桁コード"
                    value={totpDisableCode}
                    onChange={(e) => setTotpDisableCode(e.target.value)}
                  />
                  <Button
                    appearance="outline"
                    tone="neutral"
                    size="sm"
                    onClick={handleTotpDisable}
                    disabled={busy || totpDisableCode.length < 6}
                    disabledReason={busy ? "処理中です" : "6桁のコードを入力してください"}
                  >
                    無効にする
                  </Button>
                </Row>
              ) : totpSetup ? (
                <Col gap="sm">
                  <Text variant="caption">
                    認証アプリで次のキーを登録してください（登録用リンクを読み込むか、
                    セットアップキーを手入力）。
                  </Text>
                  <Text variant="caption" className={styles.longValue}>
                    {totpSetup.otpauth_url}
                  </Text>
                  <Text variant="caption" className={styles.longValue}>
                    シークレット: {totpSetup.secret}
                  </Text>
                  <Row gap="sm">
                    <Input
                      inputMode="numeric"
                      aria-label="2要素認証を有効にする6桁コード"
                      placeholder="6桁コード"
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value)}
                    />
                    <Button
                      size="sm"
                      onClick={handleTotpEnable}
                      disabled={busy || totpCode.length < 6}
                      disabledReason={busy ? "処理中です" : "6桁のコードを入力してください"}
                    >
                      有効にする
                    </Button>
                  </Row>
                </Col>
              ) : (
                <Row gap="sm">
                  <Text variant="caption">未設定</Text>
                  <Button
                    appearance="outline"
                    tone="neutral"
                    size="sm"
                    onClick={handleTotpSetup}
                    disabled={busy}
                    disabledReason="処理中です"
                  >
                    設定する
                  </Button>
                </Row>
              )}
            </Col>
          )}

          <Row gap="sm">
            <Button
              appearance="outline"
              tone="neutral"
              size="sm"
              disabled={busy}
              disabledReason="処理中です"
              onClick={() => void handleLogout()}
            >
              ログアウト
            </Button>
          </Row>
        </Col>
      </Card>

      <BillingPlanCard billing={billing} busy={busy} onCheckout={handleCheckout} />
    </Col>
  );
};
