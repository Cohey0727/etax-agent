/**
 * accessProfile.ts — プラン・使い方ごとの利用可否（capabilities）の判定（lib）。
 *
 * 制約（LP で公開している内容）:
 *   - 画像アップロードは全プランで利用できる（セルフホスト／無料／Pro、
 *     匿名利用でも可）。保存・添付そのものは制限しない。
 *   - サーバー側の自動判定（CSV の列マッピングの自動判定・画像の自動
 *     判定・AI チャット）は、Pro では標準で使える。セルフホストと無料
 *     プランでは、トークン持ち込み（自分の API キーを登録する機能）で
 *     有効になる。セルフホスト／ローカル運用（課金が有効でない運用）では
 *     運用者自身の環境のため、自動判定を利用できる。
 *   - 匿名ユーザー: AI 機能は使えない（AI チャット不可・画像の自動判定
 *     不可）。画像アップロードと MCP は利用可能。CSV の列マッピングは
 *     画面で手動指定する。
 *   - 自動判定が使えない場合の代替経路: CSV は列マッピングの明示指定
 *     （画面の手動指定、または MCP で自分の AI が判定したマッピングの
 *     指定）、画像は軽量 OCR による候補提示＋手動確認と、MCP で自分の
 *     AI が付けた読み取り結果の登録。
 *
 * セルフホスト・課金未設定では XTX・申告書 PDF の生成と出力に制限はなく、
 * SaaS 課金有効時は有料プランゲート（planGateMiddleware / PLAN_GATED_TOOLS）で制御する。
 */
import { billingEnabled } from "../gateways/stripeGateway";
import { hasSavedAgentApiKey } from "../repositories/agentSettingsRepository";
import { hasActivePlan } from "../repositories/subscriptionRepository";
import { Db } from "./db";
import { authRequired, currentUserIsAnonymous } from "./tenantContext";

/** 利用可否の一式。画面の出し分けと API のゲートが同じ判定を使う。 */
export interface AccessCapabilities {
  /** 画像（領収書・固定資産）のアップロード・保存・添付ができるか。全プラン可。 */
  imageUpload: boolean;
  /** AI チャットが使えるか。 */
  agentChat: boolean;
  /** CSV の列マッピングをサーバー側で自動判定（AI・キーワード）できるか。 */
  csvAutoMapping: boolean;
  /** 画像の自動判定（サーバー側 AI による読み取り・科目判定）が使えるか。 */
  imageAutoAnalysis: boolean;
}

/**
 * DB を見ない範囲の capabilities（セルフホスト／ローカル運用の形）。
 * SaaS（課金有効）の判定は resolveCapabilities が DB を見て上書きする。
 */
export function baseCapabilities(): AccessCapabilities {
  const anonymous = currentUserIsAnonymous();
  return {
    imageUpload: true,
    agentChat: !anonymous,
    csvAutoMapping: !anonymous,
    imageAutoAnalysis: !anonymous,
  };
}

/** 現在のテナントの capabilities。 */
export async function resolveCapabilities(db: Db | null): Promise<AccessCapabilities> {
  const base = baseCapabilities();
  if (currentUserIsAnonymous()) {
    return { ...base, csvAutoMapping: false, imageAutoAnalysis: false };
  }
  // セルフホスト／ローカル運用（認証必須でない、または課金が無効）では、
  // 運用者自身の環境・キーで動くため、サーバー側の自動判定を利用できる。
  if (!authRequired() || !billingEnabled()) return base;
  // SaaS（課金有効）では、Pro（有効なプラン）かトークン持ち込み
  // （自分の API キーを保存済み）のときだけサーバー側の自動判定が
  // 使える。それ以外は、明示指定・OCR 候補・MCP 経由の代替経路を使う。
  if (!db) return { ...base, csvAutoMapping: false, imageAutoAnalysis: false };
  const automation = (await hasActivePlan(db)) || (await hasSavedAgentApiKey(db));
  return { ...base, csvAutoMapping: automation, imageAutoAnalysis: automation };
}

/** AI チャットが使えない理由。使える場合は null。 */
export function agentChatDenialReason(): string | null {
  if (currentUserIsAnonymous()) {
    return "AIチャットは匿名利用では利用できません。アカウント登録後にご利用ください";
  }
  return null;
}

/** 画像の自動判定（AI 読み取り・科目判定）が使えない理由。使える場合は null。 */
export function imageAnalysisDenialReason(): string | null {
  if (currentUserIsAnonymous()) {
    return "画像の自動判定は匿名利用では利用できません。アカウント登録後にご利用ください";
  }
  return null;
}
