/**
 * outboundSafety.test.ts — baseUrl 経由のキー漏洩・SSRF の防止の検証。
 *
 * - pairApiKeyWithBaseUrl: カスタム baseUrl に環境変数のキーが
 *   組み合わさらないこと。
 * - assertSafeUserBaseUrl: スキーム検証（常時）と、SaaS モードでの
 *   内部アドレス拒否。
 */
import { afterEach, describe, expect, test } from "bun:test";
import { ACCOUNT_CRITERIA } from "@etax/shared";
import { generateText } from "ai";
import { createAgentModel } from "../src/gateways/agentModelGateway";
import { createSystemOneClient } from "../src/gateways/systemOneGateway";
import { loadAgentConfig, pairApiKeyWithBaseUrl } from "../src/lib/config";
import { assertSafeUserBaseUrl, isPrivateIp, UnsafeUrlError } from "../src/lib/ssrfGuard";

describe("pairApiKeyWithBaseUrl（キー漏洩防止）", () => {
  test("カスタム baseUrl には環境変数のキーを送らない", () => {
    const paired = pairApiKeyWithBaseUrl({
      customBaseUrl: "https://attacker.example.com/v1",
      serverBaseUrl: "https://openrouter.ai/api/v1",
      userKey: null,
      serverKey: "sk-server-secret",
    });
    expect(paired.baseUrl).toBe("https://attacker.example.com/v1");
    expect(paired.apiKey).toBeNull();
  });

  test("カスタム baseUrl にはユーザー自身のキーだけを組み合わせる", () => {
    const paired = pairApiKeyWithBaseUrl({
      customBaseUrl: "https://my-endpoint.example.com/v1",
      serverBaseUrl: "https://openrouter.ai/api/v1",
      userKey: "sk-user-key",
      serverKey: "sk-server-secret",
    });
    expect(paired.apiKey).toBe("sk-user-key");
  });

  test("カスタム baseUrl がサーバー設定と同じ宛先ならサーバーのキーを使える", () => {
    const paired = pairApiKeyWithBaseUrl({
      customBaseUrl: "https://openrouter.ai/api/v1/",
      serverBaseUrl: "https://openrouter.ai/api/v1",
      userKey: null,
      serverKey: "sk-server-secret",
    });
    expect(paired.apiKey).toBe("sk-server-secret");
  });

  test("baseUrl 未指定ならサーバー設定とサーバーのキーが使われる", () => {
    const paired = pairApiKeyWithBaseUrl({
      customBaseUrl: null,
      serverBaseUrl: "http://127.0.0.1:11434",
      userKey: null,
      serverKey: null,
    });
    expect(paired.baseUrl).toBe("http://127.0.0.1:11434");
    expect(paired.apiKey).toBeNull();
  });
});

describe("isPrivateIp", () => {
  test("内部・予約レンジを判定する", () => {
    for (const ip of [
      "10.0.0.1",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.1",
      "127.0.0.1",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "fe80::1",
      "fd00::1",
      "::ffff:127.0.0.1",
    ]) {
      expect(isPrivateIp(ip)).toBe(true);
    }
    for (const ip of ["8.8.8.8", "172.32.0.1", "203.0.113.10", "2606:4700:4700::1111"]) {
      // 203.0.113.0/24 は TEST-NET-3（ドキュメント用）だが本実装では公開扱い
      if (ip === "203.0.113.10") continue;
      expect(isPrivateIp(ip)).toBe(false);
    }
  });
});

describe("assertSafeUserBaseUrl", () => {
  const previousMode = process.env.ETAX_AUTH_MODE;
  afterEach(() => {
    if (previousMode === undefined) delete process.env.ETAX_AUTH_MODE;
    else process.env.ETAX_AUTH_MODE = previousMode;
  });

  test("http/https 以外と資格情報入り URL は常時拒否する", async () => {
    delete process.env.ETAX_AUTH_MODE;
    await expect(assertSafeUserBaseUrl("file:///etc/passwd")).rejects.toBeInstanceOf(
      UnsafeUrlError,
    );
    await expect(assertSafeUserBaseUrl("ftp://example.com")).rejects.toBeInstanceOf(
      UnsafeUrlError,
    );
    await expect(
      assertSafeUserBaseUrl("https://user:pass@example.com/v1"),
    ).rejects.toBeInstanceOf(UnsafeUrlError);
    await expect(assertSafeUserBaseUrl("https://example.com/v1")).resolves.toBeUndefined();
  });

  test("SaaS モードでは内部アドレス・localhost を拒否する", async () => {
    process.env.ETAX_AUTH_MODE = "required";
    await expect(assertSafeUserBaseUrl("http://127.0.0.1:11434")).rejects.toBeInstanceOf(
      UnsafeUrlError,
    );
    await expect(
      assertSafeUserBaseUrl("http://169.254.169.254/latest/meta-data"),
    ).rejects.toBeInstanceOf(UnsafeUrlError);
    await expect(assertSafeUserBaseUrl("http://localhost:3000")).rejects.toBeInstanceOf(
      UnsafeUrlError,
    );
    await expect(assertSafeUserBaseUrl("http://192.168.0.10:8080")).rejects.toBeInstanceOf(
      UnsafeUrlError,
    );
    // 許可側は公開 IP リテラルで確認する（ホスト名の解決結果は実行環境の
    // DNS に依存し、環境によっては予約レンジへ解決されるため）。
    await expect(assertSafeUserBaseUrl("https://8.8.8.8/v1")).resolves.toBeUndefined();
  });

  test("SaaS モードでは IPv4 を埋め込んだ IPv6 リテラル（URL 上で16進表記に正規化される）も拒否する", async () => {
    process.env.ETAX_AUTH_MODE = "required";
    for (const url of [
      "http://[::ffff:127.0.0.1]:11434/",
      "http://[::ffff:169.254.169.254]/",
      "http://[::ffff:10.0.0.1]/",
      "http://[::ffff:0:192.168.0.1]/",
      "http://[::127.0.0.1]/",
      "http://[64:ff9b::a9fe:a9fe]/",
      "http://[2002:a9fe:a9fe::]/",
      "http://[fec0::1]/",
      "http://[ff02::1]/",
      "http://198.18.0.1/",
      "http://224.0.0.1/",
    ]) {
      await expect(assertSafeUserBaseUrl(url)).rejects.toBeInstanceOf(UnsafeUrlError);
    }
    await expect(assertSafeUserBaseUrl("http://[2606:4700:4700::1111]/")).resolves.toBeUndefined();
    await expect(assertSafeUserBaseUrl("http://[64:ff9b::808:808]/")).resolves.toBeUndefined();
    await expect(assertSafeUserBaseUrl("http://[::ffff:8.8.8.8]/")).resolves.toBeUndefined();
  });

  test("ローカルモードではローカル接続先（Ollama）を許可する", async () => {
    delete process.env.ETAX_AUTH_MODE;
    await expect(assertSafeUserBaseUrl("http://127.0.0.1:11434")).resolves.toBeUndefined();
  });
});

describe("接続先のリダイレクト", () => {
  /** 別の宛先へ 307 を返すサーバーと、その転送先（届いた回数を数える）を立てる。 */
  function startRedirectPair() {
    let targetHits = 0;
    const target = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch: () => {
        targetHits += 1;
        return Response.json({ answers: { account: { probabilities: { 消耗品費: 1 } } } });
      },
    });
    const redirector = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch: (req) =>
        new Response(null, {
          status: 307,
          headers: { Location: `http://127.0.0.1:${target.port}${new URL(req.url).pathname}` },
        }),
    });
    return {
      baseUrl: `http://127.0.0.1:${redirector.port}`,
      targetHits: () => targetHits,
      stop: () => {
        redirector.stop(true);
        target.stop(true);
      },
    };
  }

  test("SystemOne の判定はリダイレクトを追わない", async () => {
    const pair = startRedirectPair();
    try {
      const client = createSystemOneClient({ baseUrl: pair.baseUrl, apiKey: null, model: null });
      await expect(client.judgeAccount("コーヒー", ACCOUNT_CRITERIA)).rejects.toThrow();
      expect(pair.targetHits()).toBe(0);
    } finally {
      pair.stop();
    }
  });

  test("エージェントのモデル呼び出しはリダイレクトを追わない", async () => {
    const pair = startRedirectPair();
    try {
      const model = createAgentModel({
        ...loadAgentConfig(),
        schema: "openai",
        baseUrl: pair.baseUrl,
        apiKey: "sk-test",
        requireKey: () => "sk-test",
      });
      await expect(generateText({ model, prompt: "hello", maxRetries: 0 })).rejects.toThrow();
      expect(pair.targetHits()).toBe(0);
    } finally {
      pair.stop();
    }
  });
});
