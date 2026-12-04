/**
 * receiptOcrCandidates.test.ts — OCR テキストからの候補抽出（決定的処理）の検証。
 *
 * 軽量 OCR が返しうるテキスト（文字間の空白混入、カンマとドットの
 * 混同を含む）から、日付・合計金額・支払先・摘要の候補が取れること、
 * 読めない項目は null や空文字になることを担保する。
 */
import { describe, expect, test } from "bun:test";
import { receiptCandidatesFromText } from "../src/services/receipts/receiptOcrCandidates";

describe("receiptCandidatesFromText", () => {
  test("通常のレシートから候補を抽出する", () => {
    const text = [
      "テスト商店",
      "2026年12月1日",
      "文房具 1,200円",
      "書籍 2,280円",
      "合計 3,480円",
      "ありがとうございました",
    ].join("\n");
    const result = receiptCandidatesFromText(text);
    expect(result.date).toBe("2026-12-01");
    expect(result.amount).toBe(3480);
    expect(result.payee).toBe("テスト商店");
    expect(result.description).toContain("文房具");
    expect(result.description).toContain("書籍");
  });

  test("文字間に空白が混入した OCR テキストでも抽出できる", () => {
    const text = "テ ス ト 商 店\n2026 年 12 月 1 日\n合 計 3,480 円";
    const result = receiptCandidatesFromText(text);
    expect(result.date).toBe("2026-12-01");
    expect(result.amount).toBe(3480);
    expect(result.payee).toBe("テスト商店");
  });

  test("桁区切りがドットで読まれた金額も解釈する", () => {
    const result = receiptCandidatesFromText("商店\n合計 12.300円");
    expect(result.amount).toBe(12300);
  });

  test("合計行が無ければ最大の金額を候補にする", () => {
    const result = receiptCandidatesFromText("商店\nりんご 300円\nみかん 500円");
    expect(result.amount).toBe(500);
  });

  test("スラッシュ形式の日付と2桁年を解釈する", () => {
    expect(receiptCandidatesFromText("商店\n2026/3/5\n合計 100円").date).toBe("2026-03-05");
    expect(receiptCandidatesFromText("商店\n26/3/5\n合計 100円").date).toBe("2026-03-05");
  });

  test("実在しない日付は候補にしない", () => {
    expect(receiptCandidatesFromText("商店\n2026年13月40日\n合計 100円").date).toBeNull();
  });

  test("日付・金額が無いテキストでは null と空文字になる", () => {
    const result = receiptCandidatesFromText("ただのメモ\n何も読み取れない");
    expect(result.date).toBeNull();
    expect(result.amount).toBeNull();
    expect(result.description).toBe("");
  });

  test("空テキストでは全て空になる", () => {
    const result = receiptCandidatesFromText("");
    expect(result).toEqual({ date: null, amount: null, payee: "", description: "" });
  });

  test("¥ / ￥ 表記の金額と、消費税合計より総合計・電話番号より4桁年日付を優先して抽出する", () => {
    const text = [
      "カフェテスト",
      "TEL 03-12-10",
      "2026-04-15",
      "コーヒー ¥600",
      "サンドイッチ ￥500",
      "消費税合計 100円",
      "合計 ¥1,100",
    ].join("\n");
    const result = receiptCandidatesFromText(text);
    expect(result.date).toBe("2026-04-15");
    expect(result.amount).toBe(1100);
  });

  test("日付と時刻が連結した表記（空白除去後）でも日付を抽出する", () => {
    expect(receiptCandidatesFromText("商店\n2026/11/28 08:15\n合計 100円").date).toBe("2026-11-28");
    expect(receiptCandidatesFromText("商店\n2026-12-02 17:40\n合計 100円").date).toBe("2026-12-02");
  });

  test("¥ が \\ と読まれた金額も解釈する", () => {
    const result = receiptCandidatesFromText("商店\n合計 \\1,683");
    expect(result.amount).toBe(1683);
  });

  test("領収書では宛名・但し書き・定型文を支払先にせず発行者を選ぶ", () => {
    const text = [
      "領収書",
      "2026年12月1日",
      "山田花子 様",
      "領収金額 ¥55,000-",
      "但し 木工品代として",
      "上記正に領収いたしました",
      "合同会社やまびこ工房",
      "広島県尾道市向東町100番地2",
    ].join("\n");
    const result = receiptCandidatesFromText(text);
    expect(result.date).toBe("2026-12-01");
    expect(result.amount).toBe(55000);
    expect(result.payee).toBe("合同会社やまびこ工房");
  });
});
