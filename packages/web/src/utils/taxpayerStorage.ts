/**
 * taxpayerStorage.ts — 納税者プロフィール（年度別）の読み込み。
 *
 * 保存先はサーバーのDB（年度別に1件）のみ。対象年の保存が無ければ、
 * 直近の過去年のプロフィールを「引き継ぎ」として返す（引き継ぎの判定は
 * サーバー側で行い、carried_from で知らせる）。保存は常に対象年に対して
 * 行う（保存側は @utils/api の saveTaxpayerProfile）。
 */
import { XtxTaxpayerInput } from "@types";
import { fetchTaxpayerProfile } from "@utils/api";

export function emptyTaxpayer(): XtxTaxpayerInput {
  return {
    name: "",
    name_kana: "",
    zip_code: "",
    address: "",
    address_line2: "",
    birth_date: "",
    phone: "",
    tax_office_name: "",
    tax_office_code: "",
    my_number: "",
    user_id: "",
    occupation: "",
    shop_name: "",
    jan1_address: "",
    invoice_number: "",
    previous_zip_code: "",
    previous_address: "",
  };
}

export interface LoadedTaxpayer {
  taxpayer: XtxTaxpayerInput;
  /** 引き継ぎ元の年。対象年自身の保存を読んだ場合は null。 */
  carriedFrom: number | null;
}

/**
 * 対象年のプロフィールを読み込む。無ければ過去年からの引き継ぎ。
 * サーバーから取得できなかった場合は null（空のプロフィールで上書き
 * しないよう、呼び出し側は編集・保存をさせない）。
 */
export async function loadTaxpayer(year: number): Promise<LoadedTaxpayer | null> {
  const remote = await fetchTaxpayerProfile(year);
  if (remote.status === "failed") return null;
  return {
    taxpayer: remote.value.taxpayer,
    carriedFrom: remote.value.carried_from,
  };
}
