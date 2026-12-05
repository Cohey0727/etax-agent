/**
 * formTemplateGateway.ts — 国税庁サイトからの様式 PDF の取得（gateways）。
 *
 * 取得先は同梱の固定 URL に限る（利用者が指定する URL は扱わない）。
 */
import { USER_AGENT } from "./userAgent";

/** 様式 PDF の取得を打ち切るまでの時間。 */
const FORM_TEMPLATE_FETCH_TIMEOUT_MS = 30_000;
/** 様式 PDF として受け取るバイト数の上限。 */
const MAX_FORM_TEMPLATE_BYTES = 20 * 1024 * 1024;

/** 様式 PDF を取得する。応答が異常・上限超過・通信失敗なら null。 */
export async function fetchFormTemplatePdf(url: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(FORM_TEMPLATE_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    if (Number(res.headers.get("content-length") ?? 0) > MAX_FORM_TEMPLATE_BYTES) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    return bytes.length > MAX_FORM_TEMPLATE_BYTES ? null : bytes;
  } catch {
    return null;
  }
}
