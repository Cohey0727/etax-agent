/**
 * filingInputsLoad.test.ts — 申告入力・納税者情報・開業届の入力の読み込みで、
 * 取得失敗を未保存と取り違えてサーバーの保存値を上書きしないことの検証。
 *
 * 担保すること:
 * - 取得に失敗したら、読み込み失敗として返し、保存はしない
 * - 申告入力は未保存（state: null）なら空の入力を返し、保存値があれば
 *   その値を返す（読み込みでは一切保存しない）
 * - 納税者情報はサーバーの保存値をそのまま返し、読み込みでは保存しない
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";

const { fetchDeductionState } = await import(
  "../src/components/organisms/filing/DeductionPanel/deductionStorage"
);
const { emptyTaxpayer, loadTaxpayer } = await import(
  "../src/components/organisms/filing/TaxpayerProfilePanel/taxpayerStorage"
);
const { loadBusinessStartInputs } = await import(
  "../src/components/organisms/filing/hooks/useBusinessStartInputs/businessStartStorage"
);

interface Call {
  method: string;
  url: string;
  body: unknown;
}

let calls: Call[] = [];
const originalFetch = globalThis.fetch;

/** GET には routes の応答（無ければ 503）、PUT には 200 を返す fetch に差し替える。 */
function mockFetch(routes: Record<string, { status: number; body?: unknown }>): void {
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (method !== "GET") return new Response("{}", { status: 200 });
    const route = routes[url] ?? { status: 503, body: { error: "unavailable" } };
    return new Response(JSON.stringify(route.body ?? {}), { status: route.status });
  }) as typeof fetch;
}

beforeEach(() => {
  calls = [];
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("申告入力（fetchDeductionState）", () => {
  test("取得に失敗したら null を返し、保存はしない", async () => {
    mockFetch({});
    expect(await fetchDeductionState(2025)).toBeNull();
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(0);
  });

  test("未保存なら空の入力を返し、保存はしない", async () => {
    mockFetch({ "/api/filing-inputs/2025": { status: 200, body: { year: 2025, state: null } } });
    const state = await fetchDeductionState(2025);
    expect(state?.filingType).toBe("blue65");
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(0);
  });

  test("保存値があればその値を返す", async () => {
    mockFetch({
      "/api/filing-inputs/2025": { status: 200, body: { year: 2025, state: { filingType: "blue55" } } },
    });
    const state = await fetchDeductionState(2025);
    expect(state?.filingType).toBe("blue55");
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(0);
  });
});

describe("納税者情報（loadTaxpayer）", () => {
  const saved = { ...emptyTaxpayer(), name: "山田太郎", address: "東京都千代田区" };

  test("取得に失敗したら null を返し、保存はしない", async () => {
    mockFetch({});
    expect(await loadTaxpayer(2025)).toBeNull();
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(0);
  });

  test("サーバーの保存値をそのまま返し、引き継ぎ元も伝える", async () => {
    mockFetch({
      "/api/taxpayer/2025": { status: 200, body: { taxpayer: saved, carried_from: 2024 } },
    });
    const loaded = await loadTaxpayer(2025);
    expect(loaded?.taxpayer.name).toBe("山田太郎");
    expect(loaded?.carriedFrom).toBe(2024);
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(0);
  });
});

describe("開業届の入力（loadBusinessStartInputs）", () => {
  test("取得失敗・未保存・保存済みを区別して返す", async () => {
    mockFetch({});
    expect((await loadBusinessStartInputs()).status).toBe("failed");

    mockFetch({ "/api/business-start-inputs": { status: 200, body: { state: null, updated_at: null } } });
    expect((await loadBusinessStartInputs()).status).toBe("empty");

    mockFetch({
      "/api/business-start-inputs": {
        status: 200,
        body: { state: { start_date: "2025-04-01" }, updated_at: "2025-04-02T00:00:00.000Z" },
      },
    });
    const loaded = await loadBusinessStartInputs();
    expect(loaded.status).toBe("loaded");
    if (loaded.status === "loaded") {
      expect(loaded.value.start_date).toBe("2025-04-01");
      expect(loaded.value.offices).toHaveLength(2);
    }
  });
});
