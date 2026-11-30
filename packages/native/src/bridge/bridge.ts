/**
 * bridge.ts — WebView 内の Web アプリとネイティブ側をつなぐ JS ブリッジ。
 * Web 側は window.eTaxNative.call(method, params) で呼び出し、結果は
 * Promise で受け取る。仕様は docs/native-webview-shell.md を参照。
 */
import Constants from "expo-constants";
import { Platform } from "react-native";

export const BRIDGE_VERSION = 1;

export type BridgeErrorCode = "NOT_IMPLEMENTED" | "UNAVAILABLE" | "INVALID_REQUEST" | "INTERNAL";

export type BridgeError = {
  code: BridgeErrorCode;
  message: string;
};

export type BridgeRequest = {
  type: "etax-bridge";
  id: string;
  method: string;
  params?: unknown;
};

export type AppInfo = {
  appVersion: string;
  platform: string;
  bridgeVersion: number;
};

export type BridgeResponders = {
  resolve: (id: string, value: unknown) => void;
  reject: (id: string, error: BridgeError) => void;
};

/** 定義済みだが未実装のメソッド。実装するまでは NOT_IMPLEMENTED を返す。 */
const NOT_IMPLEMENTED_METHODS: ReadonlySet<string> = new Set([
  "mynumber.getStatus",
  "mynumber.readBasicInfo",
  "notifications.getPermissionStatus",
  "biometrics.authenticate",
]);

export function getAppInfo(): AppInfo {
  return {
    appVersion: Constants.expoConfig?.version ?? "unknown",
    platform: Platform.OS,
    bridgeVersion: BRIDGE_VERSION,
  };
}

export function parseBridgeRequest(raw: string): BridgeRequest | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const candidate = parsed as Record<string, unknown>;
  if (candidate.type !== "etax-bridge") return null;
  if (typeof candidate.id !== "string" || candidate.id === "") return null;
  if (typeof candidate.method !== "string" || candidate.method === "") return null;
  return { type: "etax-bridge", id: candidate.id, method: candidate.method, params: candidate.params };
}

/**
 * WebView の onMessage に渡すディスパッチャを作る。
 * ブリッジ宛てでないメッセージは無視し、処理したら true を返す。
 */
export function createBridgeDispatcher(responders: BridgeResponders): (raw: string) => boolean {
  return (raw: string): boolean => {
    const request = parseBridgeRequest(raw);
    if (request === null) return false;
    if (request.method === "getAppInfo") {
      responders.resolve(request.id, getAppInfo());
      return true;
    }
    if (NOT_IMPLEMENTED_METHODS.has(request.method)) {
      responders.reject(request.id, {
        code: "NOT_IMPLEMENTED",
        message: `method is not implemented yet: ${request.method}`,
      });
      return true;
    }
    responders.reject(request.id, {
      code: "INVALID_REQUEST",
      message: `unknown method: ${request.method}`,
    });
    return true;
  };
}

/**
 * WebView へ読み込み前に注入するスクリプト。window.eTaxNative を定義する。
 * 戻り値の Promise の解決・却下は、ネイティブ側が __eTaxNativeResolve /
 * __eTaxNativeReject を注入して行う。
 */
export function buildBridgeInjectedScript(): string {
  return `
(function () {
  if (window.eTaxNative) return true;
  var pending = new Map();
  var seq = 0;
  window.__eTaxNativeResolve = function (id, value) {
    var entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    entry.resolve(value);
  };
  window.__eTaxNativeReject = function (id, error) {
    var entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    var err = new Error(error && error.message ? error.message : "bridge error");
    err.code = error && error.code ? error.code : "INTERNAL";
    entry.reject(err);
  };
  window.eTaxNative = {
    bridgeVersion: ${BRIDGE_VERSION},
    call: function (method, params) {
      return new Promise(function (resolve, reject) {
        if (!window.ReactNativeWebView) {
          var err = new Error("native bridge is not available");
          err.code = "UNAVAILABLE";
          reject(err);
          return;
        }
        seq += 1;
        var id = "etax-" + seq + "-" + Date.now();
        pending.set(id, { resolve: resolve, reject: reject });
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: "etax-bridge",
          id: id,
          method: method,
          params: params === undefined ? null : params
        }));
      });
    }
  };
  return true;
})();
true;
`;
}
