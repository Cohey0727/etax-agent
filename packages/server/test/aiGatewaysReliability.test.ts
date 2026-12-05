/**
 * aiGatewaysReliability.test.ts — LLM / SystemOne / OCR ゲートウェイと一括判定の耐障害性検証。
 */
import { afterEach, describe, expect, test } from "bun:test";
import { accountCriteria } from "@etax/shared";
import { createLlmClient, LLMError } from "../src/gateways/llmGateway";
import { recognizeImageText } from "../src/gateways/ocrGateway";
import {
  createSystemOneClient,
  SystemOneClient,
  SystemOneError,
} from "../src/gateways/systemOneGateway";
import { AgentConfig, setSystemOneOverrides } from "../src/lib/config";
import {
  classifyAccount,
  classifyAccountsBatch,
} from "../src/services/classification/classifyAccount";
import { loadClassifyDeps } from "../src/services/classification/loadClassifyDeps";
import {
  ReceiptAnalysisError,
  resolveReceiptImage,
} from "../src/services/receipts/resolveReceiptImage";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.ETAX_AUTH_MODE;
  setSystemOneOverrides({});
});

function stubConfig(overrides: Partial<AgentConfig>): AgentConfig {
  const apiKey = overrides.apiKey ?? "sk-test";
  return {
    schema: overrides.schema ?? "openai",
    apiKey,
    baseUrl: overrides.baseUrl ?? "https://llm.example",
    model: overrides.model ?? "test-model",
    requireKey: () => apiKey,
  };
}

describe("llmGateway の互換性・異常応答処理", () => {
  test("ClaudeLLM は末尾 /v1 つき baseUrl でも /v1/messages を1重で呼ぶ", async () => {
    let calledUrl = "";
    let sentBody: Record<string, unknown> = {};
    globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      calledUrl = String(input);
      sentBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      return new Response(JSON.stringify({ content: [{ type: "text", text: "ok" }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const client = createLlmClient(
      stubConfig({ schema: "claude", baseUrl: "https://api.anthropic.com/v1" }),
    );
    const res = await client.chat([
      { role: "user", content: "hi" },
      { role: "tool", tool_call_id: "t1", content: "r1" },
      { role: "tool", tool_call_id: "t2", content: "r2" },
    ]);
    expect(calledUrl).toBe("https://api.anthropic.com/v1/messages");
    expect(res.content).toBe("ok");
    // 連続する tool 結果は1つの user メッセージに統合される
    const msgs = sentBody["messages"] as Array<{ role: string; content: unknown }>;
    expect(msgs).toHaveLength(2);
    expect(msgs[1]?.role).toBe("user");
    expect(Array.isArray(msgs[1]?.content)).toBe(true);
    expect((msgs[1]?.content as unknown[]).length).toBe(2);
  });

  test("ClaudeLLM は content を欠く不正エンベロープを LLMError にする", async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "unexpected" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })) as unknown as typeof fetch;

    const client = createLlmClient(stubConfig({ schema: "claude" }));
    await expect(client.chat([{ role: "user", content: "hi" }])).rejects.toBeInstanceOf(LLMError);
  });

  test("HTML などの非 JSON 200 応答を SyntaxError ではなく LLMError にする", async () => {
    globalThis.fetch = (async () =>
      new Response("<html>502 Bad Gateway</html>", {
        status: 200,
        headers: { "Content-Type": "text/html" },
      })) as unknown as typeof fetch;

    const client = createLlmClient(stubConfig({ schema: "openai" }));
    await expect(client.chat([{ role: "user", content: "hi" }])).rejects.toBeInstanceOf(LLMError);
  });

  test("OpenAICompatibleLLM は tool_calls が非配列・content が配列パートでも安全に処理する", async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: [
                  { type: "text", text: "こんにちは" },
                  { type: "text", text: "世界" },
                ],
                tool_calls: "not-an-array",
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )) as unknown as typeof fetch;

    const client = createLlmClient(stubConfig({ schema: "openai" }));
    const res = await client.chat([{ role: "user", content: "hi" }]);
    expect(res.content).toBe("こんにちは世界");
    expect(res.toolCalls).toEqual([]);
  });
});

describe("SystemOne ゲートウェイと一括判定の耐障害性", () => {
  test("既知科目外のハルシネーションや範囲外確率を除外する", async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          answers: {
            account: {
              choice: "存在しない謎科目",
              probabilities: {
                存在しない謎科目: 0.99,
                消耗品費: 0.72,
                雑費: 1.5, // 範囲外
              },
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )) as unknown as typeof fetch;

    const client = createSystemOneClient({
      baseUrl: "https://systemone.example",
      apiKey: null,
      model: null,
    });
    const result = await classifyAccount("コピー用紙購入", {
      history: [],
      systemOne: client,
    });
    expect(result.source).toBe("systemone");
    expect(result.account).toBe("消耗品費");
    expect(result.confidence).toBe(0.72);
    expect(result.candidates).toEqual([{ account: "消耗品費", probability: 0.72 }]);
  });

  test("SystemOne が非 JSON 200 を返したら SystemOneError にする", async () => {
    globalThis.fetch = (async () =>
      new Response("<html>error</html>", { status: 200 })) as unknown as typeof fetch;
    const client = createSystemOneClient({
      baseUrl: "https://systemone.example",
      apiKey: null,
      model: null,
    });
    await expect(client.judgeAccount("テスト", accountCriteria)).rejects.toBeInstanceOf(
      SystemOneError,
    );
  });

  test("classifyAccountsBatch は重複摘要を1回だけ判定し、連続失敗時はサーキットブレーカーで即フォールバックする", async () => {
    let calls = 0;
    const okClient: SystemOneClient = {
      async judgeAccount() {
        calls += 1;
        return { probabilities: { 消耗品費: 0.8 }, top: "消耗品費" };
      },
    };
    const deduped = await classifyAccountsBatch(
      ["AMAZON CO JP", "amazon co jp", "ＡＭＡＺＯＮ　ＣＯ　ＪＰ"],
      { history: [], systemOne: okClient },
    );
    expect(calls).toBe(1);
    expect(deduped).toHaveLength(3);
    expect(deduped.every((r) => r.account === "消耗品費")).toBe(true);

    let failCalls = 0;
    const failingClient: SystemOneClient = {
      async judgeAccount() {
        failCalls += 1;
        throw new SystemOneError("timeout");
      },
    };
    const fallback = await classifyAccountsBatch(
      ["不明商店A", "不明商店B", "不明商店C", "不明商店D", "不明商店E"],
      { history: [], systemOne: failingClient },
    );
    expect(failCalls).toBe(2);
    expect(fallback).toHaveLength(5);
    expect(fallback.every((r) => r.source === "none")).toBe(true);
  });

  test("classifyAccountsBatch は初回成功後に残りの一意摘要を並列実行する", async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const slowClient: SystemOneClient = {
      async judgeAccount() {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 20);
        });
        inFlight -= 1;
        return { probabilities: { 消耗品費: 0.9 }, top: "消耗品費" };
      },
    };
    const results = await classifyAccountsBatch(
      ["並列商店1", "並列商店2", "並列商店3", "並列商店4", "並列商店5"],
      { history: [], systemOne: slowClient },
    );
    expect(results).toHaveLength(5);
    expect(results.every((r) => r.source === "systemone")).toBe(true);
    expect(maxInFlight).toBeGreaterThan(1);
    expect(maxInFlight).toBeLessThanOrEqual(4);
  });

  test("loadClassifyDeps は保存済み URL が SSRF 違反でも 500 にせず systemOne=null へフォールバックする", async () => {
    process.env.ETAX_AUTH_MODE = "required";
    setSystemOneOverrides({ baseUrl: "http://169.254.169.254/latest" });
    const deps = await loadClassifyDeps();
    expect(deps.systemOne).toBeNull();
  });
});

describe("領収書画像検証と OCR の安全性", () => {
  test("resolveReceiptImage はマジックバイト偽装の imageBase64 を 400 で拒否する", async () => {
    await expect(
      resolveReceiptImage({ imageBase64: "SGVsbG8=", mimeType: "image/png" }),
    ).rejects.toMatchObject({ status: 400 } satisfies Partial<ReceiptAnalysisError>);
  });

  test("recognizeImageText は破損データでプロセスを落とさず Promise を reject する", async () => {
    await expect(
      recognizeImageText({ mimeType: "image/png", dataBase64: "SGVsbG8=" }),
    ).rejects.toThrow();
  });
});
