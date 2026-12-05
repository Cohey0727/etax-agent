/**
 * fetchStub.ts — テストで差し替えた fetch が受けたリクエストの読み替えと、応答の組み立て。
 *
 * API の呼び出しは Request 1つで fetch へ渡り（URL はテスト用のオリジン付き）、
 * 署名付き URL へのアップロードは URL と RequestInit で渡る。どちらも
 * 同じ形（パス・メソッド・JSON ボディ・中断の signal）に揃えて検証できるようにする。
 */

/** preload.ts で API の呼び出し先にしたオリジン。 */
const testApiOrigin = "http://localhost";

export interface StubRequest {
  /** API はパスとクエリ、それ以外（ストレージ等）は URL 全体。 */
  url: string;
  method: string;
  /** JSON ボディ（無い・JSON でなければ null）。 */
  body: unknown;
  signal: AbortSignal;
}

/** fetch の引数をリクエストに読み替える。 */
export async function readStubRequest(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<StubRequest> {
  const request = new Request(input, init);
  const url = new URL(request.url);
  const isJson = request.headers.get("content-type")?.includes("application/json") ?? false;
  const text = isJson ? await request.text() : "";
  return {
    url: url.origin === testApiOrigin ? `${url.pathname}${url.search}` : request.url,
    method: request.method,
    body: text ? (JSON.parse(text) as unknown) : null,
    // Request から作り直した Request の signal は、元の中断を伝えない実装がある
    signal: input instanceof Request ? input.signal : (init?.signal ?? request.signal),
  };
}

/** JSON の応答。 */
export const jsonResponse = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
