/**
 * agentSafety.test.ts — 対話エージェントの入力上限・権限ゲート・ツール実行安全性の検証。
 */
import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { runWithTenant } from "../src/lib/tenantContext";
import { createAgentTools, MAX_TOTAL_TOOL_CALLS } from "../src/services/agent/agentAiTools";
import { AgentChatError, executeAgentChat } from "../src/services/agent/executeAgentChat";
import { resolveAgentConfig } from "../src/services/agent/resolveAgentConfig";
import { MAX_TOOL_STEPS, turnReply } from "../src/services/agent/runAgentTurn";
import { AgentContext, ToolCallLog, dispatchTool } from "../src/services/agent/agentTools";
import { dispatchMcpTool } from "../src/services/mcp/mcpTools";
import "../src/app";

let savedDbUrl: string | undefined;
let savedAuthMode: string | undefined;
let savedStripeKey: string | undefined;
let savedStripePrice: string | undefined;
let savedAgentKey: string | undefined;

beforeAll(() => {
  savedDbUrl = process.env.DATABASE_URL;
  savedAuthMode = process.env.ETAX_AUTH_MODE;
  savedStripeKey = process.env.STRIPE_SECRET_KEY;
  savedStripePrice = process.env.STRIPE_PRICE_ID;
  savedAgentKey = process.env.AGENT_API_KEY;
  delete process.env.DATABASE_URL;
});

afterEach(() => {
  if (savedAuthMode === undefined) delete process.env.ETAX_AUTH_MODE;
  else process.env.ETAX_AUTH_MODE = savedAuthMode;
  if (savedStripeKey === undefined) delete process.env.STRIPE_SECRET_KEY;
  else process.env.STRIPE_SECRET_KEY = savedStripeKey;
  if (savedStripePrice === undefined) delete process.env.STRIPE_PRICE_ID;
  else process.env.STRIPE_PRICE_ID = savedStripePrice;
  if (savedAgentKey === undefined) delete process.env.AGENT_API_KEY;
  else process.env.AGENT_API_KEY = savedAgentKey;
});

afterAll(() => {
  if (savedDbUrl !== undefined) process.env.DATABASE_URL = savedDbUrl;
});

describe("executeAgentChat の入力検証", () => {
  test("空の messages 配列（添付なし）を 400 で拒否する", async () => {
    process.env.AGENT_API_KEY = "sk-test-dummy";
    await expect(executeAgentChat({ messages: [] })).rejects.toMatchObject({
      status: 400,
    } satisfies Partial<AgentChatError>);
  });

  test("メッセージ件数上限を超える履歴を 400 で拒否する", async () => {
    process.env.AGENT_API_KEY = "sk-test-dummy";
    const messages = Array.from({ length: 101 }, (_, i) => ({
      role: "user",
      content: `msg-${i}`,
    }));
    await expect(executeAgentChat({ messages })).rejects.toMatchObject({
      status: 400,
    } satisfies Partial<AgentChatError>);
  });

  test("添付の URL SSRF 入力を 400 で拒否する", async () => {
    process.env.AGENT_API_KEY = "sk-test-dummy";
    await expect(
      executeAgentChat({
        messages: [{ role: "user", content: "見て" }],
        attachments: [
          { name: "x.png", mimeType: "image/png", dataBase64: "http://127.0.0.1:43107/api/health" },
        ],
      }),
    ).rejects.toMatchObject({ status: 400 } satisfies Partial<AgentChatError>);
  });
});

describe("resolveAgentConfig の SaaS 無料プラン保護", () => {
  test("SaaS 課金有効時、未課金ユーザーへサーバーの AGENT_API_KEY を流用しない", async () => {
    process.env.ETAX_AUTH_MODE = "required";
    process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
    process.env.STRIPE_PRICE_ID = "price_dummy";
    process.env.AGENT_API_KEY = "sk-operator-secret";

    const withoutOwnKey = await resolveAgentConfig();
    expect(withoutOwnKey.apiKey).toBeNull();

    const withOwnKey = await resolveAgentConfig({ apiKey: "sk-user-byok" });
    expect(withOwnKey.apiKey).toBe("sk-user-byok");
  });
});

describe("匿名ユーザーの接続テスト拒否", () => {
  test("MCP の test_agent_connection は匿名ユーザーを拒否する", async () => {
    const res = await runWithTenant(999, () => dispatchMcpTool("test_agent_settings", {}), {
      anonymous: true,
      mcpScope: "write",
    });
    expect(res.isError).toBe(true);
    expect(res.content[0]?.text).toContain("匿名利用では利用できません");
  });
});

describe("エージェントツールの実行安全性", () => {
  test("set_deductions が配列や範囲外年度を拒否し、成功時は同一ターン内の ctx.deductions を更新する", async () => {
    const ctx: AgentContext = {
      transactions: [
        {
          date: "2025-05-01",
          year: 2025,
          description: "売上",
          amount: 1_000_000,
          account: "銀行",
          category: "売上高",
          income_type: "business",
          tax_category: "課税売上10%",
          business_ratio_percent: 100,
        },
      ],
    };
    const badArray = dispatchTool("set_deductions", { year: 2025, deductions: [] }, ctx) as {
      error?: string;
    };
    expect(badArray.error).toContain("JSON オブジェクト");

    const badYear = dispatchTool("set_deductions", { year: 99999, filing_type: "white" }, ctx) as {
      error?: string;
    };
    expect(badYear.error).toContain("year");

    const log: ToolCallLog[] = [];
    const tools = createAgentTools(ctx, log);
    const setRes = (await tools.set_deductions.execute!(
      { year: 2025, filing_type: "white" },
      { toolCallId: "t1", messages: [], context: {} },
    )) as { ok?: boolean };
    expect(setRes.ok).toBe(true);

    // 同一ターン内で後続の aggregate_year が更新後の filingType="white"（青色控除0円）を読む
    const aggRes = (await tools.aggregate_year.execute!(
      { year: 2025 },
      { toolCallId: "t2", messages: [], context: {} },
    )) as { blue_deduction_total?: number };
    expect(aggRes.blue_deduction_total).toBe(0);
  });

  test("1ターンのツール実行回数が上限を超えたら打ち切る", async () => {
    const ctx: AgentContext = { transactions: [] };
    const log: ToolCallLog[] = [];
    const tools = createAgentTools(ctx, log);
    for (let i = 0; i < MAX_TOTAL_TOOL_CALLS; i++) {
      await tools.import_csv_info.execute!({}, { toolCallId: `c${i}`, messages: [], context: {} });
    }
    const overflow = (await tools.import_csv_info.execute!(
      {},
      { toolCallId: "overflow", messages: [], context: {} },
    )) as { ok?: boolean; error?: string };
    expect(overflow.ok).toBe(false);
    expect(overflow.error).toContain(String(MAX_TOTAL_TOOL_CALLS));
  });

  test("turnReply は finishReason=length のとき打ち切り注記を付ける", () => {
    const reply = turnReply("途中まで回答", 2, "length");
    expect(reply).toContain("途中まで回答");
    expect(reply).toContain("打ち切られました");
    expect(turnReply("完了", MAX_TOOL_STEPS, "stop")).toBe("完了");
  });
});
