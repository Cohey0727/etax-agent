import { describe, expect, mock, test } from "bun:test";

mock.module("expo-constants", () => ({
  default: { expoConfig: { version: "9.9.9" } },
}));
mock.module("react-native", () => ({
  Platform: { OS: "android" },
}));

const { BRIDGE_VERSION, buildBridgeInjectedScript, createBridgeDispatcher, parseBridgeRequest } =
  await import("../src/bridge");
import type { BridgeError } from "../src/bridge";

function createResponders() {
  const resolved: { id: string; value: unknown }[] = [];
  const rejected: { id: string; error: BridgeError }[] = [];
  return {
    resolved,
    rejected,
    responders: {
      resolve: (id: string, value: unknown) => {
        resolved.push({ id, value });
      },
      reject: (id: string, error: BridgeError) => {
        rejected.push({ id, error });
      },
    },
  };
}

describe("parseBridgeRequest", () => {
  test("正しい形式の JSON をリクエストとして読む", () => {
    const request = parseBridgeRequest(
      JSON.stringify({ type: "etax-bridge", id: "a1", method: "getAppInfo", params: null }),
    );
    expect(request).toEqual({ type: "etax-bridge", id: "a1", method: "getAppInfo", params: null });
  });

  test.each([
    "not json",
    JSON.stringify({ type: "other", id: "a1", method: "getAppInfo" }),
    JSON.stringify({ type: "etax-bridge", method: "getAppInfo" }),
    JSON.stringify({ type: "etax-bridge", id: "a1" }),
    JSON.stringify(null),
  ])("不正な入力は null を返す: %s", (raw: string) => {
    expect(parseBridgeRequest(raw)).toBeNull();
  });
});

describe("createBridgeDispatcher", () => {
  test("getAppInfo はアプリ情報を resolve する", () => {
    const { resolved, rejected, responders } = createResponders();
    const dispatch = createBridgeDispatcher(responders);
    const handled = dispatch(JSON.stringify({ type: "etax-bridge", id: "a1", method: "getAppInfo" }));
    expect(handled).toBe(true);
    expect(rejected).toEqual([]);
    expect(resolved).toEqual([
      { id: "a1", value: { appVersion: "9.9.9", platform: "android", bridgeVersion: BRIDGE_VERSION } },
    ]);
  });

  test("定義のみのメソッドは NOT_IMPLEMENTED を reject する", () => {
    const { resolved, rejected, responders } = createResponders();
    const dispatch = createBridgeDispatcher(responders);
    const handled = dispatch(JSON.stringify({ type: "etax-bridge", id: "b2", method: "mynumber.getStatus" }));
    expect(handled).toBe(true);
    expect(resolved).toEqual([]);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.id).toBe("b2");
    expect(rejected[0]?.error.code).toBe("NOT_IMPLEMENTED");
  });

  test("未定義のメソッドは INVALID_REQUEST を reject する", () => {
    const { rejected, responders } = createResponders();
    const dispatch = createBridgeDispatcher(responders);
    dispatch(JSON.stringify({ type: "etax-bridge", id: "c3", method: "unknown.method" }));
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.error.code).toBe("INVALID_REQUEST");
  });

  test("ブリッジ宛てでないメッセージは無視する", () => {
    const { resolved, rejected, responders } = createResponders();
    const dispatch = createBridgeDispatcher(responders);
    expect(dispatch(JSON.stringify({ hello: "world" }))).toBe(false);
    expect(resolved).toEqual([]);
    expect(rejected).toEqual([]);
  });
});

describe("buildBridgeInjectedScript", () => {
  test("window.eTaxNative の定義と版数を含む", () => {
    const script = buildBridgeInjectedScript();
    expect(script).toContain("window.eTaxNative");
    expect(script).toContain(`bridgeVersion: ${BRIDGE_VERSION}`);
    expect(script).toContain("__eTaxNativeResolve");
    expect(script).toContain("__eTaxNativeReject");
  });
});
