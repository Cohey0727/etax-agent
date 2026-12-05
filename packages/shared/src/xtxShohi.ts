/**
 * xtxShohi.ts — 消費税申告書（一般用・本則）の e-Tax 申告等データ（XTX）生成。
 *
 * 手続 RSH0010（消費税及び地方消費税申告（一般・個人）、VR 26.0.0）に
 * SHA010（申告書（一般用）VR 10.0）+ SHB017（付表1-3 VR 2.0）+
 * SHB033（付表2-3 VR 2.0）を組み込む。手続バージョンは仕様書の
 * 3桁表記（XX.X.X）で書く。仕様根拠は e-Tax 仕様書
 * 項番11（XML構造設計書及び帳票フィールド仕様書）と
 * 項番19（XMLスキーマ shohi）の XSD。名前空間・IT部の並び順・
 * 必須要素（NOZEISHA_ID・TETSUZUKI）は所得税側（xtx.ts）と共通の
 * 規則に従い、生成物は公式 XSD で検証済み。
 *
 * 対象は税率10%・8%（軽減）の本則課税のみ。経過措置対象課税資産の
 * 譲渡等を含む期間（付表1-1/1-2・2-1/2-2）には対応しない。
 * 簡易課税（SHA020）は xtxShohiKanni.ts、2割特例は本モジュールの
 * buildSpecial20ConsumptionXtx が担う。生成物は署名なしの組み込み用
 * データで、送信（マイナンバーカード署名）は e-Tax 側で本人が行う。
 */
import {
  SHOHI_NS,
  XtxTaxpayer,
  amount,
  amountAlways,
  buildItXml,
  formRootXml,
  kubun,
  ref,
  xtxDocumentXml,
  yymmddXml,
} from "./xtx";
import { normalizeXtxTaxpayer } from "./taxpayerNormalize";
import { assertFiniteAmount, transactionBusinessAmount } from "./taxcalc";
import { Transaction } from "./types";

/** 手続 RSH0010（消費税及び地方消費税申告（一般・個人））。本則と2割特例で使う。 */
const rsh0010 = { cd: "RSH0010", vr: "26.0.0" };

/** 消費税申告（本則）の入力数値。金額はすべて円単位の実額。 */
export interface ConsumptionReturnInput {
  /** 課税売上（税込）・税率10%適用分 */
  salesIncl10: number;
  /** 課税売上（税込）・軽減税率8%適用分 */
  salesIncl8: number;
  /** 非課税売上（対価の額、そのまま） */
  nontaxableSales: number;
  /** 免税売上（対価の額、そのまま） */
  exemptSales: number;
  /** 課税仕入に係る支払対価の額（税込）・税率10%適用分 */
  purchasesIncl10: number;
  /** 課税仕入に係る支払対価の額（税込）・軽減税率8%適用分 */
  purchasesIncl8: number;
  /** 中間納付税額（国税）。なければ 0 */
  interimNational: number;
  /** 中間納付譲渡割額（地方）。なければ 0 */
  interimLocal: number;
}

/** 消費税申告の計算結果（申告書・付表への転記値）。 */
export interface ConsumptionReturn {
  /** 課税売上額（税抜）・10%分 */
  salesExcl10: number;
  /** 課税売上額（税抜）・8%分 */
  salesExcl8: number;
  /** 課税売上額（税抜）合計 */
  salesExcl: number;
  /** 資産の譲渡等の対価の額（税抜・非課税/免税込み） */
  totalSalesExcl: number;
  /** 課税売上割合（%、小数第2位まで・未満切捨て） */
  ratio: number;
  /** 全額控除の要件（課税売上5億円以下 かつ 割合95%以上）を満たすか */
  fullDeduction: boolean;
  /** 課税標準額・10%分（千円未満切捨て） */
  base10: number;
  /** 課税標準額・8%分（千円未満切捨て） */
  base8: number;
  /** 課税標準額の合計 */
  taxBase: number;
  /** 消費税額・10%分 */
  outputTax10: number;
  /** 消費税額・8%分 */
  outputTax8: number;
  /** 消費税額の合計 */
  outputTax: number;
  /** 課税仕入に係る消費税額・10%分（割合適用前） */
  inputTaxRaw10: number;
  /** 課税仕入に係る消費税額・8%分（割合適用前） */
  inputTaxRaw8: number;
  /** 控除対象仕入税額・10%分（割合適用後） */
  inputTax10: number;
  /** 控除対象仕入税額・8%分（割合適用後） */
  inputTax8: number;
  /** 控除対象仕入税額の合計 */
  inputTax: number;
  /** 差引税額（100円未満切捨て前。マイナスは還付側） */
  diffRaw: number;
  /** 控除不足還付税額（国税。納付の場合は 0） */
  refundNational: number;
  /** 差引税額（国税・100円未満切捨て。納付の場合） */
  diffNational: number;
  /** 納付税額（国税） */
  payableNational: number;
  /** 中間納付還付税額（国税） */
  interimRefundNational: number;
  /** 譲渡割額の還付額（地方。納付の場合は 0） */
  refundLocal: number;
  /** 譲渡割額（地方・中間納付控除前、100円未満切捨て） */
  localTaxGross: number;
  /** 納付譲渡割額（地方・100円未満切捨て） */
  payableLocal: number;
  /** 中間納付還付譲渡割額（地方） */
  interimRefundLocal: number;
  /** 消費税及び地方消費税の合計（納付は正、還付は負） */
  totalPayable: number;
}

/** 帳簿の税区分集計（消費税申告の入力金額）。金額はいずれも税込。 */
export interface ConsumptionTaxSummary {
  salesIncl10: number;
  salesIncl8: number;
  nontaxableSales: number;
  exemptSales: number;
  purchasesIncl10: number;
  purchasesIncl8: number;
  /** 税区分が未設定（"" または未知の値）の取引件数。集計に含まれない。 */
  unsetCount: number;
  /** 税区分が未設定の取引の金額合計（符号つき）。 */
  unsetAmount: number;
}

type ConsumptionBucket =
  | "salesIncl10"
  | "salesIncl8"
  | "nontaxableSales"
  | "exemptSales"
  | "purchasesIncl10"
  | "purchasesIncl8";

/** 税区分 → 集計バケツ。対象外は申告金額に含めないのでバケツ無し（null）。 */
const taxCategoryBuckets: Record<string, ConsumptionBucket | null> = {
  "課税売上10%": "salesIncl10",
  "課税売上8%": "salesIncl8",
  非課売上: "nontaxableSales",
  免税売上: "exemptSales",
  "課対仕入10%": "purchasesIncl10",
  "課対仕入8%": "purchasesIncl8",
  対象外: null,
};

/**
 * 税区分と金額の符号が逆の取引か（例: 支出なのに課税売上の区分）。
 * 返品・返金として同じ区分の中で差し引かれる取引で、帳簿の絞り込みで
 * 付け間違いがないかを確かめるのに使う。税区分が未設定・対象外の取引は該当しない。
 */
export function taxCategorySignMismatch(t: Pick<Transaction, "tax_category" | "amount">): boolean {
  const bucket = taxCategoryBuckets[t.tax_category];
  if (bucket === undefined || bucket === null) return false;
  const amount = Math.trunc(t.amount || 0);
  if (bucket === "purchasesIncl10" || bucket === "purchasesIncl8") return amount >= 0;
  return amount <= 0;
}

/**
 * 帳簿（取引の税区分）から消費税申告の入力金額を集計する。
 * 消費税の金額は自由入力ではなく、この集計で決めるのが原則。
 * 各区分は符号付きの純額で合計する。売上は収入を正、仕入は支出を正の
 * 税込額として数え、符号が逆の取引（売上の返品・仕入の返金）は同じ区分の
 * 中で差し引く（仕入の返還は控除できる仕入税額を減らす。消費税法32条）。
 */
export function summarizeConsumptionTax(
  transactions: Transaction[],
  year: number,
): ConsumptionTaxSummary {
  const summary: ConsumptionTaxSummary = {
    salesIncl10: 0,
    salesIncl8: 0,
    nontaxableSales: 0,
    exemptSales: 0,
    purchasesIncl10: 0,
    purchasesIncl8: 0,
    unsetCount: 0,
    unsetAmount: 0,
  };
  for (const t of transactions) {
    if (t.year !== year) continue;
    const amount = Math.trunc(t.amount || 0);
    const bucket = taxCategoryBuckets[t.tax_category];
    if (bucket === undefined) {
      summary.unsetCount += 1;
      summary.unsetAmount += amount;
      continue;
    }
    if (bucket === null) continue;
    // 申告金額に算入するのは事業分のみ（家事按分後。課税仕入れは
    // 事業供用部分に限られるため。消基通11-1-5）。未設定の診断金額は
    // 取引そのものの金額（総額）のまま返す。
    const businessAmount = transactionBusinessAmount(t);
    if (bucket === "purchasesIncl10" || bucket === "purchasesIncl8") {
      summary[bucket] += -businessAmount;
    } else {
      summary[bucket] += businessAmount;
    }
  }
  return summary;
}

export function floor100(x: number): number {
  return Math.floor(x / 100) * 100;
}

export function floor1000(x: number): number {
  return Math.floor(x / 1000) * 1000;
}

/** 申告書の納付・還付の欄に転記する精算結果（本則・簡易課税・2割特例で共通）。 */
export interface ConsumptionSettlement {
  payableNational: number;
  refundNational: number;
  interimRefundNational: number;
  payableLocal: number;
  refundLocal: number;
  interimRefundLocal: number;
}

/** 今回の消費税額（国税）。納付は正、控除不足還付・中間納付還付は負。 */
export function signedNationalTax(r: ConsumptionSettlement): number {
  return r.payableNational - r.refundNational - r.interimRefundNational;
}

/** 今回の譲渡割額（地方）。納付は正、還付は負。 */
export function signedLocalTax(r: ConsumptionSettlement): number {
  return r.payableLocal - r.refundLocal - r.interimRefundLocal;
}

/**
 * 修正申告の差引納付税額（この申告により増加する税額）。今回の税額と
 * 既確定税額はどちらも納付を正・還付を負で比べ、100円未満を切り捨てる。
 */
export function amendmentIncrease(current: number, original: number): number {
  return floor100(Math.max(current - original, 0));
}

/** 課税標準額（千円未満切捨て）と、それに対する消費税額（国税分）。 */
export interface OutputTaxes {
  base10: number;
  base8: number;
  taxBase: number;
  outputTax10: number;
  outputTax8: number;
  outputTax: number;
}

/** 課税売上（税抜）から課税標準額と消費税額を求める（10%: 7.8%、8%: 6.24%）。 */
export function outputTaxesFromExcl(salesExcl10: number, salesExcl8: number): OutputTaxes {
  const base10 = floor1000(salesExcl10);
  const base8 = floor1000(salesExcl8);
  const outputTax10 = Math.floor((base10 * 78) / 1000);
  const outputTax8 = Math.floor((base8 * 624) / 10000);
  return {
    base10,
    base8,
    taxBase: base10 + base8,
    outputTax10,
    outputTax8,
    outputTax: outputTax10 + outputTax8,
  };
}

/** 申告書の差引税額・譲渡割額と、納付・還付の各欄（3方式で共通）。 */
export interface ConsumptionSettlementDetail extends ConsumptionSettlement {
  /** 差引税額（国税・100円未満切捨て。納付の場合） */
  diffNational: number;
  /** 譲渡割額（地方・中間納付控除前、100円未満切捨て） */
  localTaxGross: number;
  /** 消費税及び地方消費税の合計（納付は正、還付は負） */
  totalPayable: number;
}

/**
 * 差引税額（100円未満切捨て前。マイナスは還付側）と中間納付額から、
 * 申告書の納付・還付と地方消費税（国税 × 22/78）を決める。
 */
export function settleConsumptionTax(
  diffRaw: number,
  interimNationalInput: number,
  interimLocalInput: number,
): ConsumptionSettlementDetail {
  const interimNational = Math.max(Math.trunc(interimNationalInput || 0), 0);
  const interimLocal = Math.max(Math.trunc(interimLocalInput || 0), 0);
  let refundNational = 0;
  let diffNational = 0;
  let payableNational = 0;
  let interimRefundNational = 0;
  let refundLocal = 0;
  let localTaxGross = 0;
  let payableLocal = 0;
  let interimRefundLocal = 0;
  if (diffRaw >= 0) {
    diffNational = floor100(diffRaw);
    if (diffNational >= interimNational) {
      payableNational = floor100(diffNational - interimNational);
    } else {
      interimRefundNational = interimNational - diffNational;
    }
    // 地方消費税: 譲渡割額は差引税額（国税）× 22/78。中間納付の差引は
    // 100円未満切捨て後の譲渡割額（localTaxGross）を基準にする
    localTaxGross = floor100(Math.floor((diffNational * 22) / 78));
    if (localTaxGross >= interimLocal) {
      payableLocal = floor100(localTaxGross - interimLocal);
    } else {
      interimRefundLocal = interimLocal - localTaxGross;
    }
  } else {
    refundNational = -diffRaw;
    refundLocal = Math.floor((refundNational * 22) / 78);
    // 還付側の中間納付還付額は差額そのもの（100円未満切捨てはしない）
    if (interimNational > 0) interimRefundNational = interimNational;
    if (interimLocal > 0) interimRefundLocal = interimLocal;
  }
  return {
    refundNational,
    diffNational,
    payableNational,
    interimRefundNational,
    refundLocal,
    localTaxGross,
    payableLocal,
    interimRefundLocal,
    totalPayable:
      payableNational +
      payableLocal -
      refundNational -
      refundLocal -
      interimRefundNational -
      interimRefundLocal,
  };
}

/** 売上対価の返還等・貸倒回収・貸倒れの入力（簡易課税・2割特例で共通）。 */
export interface ConsumptionAdjustmentInput {
  returnsIncl10: number;
  returnsIncl8: number;
  badDebtRecoveryTax10: number;
  badDebtRecoveryTax8: number;
  badDebtTax10: number;
  badDebtTax8: number;
}

/** 返還等・貸倒回収・貸倒れの税額（国税分）。返還等は税込額から割り戻す。 */
export interface ConsumptionAdjustmentTaxes {
  returnsTax10: number;
  returnsTax8: number;
  returnsTax: number;
  badDebtRecoveryTax10: number;
  badDebtRecoveryTax8: number;
  badDebtRecoveryTax: number;
  badDebtTax10: number;
  badDebtTax8: number;
  badDebtTax: number;
}

export function consumptionAdjustmentTaxes(
  input: ConsumptionAdjustmentInput,
): ConsumptionAdjustmentTaxes {
  assertFiniteAmount(input.returnsIncl10, "returnsIncl10");
  assertFiniteAmount(input.returnsIncl8, "returnsIncl8");
  assertFiniteAmount(input.badDebtRecoveryTax10, "badDebtRecoveryTax10");
  assertFiniteAmount(input.badDebtRecoveryTax8, "badDebtRecoveryTax8");
  assertFiniteAmount(input.badDebtTax10, "badDebtTax10");
  assertFiniteAmount(input.badDebtTax8, "badDebtTax8");
  const returnsTax10 = nationalTaxFromIncl(input.returnsIncl10, 10);
  const returnsTax8 = nationalTaxFromIncl(input.returnsIncl8, 8);
  const badDebtRecoveryTax10 = Math.max(Math.trunc(input.badDebtRecoveryTax10 || 0), 0);
  const badDebtRecoveryTax8 = Math.max(Math.trunc(input.badDebtRecoveryTax8 || 0), 0);
  const badDebtTax10 = Math.max(Math.trunc(input.badDebtTax10 || 0), 0);
  const badDebtTax8 = Math.max(Math.trunc(input.badDebtTax8 || 0), 0);
  return {
    returnsTax10,
    returnsTax8,
    returnsTax: returnsTax10 + returnsTax8,
    badDebtRecoveryTax10,
    badDebtRecoveryTax8,
    badDebtRecoveryTax: badDebtRecoveryTax10 + badDebtRecoveryTax8,
    badDebtTax10,
    badDebtTax8,
    badDebtTax: badDebtTax10 + badDebtTax8,
  };
}

/** 税込金額 → 税抜金額（10%: ×100/110、8%: ×100/108、円未満切捨て）。 */
export function exclFromIncl(incl: number, ratePercent: number): number {
  assertFiniteAmount(incl, "incl");
  if (ratePercent !== 10 && ratePercent !== 8) {
    throw new Error(`消費税率が不正です: ${String(ratePercent)}（8 / 10）`);
  }
  const i = Math.trunc(incl);
  if (i <= 0) return 0;
  return Math.floor((i * 100) / (100 + ratePercent));
}

/** 税込金額 → 消費税額のうち国税分（10%: ×7.8/110、8%: ×6.24/108、円未満切捨て）。 */
export function nationalTaxFromIncl(incl: number, ratePercent: number): number {
  assertFiniteAmount(incl, "incl");
  if (ratePercent !== 10 && ratePercent !== 8) {
    throw new Error(`消費税率が不正です: ${String(ratePercent)}（8 / 10）`);
  }
  const i = Math.trunc(incl);
  if (i <= 0) return 0;
  return ratePercent === 10 ? Math.floor((i * 78) / 1100) : Math.floor((i * 624) / 10800);
}

/**
 * 本則課税の申告数値を計算する。
 * 課税売上割合が95%以上（かつ課税売上高5億円以下）なら全額控除、
 * それ以外は一括比例配分方式で控除対象仕入税額を求める。
 */
export function computeConsumptionReturn(input: ConsumptionReturnInput): ConsumptionReturn {
  assertFiniteAmount(input.salesIncl10, "salesIncl10");
  assertFiniteAmount(input.salesIncl8, "salesIncl8");
  assertFiniteAmount(input.nontaxableSales, "nontaxableSales");
  assertFiniteAmount(input.exemptSales, "exemptSales");
  assertFiniteAmount(input.purchasesIncl10, "purchasesIncl10");
  assertFiniteAmount(input.purchasesIncl8, "purchasesIncl8");
  assertFiniteAmount(input.interimNational, "interimNational");
  assertFiniteAmount(input.interimLocal, "interimLocal");
  const salesExcl10 = exclFromIncl(input.salesIncl10, 10);
  const salesExcl8 = exclFromIncl(input.salesIncl8, 8);
  const salesExcl = salesExcl10 + salesExcl8;
  const nontaxableSales = Math.max(Math.trunc(input.nontaxableSales), 0);
  const exemptSales = Math.max(Math.trunc(input.exemptSales), 0);
  const totalSalesExcl = salesExcl + nontaxableSales + exemptSales;
  // 課税売上割合の分子は課税売上＋免税売上（付表2の計算と同一）。浮動小数の誤差で
  // 切り捨てが1つずれないよう、先に整数で割る
  const ratioNumerator = salesExcl + exemptSales;
  const ratio =
    totalSalesExcl > 0
      ? Number((BigInt(ratioNumerator) * 10000n) / BigInt(totalSalesExcl)) / 100
      : 100;
  const fullDeduction = ratioNumerator <= 500_000_000 && ratio >= 95;

  const outputTaxes = outputTaxesFromExcl(salesExcl10, salesExcl8);

  // 控除対象仕入税額は国税分（10%: 7.8/110、8%: 6.24/108）で計算する
  const inputTaxRaw10 = nationalTaxFromIncl(input.purchasesIncl10, 10);
  const inputTaxRaw8 = nationalTaxFromIncl(input.purchasesIncl8, 8);
  // 一括比例配分は課税売上割合の分数そのもの（付表2-3 の ④/⑦）で按分する。
  // 積は 2^53 を超えうるため BigInt で切り捨てる
  const applyRatio = (raw: number) =>
    fullDeduction
      ? raw
      : totalSalesExcl > 0
        ? Number((BigInt(raw) * BigInt(ratioNumerator)) / BigInt(totalSalesExcl))
        : 0;
  const inputTax10 = applyRatio(inputTaxRaw10);
  const inputTax8 = applyRatio(inputTaxRaw8);
  const inputTax = inputTax10 + inputTax8;
  const diffRaw = outputTaxes.outputTax - inputTax;

  return {
    salesExcl10,
    salesExcl8,
    salesExcl,
    totalSalesExcl,
    ratio,
    fullDeduction,
    ...outputTaxes,
    inputTaxRaw10,
    inputTaxRaw8,
    inputTax10,
    inputTax8,
    inputTax,
    diffRaw,
    ...settleConsumptionTax(diffRaw, input.interimNational, input.interimLocal),
  };
}

/** XTX生成の入力一式。 */
export interface ConsumptionXtxData {
  taxpayer: XtxTaxpayer;
  /** 課税期間の開始日 "2025-01-01" */
  periodFrom: string;
  /** 課税期間の終了日 "2025-12-31" */
  periodTo: string;
  /** 提出年月日 "2026-11-15" */
  submissionDate: string;
  /** 申告の種類: 1=確定、3=修正確定 */
  filingKind: 1 | 3;
  /** 基準期間の課税売上高（千円単位） */
  basePeriodSalesThousands: number;
  input: ConsumptionReturnInput;
  result: ConsumptionReturn;
  /** 修正申告: 既確定税額（国税）。確定申告なら null */
  originalNational: number | null;
  /** 修正申告: 既確定譲渡割額。確定申告なら null */
  originalLocal: number | null;
}

// ---------------------------------------------------------------------------
// IT部
// ---------------------------------------------------------------------------

/** IT部の組み立てに必要な最小の入力（本則・簡易で共通）。 */
export interface ShohiItData {
  taxpayer: XtxTaxpayer;
  /** 課税期間の開始日 "2025-01-01" */
  periodFrom: string;
  /** 課税期間の終了日 "2025-12-31" */
  periodTo: string;
  /** 提出年月日 "2026-11-15" */
  submissionDate: string;
  /** 申告の種類: 1=確定、3=修正確定 */
  filingKind: 1 | 3;
}

export function buildShohiIt(data: ShohiItData, procedureCd: string): string {
  const trailing: string[] = [];
  const from = yymmddXml(data.periodFrom);
  if (from) trailing.push(`<KAZEI_KIKAN_FROM ID="KAZEI_KIKAN_FROM">${from}</KAZEI_KIKAN_FROM>`);
  const to = yymmddXml(data.periodTo);
  if (to) trailing.push(`<KAZEI_KIKAN_TO ID="KAZEI_KIKAN_TO">${to}</KAZEI_KIKAN_TO>`);
  trailing.push(
    `<SHINKOKU_KBN ID="SHINKOKU_KBN"><kubun_CD>${data.filingKind}</kubun_CD></SHINKOKU_KBN>`,
  );
  return buildItXml(data.taxpayer, data.submissionDate, procedureCd, {
    incomeTaxItems: false,
    trailing,
  });
}

// ---------------------------------------------------------------------------
// SHA010 申告書（一般用）
// ---------------------------------------------------------------------------

/** 申告書（一般用）に転記する計算結果。本則・2割特例の計算結果がそのまま当てはまる。 */
type Sha010Figures = OutputTaxes &
  ConsumptionSettlementDetail & {
    /** 課税売上額（税抜）合計 */
    salesExcl: number;
    /** 資産の譲渡等の対価の額（税抜・非課税/免税込み） */
    totalSalesExcl: number;
  };

/** 申告書（一般用）の控除税額の欄。 */
interface Sha010Credit {
  /** 控除税額の計算方法（AAM00020）: 2=一括比例配分、3=全額控除、8=2割特例 */
  methodKubun: number;
  /** 控除対象仕入税額（2割特例は特別控除税額） */
  inputTax: number;
  /** 返還等対価に係る税額 */
  returnsTax: number;
  /** 貸倒れに係る税額 */
  badDebtTax: number;
  /** 控除過大調整税額（貸倒回収に係る消費税額） */
  badDebtRecoveryTax: number;
  /** 控除税額小計 */
  subtotal: number;
}

interface Sha010Data {
  taxpayer: XtxTaxpayer;
  submissionDate: string;
  filingKind: 1 | 3;
  /** 基準期間の課税売上高（千円単位） */
  basePeriodSalesThousands: number;
  exemptSales: number;
  interimNational: number;
  interimLocal: number;
  originalNational: number | null;
  originalLocal: number | null;
  figures: Sha010Figures;
  credit: Sha010Credit;
}

function buildSha010(data: Sha010Data): string {
  const r = data.figures;
  const credit = data.credit;
  const interimNational = Math.trunc(data.interimNational || 0);
  const interimLocal = Math.trunc(data.interimLocal || 0);

  // ---- 第1表 ----
  const aai: string[] = [];
  aai.push(ref("AAI00010", "TEISYUTSU_DAY"));
  aai.push(ref("AAI00020", "ZEIMUSHO"));
  aai.push(ref("AAI00030", "NOZEISHA_ADR"));
  if (data.taxpayer.phone) aai.push(ref("AAI00040", "NOZEISHA_TEL"));
  if (data.taxpayer.myNumber) aai.push(ref("AAI00080", "NOZEISHA_BANGO"));
  const nameBlock: string[] = [];
  if (data.taxpayer.nameKana) nameBlock.push(ref("AAI00100", "NOZEISHA_NM_KN"));
  if (data.taxpayer.name) nameBlock.push(ref("AAI00110", "NOZEISHA_NM"));
  if (nameBlock.length > 0) aai.push(`<AAI00090>${nameBlock.join("")}</AAI00090>`);
  aai.push(
    `<AAI00120>${ref("AAI00130", "KAZEI_KIKAN_FROM")}${ref("AAI00140", "KAZEI_KIKAN_TO")}</AAI00120>`,
  );
  aai.push(ref("AAI00150", "SHINKOKU_KBN"));

  const aaj: string[] = [];
  aaj.push(amountAlways("AAJ00010", r.taxBase));
  aaj.push(amountAlways("AAJ00020", r.outputTax));
  aaj.push(amount("AAJ00030", credit.badDebtRecoveryTax));
  const creditBlock: string[] = [];
  creditBlock.push(amount("AAJ00050", credit.inputTax));
  creditBlock.push(amount("AAJ00060", credit.returnsTax));
  creditBlock.push(amount("AAJ00070", credit.badDebtTax));
  creditBlock.push(amountAlways("AAJ00080", credit.subtotal));
  aaj.push(`<AAJ00040>${creditBlock.join("")}</AAJ00040>`);
  aaj.push(amount("AAJ00090", r.refundNational));
  aaj.push(amountAlways("AAJ00100", r.diffNational));
  aaj.push(amount("AAJ00110", interimNational));
  aaj.push(amount("AAJ00120", r.payableNational));
  aaj.push(amount("AAJ00130", r.interimRefundNational));
  let amendmentNational = 0;
  if (data.filingKind === 3 && data.originalNational !== null) {
    amendmentNational = amendmentIncrease(signedNationalTax(r), data.originalNational);
    aaj.push(
      `<AAJ00140>${amountAlways("AAJ00150", data.originalNational)}${amountAlways("AAJ00160", amendmentNational)}</AAJ00140>`,
    );
  }
  aaj.push(
    `<AAJ00170>${amountAlways("AAJ00180", r.salesExcl + Math.trunc(data.exemptSales || 0))}${amountAlways("AAJ00190", r.totalSalesExcl)}</AAJ00170>`,
  );

  const aak: string[] = [];
  const localBase: string[] = [];
  localBase.push(amount("AAK00020", r.refundNational));
  localBase.push(amountAlways("AAK00030", r.diffNational));
  aak.push(`<AAK00010>${localBase.join("")}</AAK00010>`);
  const localTax: string[] = [];
  localTax.push(amount("AAK00050", r.refundLocal));
  localTax.push(amountAlways("AAK00060", r.localTaxGross));
  aak.push(`<AAK00040>${localTax.join("")}</AAK00040>`);
  aak.push(amount("AAK00070", interimLocal));
  aak.push(amount("AAK00080", r.payableLocal));
  aak.push(amount("AAK00090", r.interimRefundLocal));
  let amendmentLocal = 0;
  if (data.filingKind === 3 && data.originalLocal !== null) {
    amendmentLocal = amendmentIncrease(signedLocalTax(r), data.originalLocal);
    aak.push(
      `<AAK00100>${amountAlways("AAK00110", data.originalLocal)}${amountAlways("AAK00120", amendmentLocal)}</AAK00100>`,
    );
  }
  // 合計（納付又は還付）税額: 修正申告は増加額の合計、それ以外は納付を正・還付を負で書く
  aak.push(
    amountAlways(
      "AAK00130",
      data.filingKind === 3 ? amendmentNational + amendmentLocal : r.totalPayable,
    ),
  );

  const aam: string[] = [];
  aam.push(kubun("AAM00020", credit.methodKubun));
  aam.push(amount("AAM00030", data.basePeriodSalesThousands));

  const page1 =
    `<SHA010-1 page="1">` +
    `<AAI00000>${aai.join("")}</AAI00000>` +
    `<AAJ00000>${aaj.join("")}</AAJ00000>` +
    `<AAK00000>${aak.join("")}</AAK00000>` +
    `<AAM00000>${aam.join("")}</AAM00000>` +
    `</SHA010-1>`;

  // ---- 第2表 ----
  const aan: string[] = [];
  aan.push(ref("AAN00010", "NOZEISHA_ADR"));
  if (data.taxpayer.phone) aan.push(ref("AAN00020", "NOZEISHA_TEL"));
  const nameBlock2: string[] = [];
  if (data.taxpayer.nameKana) nameBlock2.push(ref("AAN00070", "NOZEISHA_NM_KN"));
  if (data.taxpayer.name) nameBlock2.push(ref("AAN00080", "NOZEISHA_NM"));
  if (nameBlock2.length > 0) aan.push(`<AAN00060>${nameBlock2.join("")}</AAN00060>`);
  aan.push(
    `<AAN00090>${ref("AAN00100", "KAZEI_KIKAN_FROM")}${ref("AAN00110", "KAZEI_KIKAN_TO")}</AAN00090>`,
  );
  aan.push(ref("AAN00120", "SHINKOKU_KBN"));

  const aaq: string[] = [];
  // XSD の sequence 順: AAQ00040（6.24%分）→ AAQ00050（7.8%分）
  aaq.push(amount("AAQ00040", r.base8));
  aaq.push(amount("AAQ00050", r.base10));
  aaq.push(amountAlways("AAQ00060", r.taxBase));
  const aat: string[] = [];
  aat.push(amount("AAT00040", r.outputTax8));
  aat.push(amount("AAT00050", r.outputTax10));
  // 地方消費税の課税標準となる消費税額は差引税額（第一表 AAK00030 と同じ）
  const aaw: string[] = [];
  aaw.push(amountAlways("AAW00010", r.diffNational));
  aaw.push(amount("AAW00040", r.diffNational));

  const page2 =
    `<SHA010-2 page="2">` +
    `<AAN00000>${aan.join("")}</AAN00000>` +
    amountAlways("AAP00000", r.taxBase) +
    `<AAQ00000>${aaq.join("")}</AAQ00000>` +
    amountAlways("AAS00000", r.outputTax) +
    `<AAT00000>${aat.join("")}</AAT00000>` +
    amount("AAU00000", credit.returnsTax) +
    (credit.returnsTax ? `<AAV00000>${amount("AAV00010", credit.returnsTax)}</AAV00000>` : "") +
    `<AAW00000>${aaw.join("")}</AAW00000>` +
    `</SHA010-2>`;

  return formRootXml("SHA010", "10.0", SHOHI_NS, data, page1 + page2);
}

// ---------------------------------------------------------------------------
// SHB017 付表1-3
// ---------------------------------------------------------------------------

function buildShb017(data: ConsumptionXtxData): string {
  const r = data.result;
  const parts: string[] = [];
  parts.push(
    `<DSA00000><DSA00010>${ref("DSA00020", "KAZEI_KIKAN_FROM")}${ref("DSA00030", "KAZEI_KIKAN_TO")}</DSA00010>${ref("DSA00040", "NOZEISHA_NM")}</DSA00000>`,
  );
  parts.push(
    `<DSB00000>${amount("DSB00010", r.base8)}${amount("DSB00020", r.base10)}${amountAlways("DSB00030", r.taxBase)}</DSB00000>`,
  );
  parts.push(
    `<DSC00000><DSC00010>${amount("DSC00020", r.base8)}${amount("DSC00030", r.base10)}${amountAlways("DSC00040", r.taxBase)}</DSC00010></DSC00000>`,
  );
  parts.push(
    `<DSD00000>${amount("DSD00010", r.outputTax8)}${amount("DSD00020", r.outputTax10)}${amountAlways("DSD00030", r.outputTax)}</DSD00000>`,
  );
  const dsf: string[] = [];
  dsf.push(
    `<DSF00010>${amount("DSF00020", r.inputTax8)}${amount("DSF00030", r.inputTax10)}${amountAlways("DSF00040", r.inputTax)}</DSF00010>`,
  );
  dsf.push(
    `<DSF00210>${amount("DSF00220", r.inputTax8)}${amount("DSF00230", r.inputTax10)}${amountAlways("DSF00240", r.inputTax)}</DSF00210>`,
  );
  parts.push(`<DSF00000>${dsf.join("")}</DSF00000>`);
  parts.push(amount("DSG00000", r.refundNational));
  // 差引税額は100円未満切捨て後の値で第一表と一致させる
  parts.push(amountAlways("DSH00000", r.diffNational));
  parts.push(
    `<DSI00000>${amount("DSI00010", r.refundNational)}${amountAlways("DSI00020", r.diffNational)}</DSI00000>`,
  );
  parts.push(
    `<DSJ00000>${amount("DSJ00010", r.refundLocal)}${amountAlways("DSJ00020", r.localTaxGross)}</DSJ00000>`,
  );
  return formRootXml("SHB017", "2.0", SHOHI_NS, data, parts.join(""));
}

// ---------------------------------------------------------------------------
// SHB033 付表2-3
// ---------------------------------------------------------------------------

function buildShb033(data: ConsumptionXtxData): string {
  const r = data.result;
  const parts: string[] = [];
  parts.push(
    `<DTA00000><DTA00010>${ref("DTA00020", "KAZEI_KIKAN_FROM")}${ref("DTA00030", "KAZEI_KIKAN_TO")}</DTA00010>${ref("DTA00040", "NOZEISHA_NM")}</DTA00000>`,
  );
  const dtb: string[] = [];
  dtb.push(
    `<DTB00010>${amount("DTB00020", r.salesExcl8)}${amount("DTB00030", r.salesExcl10)}${amountAlways("DTB00040", r.salesExcl)}</DTB00010>`,
  );
  dtb.push(amount("DTB00050", Math.trunc(data.input.exemptSales || 0)));
  dtb.push(amountAlways("DTB00070", r.salesExcl + Math.trunc(data.input.exemptSales || 0)));
  parts.push(`<DTB00000>${dtb.join("")}</DTB00000>`);
  parts.push(
    `<DTC00000>${amountAlways("DTC00010", r.salesExcl + Math.trunc(data.input.exemptSales || 0))}${amount("DTC00020", Math.trunc(data.input.nontaxableSales || 0))}${amountAlways("DTC00030", r.totalSalesExcl)}</DTC00000>`,
  );
  parts.push(
    `<DTD00000>${Number.isInteger(r.ratio) ? String(r.ratio) : r.ratio.toFixed(2)}</DTD00000>`,
  );

  const dte: string[] = [];
  dte.push(
    `<DTE00010>${amount("DTE00020", Math.trunc(data.input.purchasesIncl8 || 0))}${amount("DTE00030", Math.trunc(data.input.purchasesIncl10 || 0))}${amountAlways("DTE00040", Math.trunc(data.input.purchasesIncl10 || 0) + Math.trunc(data.input.purchasesIncl8 || 0))}</DTE00010>`,
  );
  dte.push(
    `<DTE00050>${amount("DTE00060", r.inputTaxRaw8)}${amount("DTE00070", r.inputTaxRaw10)}${amountAlways("DTE00080", r.inputTaxRaw10 + r.inputTaxRaw8)}</DTE00050>`,
  );
  dte.push(
    `<DTE00230>${amount("DTE00240", r.inputTaxRaw8)}${amount("DTE00250", r.inputTaxRaw10)}${amountAlways("DTE00260", r.inputTaxRaw10 + r.inputTaxRaw8)}</DTE00230>`,
  );
  parts.push(`<DTE00000>${dte.join("")}</DTE00000>`);

  if (r.fullDeduction) {
    parts.push(
      `<DTF00000>${amount("DTF00010", r.inputTax8)}${amount("DTF00020", r.inputTax10)}${amountAlways("DTF00030", r.inputTax)}</DTF00000>`,
    );
  } else {
    parts.push(
      `<DTG00000><DTG00140>${amount("DTG00150", r.inputTax8)}${amount("DTG00160", r.inputTax10)}${amountAlways("DTG00170", r.inputTax)}</DTG00140></DTG00000>`,
    );
  }
  parts.push(
    `<DTI00000><DTI00010>${amount("DTI00020", r.inputTax8)}${amount("DTI00030", r.inputTax10)}${amountAlways("DTI00040", r.inputTax)}</DTI00010></DTI00000>`,
  );
  return formRootXml("SHB033", "2.0", SHOHI_NS, data, parts.join(""));
}

// ---------------------------------------------------------------------------
// 全体
// ---------------------------------------------------------------------------

/**
 * 消費税申告（一般用・本則）の XTX を生成する。
 * 生成物は署名なしの組み込み用データで、送信は e-Tax 側で本人が行う。
 */
export function buildConsumptionXtx(data: ConsumptionXtxData): string {
  // 納税者情報は正規化＋完全性検証を通してから使う。欠けていれば例外で止まり、
  // 部分的なXTXは決して出ない（taxpayerNormalize が恒常対策の正本）。
  const taxpayer = normalizeXtxTaxpayer(data.taxpayer, {
    submissionDate: data.submissionDate,
    periodFrom: data.periodFrom,
    periodTo: data.periodTo,
    filingKind: data.filingKind,
  });
  const normalized: ConsumptionXtxData = { ...data, taxpayer };
  const r = data.result;
  const sha010 = buildSha010({
    taxpayer,
    submissionDate: data.submissionDate,
    filingKind: data.filingKind,
    basePeriodSalesThousands: data.basePeriodSalesThousands,
    exemptSales: data.input.exemptSales,
    interimNational: data.input.interimNational,
    interimLocal: data.input.interimLocal,
    originalNational: data.originalNational,
    originalLocal: data.originalLocal,
    figures: r,
    credit: {
      methodKubun: r.fullDeduction ? 3 : 2,
      inputTax: r.inputTax,
      returnsTax: 0,
      badDebtTax: 0,
      badDebtRecoveryTax: 0,
      subtotal: r.inputTax,
    },
  });
  const forms: { id: string; xml: string }[] = [
    { id: "SHA010", xml: sha010 },
    { id: "SHB017", xml: buildShb017(normalized) },
    { id: "SHB033", xml: buildShb033(normalized) },
  ];
  return xtxDocumentXml(SHOHI_NS, rsh0010, buildShohiIt(normalized, rsh0010.cd), forms);
}

// ---------------------------------------------------------------------------
// 2割特例（小規模事業者に係る税額控除に関する経過措置）
// ---------------------------------------------------------------------------

/** 2割特例申告の入力数値。金額はすべて円単位。仕入税額は使わない。 */
export interface Special20ConsumptionInput {
  /** 課税売上（税込）・税率10%適用分 */
  salesIncl10: number;
  /** 課税売上（税込）・軽減税率8%適用分 */
  salesIncl8: number;
  /** 非課税売上（対価の額、そのまま） */
  nontaxableSales: number;
  /** 免税売上（対価の額、そのまま） */
  exemptSales: number;
  /** 売上対価の返還等の金額（税込）・税率10%適用分 */
  returnsIncl10: number;
  /** 売上対価の返還等の金額（税込）・軽減税率8%適用分 */
  returnsIncl8: number;
  /** 貸倒回収に係る消費税額（税額そのもの）・税率10%適用分 */
  badDebtRecoveryTax10: number;
  /** 貸倒回収に係る消費税額（税額そのもの）・軽減税率8%適用分 */
  badDebtRecoveryTax8: number;
  /** 貸倒れに係る税額（税額そのもの）・税率10%適用分 */
  badDebtTax10: number;
  /** 貸倒れに係る税額（税額そのもの）・軽減税率8%適用分 */
  badDebtTax8: number;
  /** 中間納付税額（国税）。なければ 0 */
  interimNational: number;
  /** 中間納付譲渡割額（地方）。なければ 0 */
  interimLocal: number;
}

/** 2割特例申告の計算結果（申告書・付表6への転記値）。 */
export interface Special20ConsumptionReturn {
  /** 課税売上額（税抜）・10%分 */
  salesExcl10: number;
  /** 課税売上額（税抜）・8%分 */
  salesExcl8: number;
  /** 課税売上額（税抜）合計 */
  salesExcl: number;
  /** 資産の譲渡等の対価の額（税抜・非課税/免税込み） */
  totalSalesExcl: number;
  /** 課税標準額・10%分（千円未満切捨て） */
  base10: number;
  /** 課税標準額・8%分（千円未満切捨て） */
  base8: number;
  /** 課税標準額の合計 */
  taxBase: number;
  /** 消費税額・10%分 */
  outputTax10: number;
  /** 消費税額・8%分 */
  outputTax8: number;
  /** 消費税額の合計 */
  outputTax: number;
  /** 返還等対価に係る税額・10%分 */
  returnsTax10: number;
  /** 返還等対価に係る税額・8%分 */
  returnsTax8: number;
  /** 返還等対価に係る税額の合計 */
  returnsTax: number;
  /** 貸倒回収に係る消費税額の合計 */
  badDebtRecoveryTax: number;
  /** 貸倒れに係る税額の合計 */
  badDebtTax: number;
  /** 特別控除税額の基礎となる消費税額・10%分（付表6 ⑥） */
  basis10: number;
  /** 特別控除税額の基礎となる消費税額・8%分（付表6 ⑥） */
  basis8: number;
  /** 特別控除税額（控除対象仕入税額）・10%分 = 基礎 × 80% */
  specialCredit10: number;
  /** 特別控除税額（控除対象仕入税額）・8%分 */
  specialCredit8: number;
  /** 特別控除税額（控除対象仕入税額）の合計 */
  specialCredit: number;
  /** 控除税額小計（特別控除＋返還等＋貸倒れ） */
  creditSubtotal: number;
  /** 控除不足還付税額（国税。納付の場合は 0） */
  refundNational: number;
  /** 差引税額（国税・100円未満切捨て。納付の場合） */
  diffNational: number;
  /** 納付税額（国税） */
  payableNational: number;
  /** 中間納付還付税額（国税） */
  interimRefundNational: number;
  /** 譲渡割額の還付額（地方。納付の場合は 0） */
  refundLocal: number;
  /** 譲渡割額（地方・中間納付控除前、100円未満切捨て） */
  localTaxGross: number;
  /** 納付譲渡割額（地方・100円未満切捨て） */
  payableLocal: number;
  /** 中間納付還付譲渡割額（地方） */
  interimRefundLocal: number;
  /** 消費税及び地方消費税の合計（納付は正、還付は負） */
  totalPayable: number;
}

/**
 * 2割特例の申告数値を計算する。控除対象仕入税額は、売上税額
 * （貸倒回収を加え返還等を引いた基礎税額）の 80%（付表6の手順）。
 */
export function computeSpecial20ConsumptionReturn(
  input: Special20ConsumptionInput,
): Special20ConsumptionReturn {
  assertFiniteAmount(input.salesIncl10, "salesIncl10");
  assertFiniteAmount(input.salesIncl8, "salesIncl8");
  assertFiniteAmount(input.nontaxableSales, "nontaxableSales");
  assertFiniteAmount(input.exemptSales, "exemptSales");
  assertFiniteAmount(input.interimNational, "interimNational");
  assertFiniteAmount(input.interimLocal, "interimLocal");
  const salesExcl10 = exclFromIncl(input.salesIncl10, 10);
  const salesExcl8 = exclFromIncl(input.salesIncl8, 8);
  const salesExcl = salesExcl10 + salesExcl8;
  const totalSalesExcl =
    salesExcl +
    Math.max(Math.trunc(input.nontaxableSales), 0) +
    Math.max(Math.trunc(input.exemptSales), 0);
  const outputTaxes = outputTaxesFromExcl(salesExcl10, salesExcl8);
  const adjustments = consumptionAdjustmentTaxes(input);

  const basis10 = Math.max(
    outputTaxes.outputTax10 + adjustments.badDebtRecoveryTax10 - adjustments.returnsTax10,
    0,
  );
  const basis8 = Math.max(
    outputTaxes.outputTax8 + adjustments.badDebtRecoveryTax8 - adjustments.returnsTax8,
    0,
  );
  const specialCredit10 = Math.floor((basis10 * 80) / 100);
  const specialCredit8 = Math.floor((basis8 * 80) / 100);
  const specialCredit = specialCredit10 + specialCredit8;
  const creditSubtotal = specialCredit + adjustments.returnsTax + adjustments.badDebtTax;
  const diffRaw = outputTaxes.outputTax + adjustments.badDebtRecoveryTax - creditSubtotal;

  return {
    salesExcl10,
    salesExcl8,
    salesExcl,
    totalSalesExcl,
    ...outputTaxes,
    returnsTax10: adjustments.returnsTax10,
    returnsTax8: adjustments.returnsTax8,
    returnsTax: adjustments.returnsTax,
    badDebtRecoveryTax: adjustments.badDebtRecoveryTax,
    badDebtTax: adjustments.badDebtTax,
    basis10,
    basis8,
    specialCredit10,
    specialCredit8,
    specialCredit,
    creditSubtotal,
    ...settleConsumptionTax(diffRaw, input.interimNational, input.interimLocal),
  };
}

/** XTX生成の入力一式（2割特例）。 */
export interface Special20ConsumptionXtxData {
  taxpayer: XtxTaxpayer;
  /** 課税期間の開始日 "2025-01-01" */
  periodFrom: string;
  /** 課税期間の終了日 "2025-12-31" */
  periodTo: string;
  /** 提出年月日 "2026-11-15" */
  submissionDate: string;
  /** 申告の種類: 1=確定、3=修正確定 */
  filingKind: 1 | 3;
  /** 基準期間の課税売上高（千円単位） */
  basePeriodSalesThousands: number;
  input: Special20ConsumptionInput;
  result: Special20ConsumptionReturn;
  /** 修正申告: 既確定税額（国税）。確定申告なら null */
  originalNational: number | null;
  /** 修正申告: 既確定譲渡割額。確定申告なら null */
  originalLocal: number | null;
}

// ---------------------------------------------------------------------------
// SHB070 付表6（税率別消費税額計算表・2割特例用）
// ---------------------------------------------------------------------------

function buildShb070(data: Special20ConsumptionXtxData): string {
  const r = data.result;
  const badDebtRecovery10 = Math.trunc(data.input.badDebtRecoveryTax10 || 0);
  const badDebtRecovery8 = Math.trunc(data.input.badDebtRecoveryTax8 || 0);
  const badDebtTax10 = Math.trunc(data.input.badDebtTax10 || 0);
  const badDebtTax8 = Math.trunc(data.input.badDebtTax8 || 0);
  const parts: string[] = [];
  parts.push(
    `<AYA00000><AYA00010>${ref("AYA00020", "KAZEI_KIKAN_FROM")}${ref("AYA00030", "KAZEI_KIKAN_TO")}</AYA00010>${ref("AYA00040", "NOZEISHA_NM")}</AYA00000>`,
  );
  parts.push(
    `<AYB00000>` +
      `<AYB00010>${amount("AYB00020", r.salesExcl8)}${amount("AYB00030", r.salesExcl10)}${amountAlways("AYB00040", r.salesExcl)}</AYB00010>` +
      `<AYB00050>${amount("AYB00060", r.base8)}${amount("AYB00070", r.base10)}${amountAlways("AYB00080", r.taxBase)}</AYB00050>` +
      `<AYB00090>${amount("AYB00100", r.outputTax8)}${amount("AYB00110", r.outputTax10)}${amountAlways("AYB00120", r.outputTax)}</AYB00090>` +
      `<AYB00130>${amount("AYB00140", badDebtRecovery8)}${amount("AYB00150", badDebtRecovery10)}${amount("AYB00160", r.badDebtRecoveryTax)}</AYB00130>` +
      `<AYB00170>${amount("AYB00180", r.returnsTax8)}${amount("AYB00190", r.returnsTax10)}${amount("AYB00200", r.returnsTax)}</AYB00170>` +
      `<AYB00210>${amount("AYB00220", r.basis8)}${amount("AYB00230", r.basis10)}${amountAlways("AYB00240", r.basis8 + r.basis10)}</AYB00210>` +
      `</AYB00000>`,
  );
  parts.push(
    `<AYC00000><AYC00010>${amount("AYC00020", r.specialCredit8)}${amount("AYC00030", r.specialCredit10)}${amountAlways("AYC00040", r.specialCredit)}</AYC00010></AYC00000>`,
  );
  parts.push(
    `<AYD00000><AYD00010>${amount("AYD00020", badDebtTax8)}${amount("AYD00030", badDebtTax10)}${amount("AYD00040", r.badDebtTax)}</AYD00010></AYD00000>`,
  );
  return formRootXml("SHB070", "1.0", SHOHI_NS, data, parts.join(""));
}

/**
 * 消費税申告（2割特例）の XTX を生成する。手続は本則と同じ RSH0010 で、
 * 申告書 SHA010 の控除税額の計算方法（AAM00020）に 8（2割特例）を立て、
 * 付表1-3/2-3 の代わりに付表6（SHB070）を組み込む。
 * 生成物は署名なしの組み込み用データで、送信は e-Tax 側で本人が行う。
 */
export function buildSpecial20ConsumptionXtx(data: Special20ConsumptionXtxData): string {
  // 2割特例の適用期間は令和5年10月1日から令和8年9月30日までの課税期間
  if (data.periodTo < "2023-10-01" || data.periodFrom > "2026-09-30") {
    throw new Error(
      "2割特例は課税期間が2023年10月1日から2026年9月30日までの期間と重なる場合に適用できます",
    );
  }
  const taxpayer = normalizeXtxTaxpayer(data.taxpayer, {
    submissionDate: data.submissionDate,
    periodFrom: data.periodFrom,
    periodTo: data.periodTo,
    filingKind: data.filingKind,
  });
  const r = data.result;
  const normalized: Special20ConsumptionXtxData = { ...data, taxpayer };
  // 申告書は本則と同じ SHA010。控除対象仕入税額の欄には特別控除税額を書く
  const sha010 = buildSha010({
    taxpayer,
    submissionDate: data.submissionDate,
    filingKind: data.filingKind,
    basePeriodSalesThousands: data.basePeriodSalesThousands,
    exemptSales: data.input.exemptSales,
    interimNational: data.input.interimNational,
    interimLocal: data.input.interimLocal,
    originalNational: data.originalNational,
    originalLocal: data.originalLocal,
    figures: r,
    credit: {
      methodKubun: 8,
      inputTax: r.specialCredit,
      returnsTax: r.returnsTax,
      badDebtTax: r.badDebtTax,
      badDebtRecoveryTax: r.badDebtRecoveryTax,
      subtotal: r.creditSubtotal,
    },
  });
  const forms: { id: string; xml: string }[] = [
    { id: "SHA010", xml: sha010 },
    { id: "SHB070", xml: buildShb070(normalized) },
  ];
  return xtxDocumentXml(SHOHI_NS, rsh0010, buildShohiIt(normalized, rsh0010.cd), forms);
}
