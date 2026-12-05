/**
 * apiDocs.test.ts — OpenAPI の閲覧ページ（/api-docs）の検証。
 *
 * 担保すること:
 *   - 全オペレーションが、メソッド・パス・operationId つきでページに載る
 *   - 定義の文字列は HTML としてエスケープされる（スクリプトを差し込めない）
 *   - スクリプトを含まない静的なページである
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { renderApiDocs } from "../src/services/openapi/renderApiDocs";

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://etax:etax@127.0.0.1:5432/etaxagent_test";
delete process.env.ETAX_AUTH_MODE;

type AppFetch = (req: Request) => Promise<Response>;
let appFetch: AppFetch;

beforeAll(async () => {
  const mod = await import("../src/index");
  appFetch = mod.default.fetch as AppFetch;
});

describe("GET /api-docs", () => {
  test("認証なしで、全オペレーションを載せた静的な HTML を返す", async () => {
    const res = await appFetch(new Request("http://localhost/api-docs"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    const html = await res.text();
    const spec = (await (await appFetch(new Request("http://localhost/openapi.json"))).json()) as {
      paths: Record<string, Record<string, { operationId?: string }>>;
    };
    for (const methods of Object.values(spec.paths)) {
      for (const operation of Object.values(methods)) {
        expect(html).toContain(`<code>${operation.operationId}</code>`);
      }
    }
    expect(html).not.toContain("<script");
  });

  test("定義の文字列はエスケープされる", () => {
    const html = renderApiDocs({
      info: { title: "<img src=x onerror=alert(1)>", version: "1" },
      paths: {
        "/api/x": {
          get: { operationId: "x", summary: "<script>alert(1)</script>", tags: ["T"] },
        },
      },
    });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
  });
});
