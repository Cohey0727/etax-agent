const APP_SCHEME_PREFIX = "etaxagent://";
const ALLOWED_EXTERNAL_PROTOCOLS = new Set(["https:", "http:", "mailto:", "tel:"]);

export type NavigationDecision =
  | { kind: "internal" }
  | { kind: "external" }
  | { kind: "ignore" }
  | { kind: "load"; url: string };

export function isSameOriginUrl(candidateUrl: string, baseUrl: string): boolean {
  try {
    return new URL(candidateUrl).origin === new URL(baseUrl).origin;
  } catch {
    return false;
  }
}

export function isAllowedExternalUrl(url: string): boolean {
  try {
    return ALLOWED_EXTERNAL_PROTOCOLS.has(new URL(url).protocol);
  } catch {
    return false;
  }
}

/**
 * etaxagent://<path> を Web アプリの URL に読み替える。対象外なら null。
 * auth-callback に生セッショントークン（token=...）が含まれる場合は
 * Web 側 GET URL への漏洩を防ぐため null を返す。
 */
export function rewriteAppSchemeUrl(url: string, baseUrl: string): string | null {
  if (!url.startsWith(APP_SCHEME_PREFIX)) return null;
  const rest = url.slice(APP_SCHEME_PREFIX.length).replace(/^\/+/, "");
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  if (rest === "") return normalizedBase;
  const target = `${normalizedBase}/${rest}`;
  try {
    const parsed = new URL(target);
    if (parsed.pathname === "/auth-callback" && parsed.searchParams.has("token")) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function decideNavigation(url: string, baseUrl: string): NavigationDecision {
  if (url === "about:blank") return { kind: "internal" };
  if (isSameOriginUrl(url, baseUrl)) return { kind: "internal" };
  if (url.startsWith(APP_SCHEME_PREFIX)) {
    const rewritten = rewriteAppSchemeUrl(url, baseUrl);
    return rewritten !== null ? { kind: "load", url: rewritten } : { kind: "ignore" };
  }
  return isAllowedExternalUrl(url) ? { kind: "external" } : { kind: "ignore" };
}

/** クエリ・フラグメントを除いたページ URL が一致するか。 */
export function samePageUrl(a: string, b: string): boolean {
  const strip = (value: string) => value.split(/[?#]/)[0];
  return strip(a) === strip(b);
}
