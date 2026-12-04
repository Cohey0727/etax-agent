import { describe, expect, test } from "bun:test";
import {
  decideNavigation,
  isAllowedExternalUrl,
  isSameOriginUrl,
  rewriteAppSchemeUrl,
} from "../src/components/WebAppShell/webShellNavigation";

const BASE = "https://etax-agent.occam.co.jp";

describe("webShellNavigation", () => {
  test("同一オリジン判定はスキーム・ホスト・ポートを厳密に照合する", () => {
    expect(isSameOriginUrl("https://etax-agent.occam.co.jp/ledger", BASE)).toBe(true);
    expect(isSameOriginUrl("http://etax-agent.occam.co.jp/ledger", BASE)).toBe(false);
    expect(isSameOriginUrl("https://etax-agent.occam.co.jp:8443/ledger", BASE)).toBe(false);
    expect(isSameOriginUrl("https://evil.example/ledger", BASE)).toBe(false);
  });

  test("外部遷移は安全なスキームだけを許可する", () => {
    expect(isAllowedExternalUrl("https://example.com")).toBe(true);
    expect(isAllowedExternalUrl("mailto:support@example.com")).toBe(true);
    expect(isAllowedExternalUrl("tel:0312345678")).toBe(true);
    expect(isAllowedExternalUrl("javascript:alert(1)")).toBe(false);
    expect(isAllowedExternalUrl("file:///etc/passwd")).toBe(false);
    expect(isAllowedExternalUrl("intent://scan/#Intent;end")).toBe(false);
  });

  test("カスタムスキームの読み替えはクエリを保持し、生セッショントークン付き auth-callback を遮断する", () => {
    expect(rewriteAppSchemeUrl("etaxagent://filing/2025?tab=deductions", BASE)).toBe(
      "https://etax-agent.occam.co.jp/filing/2025?tab=deductions",
    );
    expect(rewriteAppSchemeUrl("etaxagent://auth-callback?token=secret", BASE)).toBeNull();
    expect(decideNavigation("etaxagent://auth-callback?token=secret", BASE)).toEqual({
      kind: "ignore",
    });
  });

  test("危険なスキームへの遷移は無視する", () => {
    expect(decideNavigation("intent://foo", BASE)).toEqual({ kind: "ignore" });
    expect(decideNavigation("https://www.nta.go.jp/", BASE)).toEqual({ kind: "external" });
  });
});
