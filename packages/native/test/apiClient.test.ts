import { json, restoreFetch, secureStore, stubFetch } from "./nativeMocks";
import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";

const sdk = await import("@etax/api-client");
const { anonymousRequest, ApiError, dataOf, dataOrNull } = await import("../src/api/client");
const { clearSessionToken, currentSessionToken, saveSessionToken, subscribeSessionToken } =
  await import("../src/api/session");

afterEach(() => {
  restoreFetch();
});

afterAll(async () => {
  await clearSessionToken();
  secureStore.clear();
});

describe("API 呼び出しの期限", () => {
  test("期限までに応答が無ければ ApiError(0) で打ち切る", async () => {
    globalThis.fetch = ((input: RequestInfo | URL) =>
      new Promise<Response>((_resolve, reject) => {
        if (!(input instanceof Request)) return;
        input.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      })) as typeof fetch;
    const error = await dataOf(sdk.getHealth({ meta: { timeoutMs: 20 } })).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 0, message: "サーバーからの応答がありませんでした" });
  });

  test("通信できないときは接続できない旨の ApiError(0)", async () => {
    stubFetch(() => {
      throw new TypeError("Network request failed");
    });
    await expect(dataOf(sdk.getHealth())).rejects.toMatchObject({
      status: 0,
      message: "ネットワークに接続できませんでした",
    });
  });
});

describe("セッションの失効（401）", () => {
  beforeEach(async () => {
    await saveSessionToken("token-a");
  });

  test("送ったトークンが 401 で拒否されたら、トークンを消して購読者へ知らせる", async () => {
    const notified: (string | null)[] = [];
    const unsubscribe = subscribeSessionToken((token) => notified.push(token));
    stubFetch(() => json(401, { message: "ログインが必要です" }));
    expect(await dataOrNull(sdk.listTransactions())).toBeNull();
    unsubscribe();
    expect(currentSessionToken()).toBeNull();
    expect(notified).toEqual([null]);
  });

  test("トークンを送らない呼び出し（ログイン等）の 401 ではトークンを消さない", async () => {
    stubFetch(() => json(401, { error: "メールアドレスまたはパスワードが違います" }));
    const login = sdk.authLogin({ ...anonymousRequest, body: { email: "a@example.com", password: "x" } });
    await expect(dataOf(login)).rejects.toMatchObject({
      status: 401,
    });
    expect(currentSessionToken()).toBe("token-a");
  });

  test("応答を待つ間にトークンが替わっていたら、新しいトークンは消さない", async () => {
    stubFetch(async () => {
      await saveSessionToken("token-b");
      return json(401, { message: "ログインが必要です" });
    });
    await dataOrNull(sdk.listTransactions());
    expect(currentSessionToken()).toBe("token-b");
  });
});
