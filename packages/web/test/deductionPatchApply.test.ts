/**
 * deductionPatchApply.test.ts — エージェントの控除変更を、サーバーの保存値に
 * 当てて保存することの検証（applyDeductionPatchToSaved）。
 *
 * 担保すること:
 * - サーバーの保存値にパッチを当てて保存する
 * - 画面の編集でまとめ保存を待っている分は、取得の前にサーバーへ送る
 * - サーバーから読めなければ保存しない
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { jsonResponse, readStubRequest } from "./fetchStub";

const { freshDeductionState } = await import("@etax/shared");
const {
  applyDeductionPatchToSaved,
  cancelPendingDeductionSaves,
  fetchDeductionState,
  saveDeductionState,
} = await import("../src/utils/deductionStorage");

interface Call {
  method: string;
  body: { state?: Record<string, unknown> } | undefined;
}

let calls: Call[] = [];
let serverState: unknown = null;
let serverAvailable = true;
const originalFetch = globalThis.fetch;

beforeEach(() => {
  calls = [];
  serverState = null;
  serverAvailable = true;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const { method, body } = await readStubRequest(input, init);
    calls.push({ method, body: body ?? undefined });
    if (!serverAvailable) return jsonResponse(503, {});
    if (method === "PUT") {
      serverState =
        typeof body === "object" && body !== null && "state" in body ? body.state : null;
      return jsonResponse(200, {});
    }
    return jsonResponse(200, { year: 2025, state: serverState });
  }) as typeof fetch;
});

afterEach(() => {
  cancelPendingDeductionSaves();
  globalThis.fetch = originalFetch;
});

describe("applyDeductionPatchToSaved", () => {
  test("サーバーの保存値にパッチを当てる", async () => {
    serverState = {
      ...freshDeductionState(),
      salaryIncome: { revenue: 5_000_000, adjustmentEligible: false },
    };
    const ok = await applyDeductionPatchToSaved(2025, {
      deductions: { medicalExpensesPaid: 120_000 },
    });
    expect(ok).toBe(true);
    const put = calls.find((c) => c.method === "PUT");
    expect(put?.body?.state?.salaryIncome).toEqual({
      revenue: 5_000_000,
      adjustmentEligible: false,
    });
    expect((put?.body?.state?.deductions as Record<string, unknown>).medicalExpensesPaid).toBe(
      120_000,
    );
    expect((await fetchDeductionState(2025))?.salaryIncome.revenue).toBe(5_000_000);
  });

  test("まとめ保存を待っている画面の編集は、取得の前にサーバーへ送る", async () => {
    serverState = freshDeductionState();
    saveDeductionState(2025, { ...freshDeductionState(), filingType: "white" });
    const ok = await applyDeductionPatchToSaved(2025, { miscIncome: { income: 100_000 } });
    expect(ok).toBe(true);
    expect(calls.map((c) => c.method)).toEqual(["PUT", "GET", "PUT"]);
    const last = calls[2]?.body?.state;
    expect(last?.filingType).toBe("white");
    expect((last?.miscIncome as Record<string, unknown>).income).toBe(100_000);
  });

  test("サーバーから読めなければ保存しない", async () => {
    serverAvailable = false;
    const ok = await applyDeductionPatchToSaved(2025, { filingType: "white" });
    expect(ok).toBe(false);
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(0);
  });

  test("cancelPendingDeductionSaves はまとめ保存待ちのタイマーと内容を破棄する", async () => {
    serverState = freshDeductionState();
    saveDeductionState(2025, { ...freshDeductionState(), filingType: "white" });
    cancelPendingDeductionSaves();
    const ok = await applyDeductionPatchToSaved(2025, { miscIncome: { income: 50_000 } });
    expect(ok).toBe(true);
    // キャンセル済みなので最初のフラッシュ PUT が飛ばず GET → PUT だけになる
    expect(calls.map((c) => c.method)).toEqual(["GET", "PUT"]);
    const saved = calls[1]?.body?.state;
    expect(saved?.filingType).toBe(freshDeductionState().filingType);
  });
});
