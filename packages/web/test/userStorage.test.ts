/**
 * userStorage.test.ts — 端末内の一時保存のユーザー分離と APIキーの
 * セッション保存の検証。
 *
 * 担保すること:
 * - 会話などの一時状態はメモリ内にだけ持ち、ユーザーIDで分離される
 * - ログアウト時はそのユーザーの分だけ消える
 * - APIキーは localStorage に書かれず sessionStorage にだけ入る
 */
import { beforeEach, describe, expect, test } from "bun:test";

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

const local = new MemoryStorage();
const session = new MemoryStorage();
(globalThis as Record<string, unknown>).localStorage = local;
(globalThis as Record<string, unknown>).sessionStorage = session;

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

  test("一時状態は localStorage に一切書かれない", () => {
    setStorageUserId(3);
    saveCurrentMessages([{ role: ChatRole.User, content: "Aの会話" } as never]);
    saveAgentConnection({ baseUrl: "https://a.example", model: "model-a", apiKey: "sk-a" });
    expect(local.length).toBe(0);
  });
});

describe("APIキーの保存先", () => {
  test("キーは sessionStorage にだけ入り、baseUrl と model はメモリ内に保持される", () => {
    saveAgentConnection({ baseUrl: "http://localhost:11434", model: "m1", apiKey: "sk-secret" });
    expect(local.length).toBe(0);
    expect(session.getItem("etax-agent-connection-key")).toBe("sk-secret");
    expect(loadAgentConnection()).toEqual({
      baseUrl: "http://localhost:11434",
      model: "m1",
      apiKey: "sk-secret",
    });
    clearStoredAgentApiKey();
    expect(loadAgentConnection().apiKey).toBe("");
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
