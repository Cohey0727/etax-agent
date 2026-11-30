/**
 * WebAppShell.tsx — Web アプリを表示するシェル。
 * 起動スプラッシュ → WebView の順に表示し、外部リンク・Android の
 * バックキー・読み込み失敗の再読み込み・JS ブリッジを担う。
 * 仕様は docs/native-webview-shell.md を参照。
 */
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentType, RefAttributes } from "react";
import { ActivityIndicator, BackHandler, Linking, Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView as RNWebView } from "react-native-webview";
import type { WebViewProps } from "react-native-webview";
import type {
  ShouldStartLoadRequest,
  WebViewHttpErrorEvent,
  WebViewMessageEvent,
  WebViewNavigation,
} from "react-native-webview/lib/WebViewTypes";
import { buildBridgeInjectedScript, createBridgeDispatcher } from "@/bridge";
import type { BridgeError } from "@/bridge";
import { AnimatedSplash } from "@/components/AnimatedSplash";
import { AppButton } from "@/components/AppButton";
import { AppText } from "@/components/AppText";
import { WEB_URL } from "@/config";
import { colors } from "@/theme";

/** シェルが使う WebView の操作ハンドル。 */
type WebViewHandle = Pick<InstanceType<typeof RNWebView>, "goBack" | "reload" | "injectJavaScript">;

// react-native-webview のクラス型は ref を渡すと props が never に潰れるため、
// 関数コンポーネント型として扱い直す（実行時の実体は同じコンポーネント）。
const WebView = RNWebView as unknown as ComponentType<WebViewProps & RefAttributes<WebViewHandle>>;

const APP_SCHEME_PREFIX = "etaxagent://";
/** 初回読み込みが終わらなくても、スプラッシュを切り替える上限。 */
const SPLASH_FALLBACK_MS = 10_000;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  progressTrack: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: colors.lineSoft,
    zIndex: 50,
  },
  progressBar: { height: 3, backgroundColor: colors.accent },
  errorOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 12,
    zIndex: 80,
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    zIndex: 40,
  },
});

export function WebAppShell() {
  const insets = useSafeAreaInsets();
  const webViewRef = useRef<WebViewHandle>(null);
  const canGoBackRef = useRef(false);
  const currentUrlRef = useRef(WEB_URL);
  const [uri, setUri] = useState(WEB_URL);
  const [webReady, setWebReady] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [progress, setProgress] = useState(0);

  const handleSplashFinish = useCallback(() => setSplashDone(true), []);

  // 初回読み込みが長引いた場合も、スプラッシュで止め続けない。
  useEffect(() => {
    const timer = setTimeout(() => setWebReady(true), SPLASH_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, []);

  // カスタムスキームで呼ばれたら、対応パスを Web アプリ側で開く。
  useEffect(() => {
    const openAppSchemeUrl = (url: string) => {
      const rewritten = rewriteAppSchemeUrl(url);
      if (rewritten !== null) setUri(rewritten);
    };
    void Linking.getInitialURL().then((url) => {
      if (typeof url === "string") openAppSchemeUrl(url);
    });
    const subscription = Linking.addEventListener("url", (event) => openAppSchemeUrl(event.url));
    return () => subscription.remove();
  }, []);

  // Android のバックキーは WebView の履歴を優先する。
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (canGoBackRef.current) {
        webViewRef.current?.goBack();
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, []);

  const dispatchBridge = useMemo(
    () =>
      createBridgeDispatcher({
        resolve: (id, value) => {
          webViewRef.current?.injectJavaScript(
            `window.__eTaxNativeResolve && window.__eTaxNativeResolve(${JSON.stringify(id)}, ${JSON.stringify(value ?? null)}); true;`,
          );
        },
        reject: (id, error: BridgeError) => {
          webViewRef.current?.injectJavaScript(
            `window.__eTaxNativeReject && window.__eTaxNativeReject(${JSON.stringify(id)}, ${JSON.stringify(error)}); true;`,
          );
        },
      }),
    [],
  );

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      dispatchBridge(event.nativeEvent.data);
    },
    [dispatchBridge],
  );

  const handleShouldStartLoad = useCallback((request: ShouldStartLoadRequest): boolean => {
    const decision = decideNavigation(request.url);
    if (decision.kind === "internal") return true;
    if (decision.kind === "load") {
      setUri(decision.url);
      return false;
    }
    void Linking.openURL(request.url).catch(() => undefined);
    return false;
  }, []);

  const handleNavigationStateChange = useCallback((state: WebViewNavigation) => {
    canGoBackRef.current = state.canGoBack;
    currentUrlRef.current = state.url;
  }, []);

  const handleLoadEnd = useCallback(() => {
    setWebReady(true);
    setProgress(0);
  }, []);

  const handleError = useCallback(() => {
    setWebReady(true);
    setLoadFailed(true);
  }, []);

  const handleHttpError = useCallback((event: WebViewHttpErrorEvent) => {
    // メインフレームの HTTP エラーだけを失敗として扱う（画像等の副リソースは除く）。
    if (samePageUrl(event.nativeEvent.url, currentUrlRef.current)) {
      setWebReady(true);
      setLoadFailed(true);
    }
  }, []);

  const handleRetry = useCallback(() => {
    setLoadFailed(false);
    webViewRef.current?.reload();
  }, []);

  return (
    <View
      style={[
        styles.root,
        { paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <StatusBar style={splashDone ? "dark" : "light"} />
      <WebView
        ref={webViewRef}
        source={{ uri }}
        originWhitelist={["*"]}
        javaScriptEnabled
        domStorageEnabled
        thirdPartyCookiesEnabled
        sharedCookiesEnabled
        allowFileAccess
        setSupportMultipleWindows={false}
        injectedJavaScriptBeforeContentLoaded={buildBridgeInjectedScript()}
        onMessage={handleMessage}
        onShouldStartLoadWithRequest={handleShouldStartLoad}
        onNavigationStateChange={handleNavigationStateChange}
        onLoadProgress={(event) => setProgress(event.nativeEvent.progress)}
        onLoadEnd={handleLoadEnd}
        onError={handleError}
        onHttpError={handleHttpError}
      />
      {progress > 0 && progress < 1 ? (
        <View style={[styles.progressTrack, { top: insets.top }]}>
          <View style={[styles.progressBar, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      ) : null}
      {!webReady ? (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : null}
      {loadFailed ? (
        <View style={styles.errorOverlay}>
          <AppText size="lg" weight="bold" align="center">
            ページを読み込めませんでした
          </AppText>
          <AppText tone="muted" align="center">
            通信環境を確認して、もう一度お試しください。
          </AppText>
          <AppButton label="再読み込み" onPress={handleRetry} />
        </View>
      ) : null}
      {!splashDone ? <AnimatedSplash ready={webReady} onFinish={handleSplashFinish} /> : null}
    </View>
  );
}

type NavigationDecision = { kind: "internal" } | { kind: "external" } | { kind: "load"; url: string };

function decideNavigation(url: string): NavigationDecision {
  if (url === "about:blank") return { kind: "internal" };
  if (isSameOriginUrl(url, WEB_URL)) return { kind: "internal" };
  const rewritten = rewriteAppSchemeUrl(url);
  if (rewritten !== null) return { kind: "load", url: rewritten };
  return { kind: "external" };
}

function isSameOriginUrl(url: string, origin: string): boolean {
  if (!url.startsWith(origin)) return false;
  const rest = url.slice(origin.length);
  return rest === "" || rest.startsWith("/") || rest.startsWith("?") || rest.startsWith("#");
}

/** etaxagent://<path> を Web アプリの URL に読み替える。対象外なら null。 */
function rewriteAppSchemeUrl(url: string): string | null {
  if (!url.startsWith(APP_SCHEME_PREFIX)) return null;
  const path = url.slice(APP_SCHEME_PREFIX.length).replace(/^\/+/, "");
  return path === "" ? WEB_URL : `${WEB_URL}/${path}`;
}

/** クエリ・フラグメントを除いたページ URL が一致するか。 */
function samePageUrl(a: string, b: string): boolean {
  const strip = (value: string) => value.split(/[?#]/)[0];
  return strip(a) === strip(b);
}
