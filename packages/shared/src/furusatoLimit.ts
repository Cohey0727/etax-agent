/**
 * furusatoLimit.ts — ふるさと納税の控除上限額の計算（純粋関数）。
 *
 * 自己負担が 2,000円に収まる寄付上限額を、簡易式ではなく実際の税額計算を
 * 通して求めるシミュレーション方式。寄付額 F を変数として、所得税
 * （computeIncomeTax）と住民税（computeResidentTax）を F あり／なしで回し、
 * 税額の軽減額との差（自己負担 = F − 軽減額）が 2,000円以下に収まる
 * 最大の F を二分探索で求める。
 *
 * ふるさと納税の控除は3段で効く:
 * - 所得税: 寄附金控除（所得控除、総所得金額等の 40% が上限）で課税所得が下がる
 * - 住民税: 寄附金税額控除の基本分（10%）＋特例分
 *   （（F − 2,000円）×（90% − 所得税率 × 1.021）、調整控除後の所得割額の
 *   20% が上限）
 * 上限の内側では3段の合計が（F − 2,000円）と一致し自己負担は 2,000円に
 * なるが、特例分の 20% 上限や住宅借入金等特別控除との競合（所得税・住民税の
 * 税額が先に 0 になる等）で上限が決まる。シミュレーションはこれらを
 * すべて実際の計算で評価するため、税額控除の入力もそのまま反映される。
 *
 * 前提:
 * - deductions.donationsTotal は寄附金の合計（ふるさと納税を含む）。
 *   furusatoDonated はそのうち寄附済みのふるさと納税額で、残りが
 *   ふるさと納税以外の寄附金として全シミュレーションで固定される。
 * - ワンストップ特例（申告特例控除）は、確定申告を行う前提の本計算では
 *   扱わない。
 */
import {
  DeductionInputs,
  SeparateTaxationAmounts,
  TaxCreditInputs,
  computeIncomeTax,
} from "./deductions";
import { ResidentTaxResult, computeResidentTax, housingLoanTransferOf } from "./residentTax";
import { taxParametersFor } from "./taxParameters";
import { assertFiniteAmount } from "./taxcalc";

/** ふるさと納税の自己負担の上限（制度上の足切り額）。 */
export const FURUSATO_SELF_BURDEN = 2_000;

/** 金額の入力を非負の整数に正規化する。非有限数は例外にする。 */
function amount(x: number): number {
  assertFiniteAmount(x, "amount");
  const n = Math.trunc(x);
  return n > 0 ? n : 0;
}

export interface FurusatoLimitInput {
  year: number;
  /** 合計所得金額のうち総合課税分（所得税・住民税と同額） */
  totalIncome: number;
  deductions: DeductionInputs;
  taxCredits: TaxCreditInputs;
  /** 申告分離課税の所得。省略時は分離課税なし */
  separateTaxation?: SeparateTaxationAmounts;
  /** 寄附済みのふるさと納税額（deductions.donationsTotal に含まれている額） */
  furusatoDonated: number;
}

/** 上限額まで寄付した場合の控除の内訳（寄付額 0 のときとの差分）。 */
export interface FurusatoLimitBreakdown {
  /** 所得税の軽減額（復興特別所得税を含む） */
  incomeTaxSaving: number;
  /** 住民税の寄附金税額控除・基本分の増分 */
  residentBasicCredit: number;
  /** 住民税の寄附金税額控除・特例分 */
  residentSpecialCredit: number;
  /** 特例分の率（（寄附金額 − 2,000円）に掛ける率） */
  residentSpecialRate: number;
  /** 上限額まで寄付したときの自己負担額 */
  selfBurden: number;
}

export interface FurusatoLimitResult {
  year: number;
  /** 自己負担が 2,000円に収まるふるさと納税額の上限（その年の寄付額の合計） */
  limit: number;
  /** 寄附済みのふるさと納税額 */
  furusatoDonated: number;
  /** 残りの寄付枠（limit − furusatoDonated、0未満は 0） */
  remaining: number;
  /** ふるさと納税以外の寄附金（donationsTotal − furusatoDonated、0未満は 0） */
  otherDonations: number;
  /** 上限額まで寄付した場合の控除の内訳 */
  breakdown: FurusatoLimitBreakdown;
  /** 上限額まで寄付した場合の住民税の内訳 */
  residentTaxAtLimit: ResidentTaxResult;
}

/**
 * ふるさと納税の控除上限額を求める。所得税と住民税の実計算を寄付額ごとに
 * 回すシミュレーション方式で、簡易公式は使わない。
 */
export function computeFurusatoLimit(input: FurusatoLimitInput): FurusatoLimitResult {
  const year = Math.trunc(input.year || 0);
  taxParametersFor(year); // 未定義の年分は例外にする
  const totalIncome = amount(input.totalIncome);
  const separateStocks = amount(input.separateTaxation?.stockIncome ?? 0);
  const separateDividends = amount(input.separateTaxation?.dividendIncome ?? 0);
  const grandTotalIncome = totalIncome + separateStocks + separateDividends;
  const donationsTotal = amount(input.deductions.donationsTotal);
  const furusatoDonated = Math.min(amount(input.furusatoDonated), donationsTotal);
  const otherDonations = donationsTotal - furusatoDonated;

  /** ふるさと納税額が furusato のときの税額合計と内訳。 */
  const taxesAt = (furusato: number) => {
    const deductions: DeductionInputs = {
      ...input.deductions,
      donationsTotal: otherDonations + furusato,
    };
    const income = computeIncomeTax({
      year,
      totalIncome,
      deductions,
      taxCredits: input.taxCredits,
      separateTaxation: input.separateTaxation,
    });
    const resident = computeResidentTax({
      year,
      totalIncome,
      deductions,
      taxCredits: input.taxCredits,
      separateTaxation: input.separateTaxation,
      furusatoDonations: furusato,
      housingLoanTransfer: housingLoanTransferOf(income),
    });
    const incomeTaxTotal = income.incomeTaxAfterForeignCredit + income.reconstructionTax;
    return { total: incomeTaxTotal + resident.incomeLevy, incomeTaxTotal, income, resident };
  };

  const base = taxesAt(0);
  /** 寄付額 furusato のときの自己負担額（寄付額 − 税額の軽減額）。 */
  const burden = (furusato: number): number => furusato - (base.total - taxesAt(furusato).total);

  // 自己負担は寄付額に対して単調に増える（限界軽減率は 100% を超えない）が、
  // 課税所得の 1,000円未満切捨て・税額の 100円未満切捨ての階段で、2,000円の
  // 前後を小刻みに上下する。そこで二分探索の後に、先の地点の自己負担が
  // 振れ幅の範囲内なら（まだ上限が決まる構造的な crossing に達していない
  // なら）探索を先へ延長し、構造的に自己負担が増え続ける地点までの
  // 最大値を上限とする。探索範囲の上限は合計所得金額 ＋ 自己負担の上限
  // （寄附金の控除上限が総所得金額等の 40%・30% で頭打ちになるため、
  // それを超える寄付では自己負担が必ず上限を超える）。
  const searchMax = grandTotalIncome + FURUSATO_SELF_BURDEN;
  /** [from, to] の範囲で、自己負担が上限以下に収まる最大の寄付額を二分探索で求める。 */
  const findMaxWithin = (from: number, to: number): number => {
    let lo = from;
    let hi = to;
    while (lo < hi) {
      const mid = Math.floor((lo + hi + 1) / 2);
      if (burden(mid) <= FURUSATO_SELF_BURDEN) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  let limit = findMaxWithin(0, searchMax);
  for (let round = 0; round < 64 && limit < searchMax; round++) {
    const probe = Math.min(limit + 100_000, searchMax);
    if (burden(probe) > FURUSATO_SELF_BURDEN + 1_000) break;
    const extended = findMaxWithin(limit, searchMax);
    if (extended <= limit) break;
    limit = extended;
  }
  // 税率の階段で自己負担が局所的に非単調になる場合に備えた境界の微調整
  // （反復回数は上限つきで必ず終了する）
  for (
    let i = 0;
    i < 10_000 && limit < searchMax && burden(limit + 1) <= FURUSATO_SELF_BURDEN;
    i++
  ) {
    limit++;
  }
  for (let i = 0; i < 10_000 && limit > 0 && burden(limit) > FURUSATO_SELF_BURDEN; i++) {
    limit--;
  }

  const atLimit = taxesAt(limit);
  return {
    year,
    limit,
    furusatoDonated,
    remaining: Math.max(limit - furusatoDonated, 0),
    otherDonations,
    breakdown: {
      incomeTaxSaving: base.incomeTaxTotal - atLimit.incomeTaxTotal,
      residentBasicCredit:
        atLimit.resident.donationBasicCredit - base.resident.donationBasicCredit,
      residentSpecialCredit: atLimit.resident.donationSpecialCredit,
      residentSpecialRate: atLimit.resident.donationSpecialRate,
      selfBurden: limit - (base.total - atLimit.total),
    },
    residentTaxAtLimit: atLimit.resident,
  };
}
