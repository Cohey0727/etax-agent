/**
 * xtxShohiKanni.test.ts — 簡易課税の消費税申告（計算＋XTX生成）の検証。
 *
 * 計算の期待値は国税庁の設例（付表4-3・5-3の手順）で手計算したもの。
 * 公式 XSD との整合は xtxXsd.test.ts（ETAX_XSD_DIR 設定時）で検証する。
 */
import { describe, expect, test } from "bun:test";
import {
  SimplifiedConsumptionInput,
  XtxTaxpayer,
  buildSimplifiedConsumptionXtx,
  computeSimplifiedConsumptionReturn,
} from "../src";

const sampleTaxpayer: XtxTaxpayer = {
  name: "テスト太郎",
  nameKana: "テストタロウ",
  zipCode: "7220062",
  address: "広島県尾道市向東町3567-1",
  addressLine2: "",
  birthDate: "1980-04-01",
  phone: "080-2500-7879",
  taxOfficeName: "尾道",
  taxOfficeCode: "08121",
  myNumber: "",
  userId: "1234567890123456",
  occupation: "システムエンジニア",
  shopName: "",
  jan1Address: "",
};

const emptyInput: SimplifiedConsumptionInput = {
  salesByCategory: {},
  nontaxableSales: 0,
  exemptSales: 0,
  returnsIncl10: 0,
  returnsIncl8: 0,
  badDebtRecoveryTax10: 0,
  badDebtRecoveryTax8: 0,
  badDebtTax10: 0,
  badDebtTax8: 0,
  interimNational: 0,
  interimLocal: 0,
};

describe("computeSimplifiedConsumptionReturn", () => {
  test("単一事業（第5種・サービス業）は専業者計算: 基礎税額 × 50%", () => {
    const r = computeSimplifiedConsumptionReturn({
      ...emptyInput,
      salesByCategory: { 5: { incl10: 11_000_000, incl8: 0 } },
    });
    expect(r.singleCategory).toBe(5);
    expect(r.salesExcl10).toBe(10_000_000);
    expect(r.taxBase).toBe(10_000_000);
    expect(r.outputTax).toBe(780_000);
    expect(r.basis10).toBe(780_000);
    expect(r.inputTax).toBe(390_000);
    expect(r.diffNational).toBe(390_000);
    expect(r.payableNational).toBe(390_000);
    // 譲渡割額 = 390,000 × 22/78 = 110,000
    expect(r.localTaxGross).toBe(110_000);
    expect(r.payableLocal).toBe(110_000);
    expect(r.totalPayable).toBe(500_000);
  });

  test("複数事業は原則計算: 区分別税額×みなし仕入率を基礎税額の比率で按分", () => {
    const r = computeSimplifiedConsumptionReturn({
      ...emptyInput,
      salesByCategory: {
        2: { incl10: 1_100_000, incl8: 0 },
        5: { incl10: 550_000, incl8: 0 },
      },
    });
    expect(r.singleCategory).toBeNull();
    // 区分別税額: 第2種 78,000 / 第5種 39,000、基礎税額 117,000
    // 原則按分前: 78,000×0.8 + 39,000×0.5 = 81,900、按分後も 81,900
    expect(r.principleRaw10).toBe(81_900);
    expect(r.inputTax).toBe(81_900);
    expect(r.diffNational).toBe(35_100);
    const cat2 = r.categories.find((c) => c.category === 2);
    const cat5 = r.categories.find((c) => c.category === 5);
    expect(cat2?.sharePercent).toBe(66.6);
    expect(cat5?.sharePercent).toBe(33.3);
  });

  test("軽減税率と返還等: 返還税額は基礎税額と小計の両方に効く", () => {
    const r = computeSimplifiedConsumptionReturn({
      ...emptyInput,
      salesByCategory: { 5: { incl10: 1_100_000, incl8: 1_080_000 } },
      returnsIncl8: 108_000,
    });
    // 8%分: 売上税額 62,400、返還税額 108,000×6.24/108 = 6,240
    expect(r.returnsTax8).toBe(6_240);
    expect(r.basis8).toBe(56_160);
    expect(r.inputTax8).toBe(28_080);
    expect(r.inputTax10).toBe(39_000);
    expect(r.creditSubtotal).toBe(73_320);
    expect(r.diffNational).toBe(67_000);
    expect(r.payableLocal).toBe(18_800);
    expect(r.totalPayable).toBe(85_800);
  });

  test("中間納付がある場合は納付税額から差し引く", () => {
    const r = computeSimplifiedConsumptionReturn({
      ...emptyInput,
      salesByCategory: { 5: { incl10: 11_000_000, incl8: 0 } },
      interimNational: 100_000,
      interimLocal: 28_200,
    });
    expect(r.payableNational).toBe(290_000);
    expect(r.payableLocal).toBe(81_800);
    expect(r.totalPayable).toBe(371_800);
  });

  test("75%特例1号: 1事業が75%以上なら、その事業の率を全体に適用する（消令57条3項1号）", () => {
    const r = computeSimplifiedConsumptionReturn({
      ...emptyInput,
      salesByCategory: {
        2: { incl10: 8_250_000, incl8: 0 },
        4: { incl10: 1_100_000, incl8: 0 },
      },
    });
    // 税抜売上: 第2種 7,500,000（88.2%）・第4種 1,000,000、基礎税額 663,000
    // 原則: 585,000×80% + 78,000×60% = 514,800
    expect(r.principleInputTax10).toBe(514_800);
    // 特例1号: 663,000 × 80% = 530,400（こちらが有利なので選択される）
    expect(r.appliedRule).toEqual({ kind: "special1", category: 2 });
    expect(r.inputTax).toBe(530_400);
    const special1 = r.specialOptions.find((o) => o.rule === "special1");
    expect(special1?.inputTax10).toBe(530_400);
  });

  test("75%特例2号: 2事業の合計が75%以上なら、残り全部に低い方の率を適用する（消令57条3項2号）", () => {
    const r = computeSimplifiedConsumptionReturn({
      ...emptyInput,
      salesByCategory: {
        1: { incl10: 5_500_000, incl8: 0 },
        3: { incl10: 3_300_000, incl8: 0 },
        5: { incl10: 1_100_000, incl8: 0 },
      },
    });
    // 税抜売上: 第1種 5,000,000・第3種 3,000,000・第5種 1,000,000（合計 9,000,000）
    // 単独75%以上の事業はない。第1種+第3種 = 88.9% で特例2号が使える
    // 原則: 390,000×90% + 234,000×70% + 78,000×50% = 553,800
    expect(r.principleInputTax10).toBe(553_800);
    // 特例2号: 390,000×90% + (702,000−390,000)×70% = 569,400
    // （ペア外の第5種にも70%が及ぶ）
    expect(r.appliedRule).toEqual({ kind: "special2", higher: 1, lower: 3 });
    expect(r.inputTax).toBe(569_400);
  });

  test("75%特例が使えても原則が有利なら原則を選ぶ", () => {
    const r = computeSimplifiedConsumptionReturn({
      ...emptyInput,
      salesByCategory: {
        6: { incl10: 8_360_000, incl8: 0 },
        1: { incl10: 1_320_000, incl8: 0 },
        5: { incl10: 1_320_000, incl8: 0 },
      },
    });
    // 税抜売上: 第6種 7,600,000（76%）・第1種 1,200,000・第5種 1,200,000
    // 特例1号（第6種40%を全体に）: 780,000×40% = 312,000
    // 特例2号（第1種+第6種）: 93,600×90% + 残り×40% = 358,800
    // 原則: 592,800×40% + 93,600×90% + 93,600×50% = 368,160 が最大
    expect(r.specialOptions.length).toBeGreaterThan(0);
    expect(r.appliedRule).toEqual({ kind: "principle" });
    expect(r.inputTax).toBe(368_160);
  });
});

describe("buildSimplifiedConsumptionXtx", () => {
  function buildSingle() {
    const input: SimplifiedConsumptionInput = {
      ...emptyInput,
      salesByCategory: { 5: { incl10: 11_000_000, incl8: 0 } },
    };
    return buildSimplifiedConsumptionXtx({
      taxpayer: sampleTaxpayer,
      periodFrom: "2027-01-01",
      periodTo: "2027-12-31",
      submissionDate: "2028-02-15",
      filingKind: 1,
      basePeriodSales: 12_378_000,
      input,
      result: computeSimplifiedConsumptionReturn(input),
      originalNational: null,
      originalLocal: null,
    });
  }

  test("手続・様式の組（RSH0030 + SHA020 9.0 + SHB047/SHB067 1.0）", () => {
    const xtx = buildSingle();
    expect(xtx).toContain('<RSH0030 VR="26.0.0"');
    expect(xtx).toContain("<procedure_CD>RSH0030</procedure_CD>");
    expect(xtx).toContain('<SHA020 VR="9.0"');
    expect(xtx).toContain('<SHB047 VR="1.0"');
    expect(xtx).toContain('<SHB067 VR="1.0"');
    expect(xtx).toContain("<rdf:li>SHA020</rdf:li>");
    expect(xtx).toContain("<rdf:li>SHB047</rdf:li>");
    expect(xtx).toContain("<rdf:li>SHB067</rdf:li>");
  });

  test("申告書・付表に主要金額が転記される", () => {
    const xtx = buildSingle();
    expect(xtx).toContain("<ABI00010>10000000</ABI00010>"); // 課税標準額
    expect(xtx).toContain("<ABI00020>780000</ABI00020>"); // 消費税額
    expect(xtx).toContain("<ABI00050>390000</ABI00050>"); // 控除対象仕入税額
    expect(xtx).toContain("<ABI00120>390000</ABI00120>"); // 納付税額
    expect(xtx).toContain("<ABI00180>12378000</ABI00180>"); // 基準期間の課税売上高（円）
    expect(xtx).toContain("<DUB00030>10000000</DUB00030>"); // 付表4-3 課税標準額
    expect(xtx).toContain("<DUF00040>390000</DUF00040>"); // 付表4-3 控除対象仕入税額
    // 専業者欄: 第5種 = 区分5（50%）
    expect(xtx).toContain("<DVC00010><kubun_CD>5</kubun_CD></DVC00010>");
    expect(xtx).toContain("<DVC00040>390000</DVC00040>");
    expect(xtx).toContain("<DVE00750>390000</DVE00750>"); // 選択した控除対象仕入税額
    // 参考事項: 第5種の課税売上高 10,000（千円）・割合 100.0
    expect(xtx).toContain("<ABL00160>10000</ABL00160>");
    expect(xtx).toContain("<ABL00170>100.0</ABL00170>");
  });

  test("複数事業では明細（DVD）と原則計算（DVE）が出て専業者欄は出ない", () => {
    const input: SimplifiedConsumptionInput = {
      ...emptyInput,
      salesByCategory: {
        2: { incl10: 1_100_000, incl8: 0 },
        5: { incl10: 550_000, incl8: 0 },
      },
    };
    const xtx = buildSimplifiedConsumptionXtx({
      taxpayer: sampleTaxpayer,
      periodFrom: "2027-01-01",
      periodTo: "2027-12-31",
      submissionDate: "2028-02-15",
      filingKind: 1,
      basePeriodSales: 0,
      input,
      result: computeSimplifiedConsumptionReturn(input),
      originalNational: null,
      originalLocal: null,
    });
    expect(xtx).not.toContain("DVC00000");
    expect(xtx).toContain("<DVD00160>1000000</DVD00160>"); // 第2種 税抜売上
    expect(xtx).toContain("<DVD00170>66.6</DVD00170>");
    expect(xtx).toContain("<DVE00040>81900</DVE00040>"); // 原則計算の金額（この設例では按分前と同額）
    expect(xtx).toContain("<DVE00750>81900</DVE00750>");
  });

  test("75%特例1号が選ばれると、申告書の特例フラグと付表5-3の特例欄が出る", () => {
    const input: SimplifiedConsumptionInput = {
      ...emptyInput,
      salesByCategory: {
        2: { incl10: 8_250_000, incl8: 0 },
        4: { incl10: 1_100_000, incl8: 0 },
      },
    };
    const xtx = buildSimplifiedConsumptionXtx({
      taxpayer: sampleTaxpayer,
      periodFrom: "2027-01-01",
      periodTo: "2027-12-31",
      submissionDate: "2028-02-15",
      filingKind: 1,
      basePeriodSales: 0,
      input,
      result: computeSimplifiedConsumptionReturn(input),
      originalNational: null,
      originalLocal: null,
    });
    // 申告書の参考事項: 特例計算適用（令57条3項）= 有
    expect(xtx).toContain("<ABL00210><kubun_CD>1</kubun_CD></ABL00210>");
    // 付表5-3: 原則計算イ 514,800 / 特例（イ）第2種 530,400 / 選択ハ 530,400
    expect(xtx).toContain("<DVE00040>514800</DVE00040>");
    expect(xtx).toContain("<DVE00070><kubun_CD>2</kubun_CD></DVE00070>");
    expect(xtx).toContain("<DVE00100>530400</DVE00100>");
    expect(xtx).toContain("<DVE00750>530400</DVE00750>");
    expect(xtx).toContain("<ABI00050>530400</ABI00050>"); // 申告書の控除対象仕入税額
  });

  test("75%特例2号が選ばれると、付表5-3にペアの特例欄が出る", () => {
    const input: SimplifiedConsumptionInput = {
      ...emptyInput,
      salesByCategory: {
        1: { incl10: 5_500_000, incl8: 0 },
        3: { incl10: 3_300_000, incl8: 0 },
        5: { incl10: 1_100_000, incl8: 0 },
      },
    };
    const xtx = buildSimplifiedConsumptionXtx({
      taxpayer: sampleTaxpayer,
      periodFrom: "2027-01-01",
      periodTo: "2027-12-31",
      submissionDate: "2028-02-15",
      filingKind: 1,
      basePeriodSales: 0,
      input,
      result: computeSimplifiedConsumptionReturn(input),
      originalNational: null,
      originalLocal: null,
    });
    expect(xtx).toContain("<ABL00210><kubun_CD>1</kubun_CD></ABL00210>");
    // 第1種+第3種のペアは DVE00160 グループ（7.8%分 DVE00180・合計 DVE00190）
    expect(xtx).toContain("<DVE00180>569400</DVE00180>");
    expect(xtx).toContain("<DVE00190>569400</DVE00190>");
    expect(xtx).toContain("<DVE00750>569400</DVE00750>");
  });

  test("修正申告では既確定税額との差額欄が出る", () => {
    const input: SimplifiedConsumptionInput = {
      ...emptyInput,
      salesByCategory: { 5: { incl10: 11_000_000, incl8: 0 } },
    };
    const xtx = buildSimplifiedConsumptionXtx({
      taxpayer: sampleTaxpayer,
      periodFrom: "2027-01-01",
      periodTo: "2027-12-31",
      submissionDate: "2028-05-15",
      filingKind: 3,
      basePeriodSales: 12_378_000,
      input,
      result: computeSimplifiedConsumptionReturn(input),
      originalNational: 300_000,
      originalLocal: 84_600,
    });
    expect(xtx).toContain("<ABI00150>300000</ABI00150>");
    expect(xtx).toContain("<ABI00160>90000</ABI00160>"); // 390,000 - 300,000
    expect(xtx).toContain("<ABJ00110>84600</ABJ00110>");
    expect(xtx).toContain("<ABJ00130>115400</ABJ00130>"); // 90,000 + 25,400
  });

  test("この課税期間の課税売上高（ABI00170）には免税売上を含める", () => {
    const input: SimplifiedConsumptionInput = {
      ...emptyInput,
      salesByCategory: { 5: { incl10: 11_000_000, incl8: 0 } },
      exemptSales: 1_000_000,
    };
    const xtx = buildSimplifiedConsumptionXtx({
      taxpayer: sampleTaxpayer,
      periodFrom: "2027-01-01",
      periodTo: "2027-12-31",
      submissionDate: "2028-02-15",
      filingKind: 1,
      basePeriodSales: 0,
      input,
      result: computeSimplifiedConsumptionReturn(input),
      originalNational: null,
      originalLocal: null,
    });
    expect(xtx).toContain("<ABI00170>11000000</ABI00170>"); // 10,000,000 + 1,000,000
  });

  test("修正前・修正後とも還付なら、差引納付税額は還付の減少額になる", () => {
    const input: SimplifiedConsumptionInput = {
      ...emptyInput,
      salesByCategory: { 5: { incl10: 1_100_000, incl8: 0 } },
      badDebtTax10: 200_000,
    };
    const result = computeSimplifiedConsumptionReturn(input);
    expect(result.refundNational).toBe(161_000);
    expect(result.refundLocal).toBe(45_410);
    const xtx = buildSimplifiedConsumptionXtx({
      taxpayer: sampleTaxpayer,
      periodFrom: "2027-01-01",
      periodTo: "2027-12-31",
      submissionDate: "2028-05-15",
      filingKind: 3,
      basePeriodSales: 0,
      input,
      result,
      originalNational: -200_000,
      originalLocal: -56_410,
    });
    expect(xtx).toContain("<ABI00160>39000</ABI00160>"); // −161,000 − (−200,000)
    expect(xtx).toContain("<ABJ00120>11000</ABJ00120>"); // −45,410 − (−56,410)
    expect(xtx).toContain("<ABJ00130>50000</ABJ00130>");
  });
});
