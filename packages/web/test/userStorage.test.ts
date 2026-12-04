/**
 * userStorage.test.ts — 端末内の一時保存のユーザー分離と APIキーの
 * 保持先の検証。
 *
 * 担保すること:
 * - 会話などの一時状態はメモリ内にだけ持ち、ユーザーIDで分離される
 * - ログアウト時はそのユーザーの分だけ消える
 * - APIキーを含む一時状態は localStorage / sessionStorage に一切書かれない
 */
import { afterAll, beforeEach, describe, expect, test } from "bun:test";

class MemoryStorage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  clear(): void {
    this.map.clear();
  }
}

const globals = globalThis as Record<string, unknown>;
const hadLocalStorage = "localStorage" in globals;
const hadSessionStorage = "sessionStorage" in globals;
const previousLocalStorage = globals.localStorage;
const previousSessionStorage = globals.sessionStorage;

const local = new MemoryStorage();
const session = new MemoryStorage();
globals.localStorage = local;
globals.sessionStorage = session;

afterAll(() => {
  if (hadLocalStorage) globals.localStorage = previousLocalStorage;
  else delete globals.localStorage;
  if (hadSessionStorage) globals.sessionStorage = previousSessionStorage;
  else delete globals.sessionStorage;
});

const { setStorageUserId, userScopedKey, clearCurrentUserStorage } = await import(
  "../src/utils/userStorage"
);
const { loadAgentConnection, saveAgentConnection, clearStoredAgentApiKey } = await import(
  "../src/utils/agentConnection"
);
const { loadCurrentMessages, saveCurrentMessages } = await import("../src/utils/chatStorage");
const { ChatRole } = await import("../src/types");

beforeEach(() => {
  local.clear();
  session.clear();
  setStorageUserId(3);
  clearCurrentUserStorage();
  setStorageUserId(4);
  clearCurrentUserStorage();
  setStorageUserId(null);
});

describe("userScopedKey とログアウト時のクリア", () => {
  test("ユーザーIDで名前空間化され、別ユーザーの値と混ざらない", () => {
    setStorageUserId(3);
    expect(userScopedKey("etax-agent-chat-current")).toBe("etax-agent-chat-current:u3");
    saveCurrentMessages([{ role: ChatRole.User, content: "Aの会話" } as never]);
    setStorageUserId(4);
    expect(loadCurrentMessages()).toEqual([]);
    saveCurrentMessages([{ role: ChatRole.User, content: "Bの会話" } as never]);
    setStorageUserId(3);
    expect(loadCurrentMessages()[0]?.content).toBe("Aの会話");
  });

  test("ログアウト時はそのユーザーの分だけ消える", () => {
    setStorageUserId(3);
    saveCurrentMessages([{ role: ChatRole.User, content: "Aの会話" } as never]);
    setStorageUserId(4);
    saveCurrentMessages([{ role: ChatRole.User, content: "Bの会話" } as never]);
    setStorageUserId(3);
    clearCurrentUserStorage();
    expect(loadCurrentMessages()).toEqual([]);
    setStorageUserId(4);
    expect(loadCurrentMessages()[0]?.content).toBe("Bの会話");
  });

  test("ユーザー未確定（ローカル運用）では名前空間を付けないキーを使う", () => {
    expect(userScopedKey("etax-agent-chat-current")).toBe("etax-agent-chat-current");
  });

  test("一時状態は localStorage / sessionStorage に一切書かれない", () => {
    setStorageUserId(3);
    saveCurrentMessages([{ role: ChatRole.User, content: "Aの会話" } as never]);
    saveAgentConnection({ baseUrl: "https://a.example", model: "model-a", apiKey: "sk-a" });
    expect(local.length).toBe(0);
    expect(session.length).toBe(0);
  });
});

describe("APIキーの保持先", () => {
  test("接続設定はメモリ内にだけ保持され、保存領域には書かれない", () => {
    saveAgentConnection({ baseUrl: "http://localhost:11434", model: "m1", apiKey: "sk-secret" });
    expect(local.length).toBe(0);
    expect(session.length).toBe(0);
    expect(loadAgentConnection()).toEqual({
      baseUrl: "http://localhost:11434",
      model: "m1",
      apiKey: "sk-secret",
    });
    clearStoredAgentApiKey();
    expect(loadAgentConnection()).toEqual({
      baseUrl: "http://localhost:11434",
      model: "m1",
      apiKey: "",
    });
  });

  test("接続設定は別のアカウントへ引き継がない", () => {
    setStorageUserId(3);
    saveAgentConnection({ baseUrl: "https://a.example", model: "model-a", apiKey: "sk-a" });

    setStorageUserId(4);
    expect(loadAgentConnection()).toEqual({ baseUrl: "", model: "", apiKey: "" });

    setStorageUserId(3);
    expect(loadAgentConnection()).toEqual({
      baseUrl: "https://a.example",
      model: "model-a",
      apiKey: "sk-a",
    });
    clearCurrentUserStorage();
    clearStoredAgentApiKey();
    expect(loadAgentConnection()).toEqual({ baseUrl: "", model: "", apiKey: "" });
  });
});
