import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { formatDate, formatDateTime } from "../src/utils/format";

const previousTz = process.env.TZ;

beforeAll(() => {
  process.env.TZ = "Asia/Tokyo";
});

afterAll(() => {
  if (previousTz === undefined) delete process.env.TZ;
  else process.env.TZ = previousTz;
});

describe("formatDate", () => {
  test("UTC の日時を現地（日本時間）の日付にする", () => {
    expect(formatDate("2026-03-14T22:30:00.000Z")).toBe("2026/03/15");
  });

  test("日付だけの文字列はその日付のまま", () => {
    expect(formatDate("2026-03-15")).toBe("2026/03/15");
  });

  test("空・解釈できない値", () => {
    expect(formatDate(null)).toBe("");
    expect(formatDate("")).toBe("");
    expect(formatDate("不明な日付")).toBe("不明な日付");
  });
});

describe("formatDateTime", () => {
  test("UTC の日時を現地（日本時間）の日時にする（会話履歴の保存日時など）", () => {
    expect(formatDateTime("2026-11-28T00:30:00.000Z")).toBe("2026/11/28 9:30:00");
  });
});
