/** API の接続先オリジン。EXPO_PUBLIC_API_URL で差し替えでき、既定は本番。 */
const DEFAULT_API_URL = "https://mini-etaxapi.spaghetti-monster.com";

export function resolveApiUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (typeof configured === "string" && configured.trim() !== "") {
    return configured.trim().replace(/\/+$/, "");
  }
  return DEFAULT_API_URL;
}

export const API_URL = resolveApiUrl();

/** WebView シェルが表示する Web アプリのオリジン。EXPO_PUBLIC_WEB_URL で差し替えでき、既定は本番。 */
const DEFAULT_WEB_URL = "https://mini-etax.spaghetti-monster.com";

export function resolveWebUrl(): string {
  const configured = process.env.EXPO_PUBLIC_WEB_URL;
  if (typeof configured === "string" && configured.trim() !== "") {
    return configured.trim().replace(/\/+$/, "");
  }
  return DEFAULT_WEB_URL;
}

export const WEB_URL = resolveWebUrl();
