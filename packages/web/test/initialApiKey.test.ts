/**
 * initialApiKey.test.ts — 初回 API キーのメモリ内受け渡しの検証。
 *
 * 担保すること:
 * - 預けたキーは本人の取り出しで一度だけ返る
 * - 別ユーザーの取り出しでは返らず、取り出しの試行で消える
 * - ブラウザの保存領域（localStorage / sessionStorage）には書かれない
 */
import { afterAll, describe, expect, test } from "bun:test";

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

const { stashInitialApiKey, takeInitialApiKey } = await import("../src/utils/initialApiKey");

describe("初回 API キーの受け渡し", () => {
  test("預けたキーは本人が一度だけ取り出せる", () => {
    stashInitialApiKey(3, "etax-key-3");
    expect(takeInitialApiKey(3)).toBe("etax-key-3");
    expect(takeInitialApiKey(3)).toBeNull();
  });

  test("別ユーザーは取り出せない", () => {
    stashInitialApiKey(3, "etax-key-3");
    expect(takeInitialApiKey(4)).toBeNull();
    expect(takeInitialApiKey(3)).toBeNull();
  });

  test("預けていない場合は null", () => {
    takeInitialApiKey(3);
    expect(takeInitialApiKey(3)).toBeNull();
  });

  test("保存領域には一切書かれない", () => {
    stashInitialApiKey(3, "etax-key-3");
    expect(local.length).toBe(0);
    expect(session.length).toBe(0);
    expect(takeInitialApiKey(3)).toBe("etax-key-3");
  });
});
