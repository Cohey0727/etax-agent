/**
 * accessProfile.ts — 無料プラン形態ごとの利用可否（capabilities）の判定（lib）。
 *
 * 形態と制約（LP で公開している約束）:
 *   - セルフホスト: 自分の環境で動かすため、制約は無い（画像アップロードも可）。
 *   - 匿名ユーザー: 画像アップロード不可・AI チャット不可。MCP は利用可能。
 *   - トークン持ち込み（BYOK）: 自分の API キーを保存して使う無料利用。
 *     画像アップロード不可（AI チャットは可）。
 *
 * XTX・申告書 PDF の生成と出力は、どの形態でも利用できる。
 *
 * BYOK ティアの定義: SaaS 運用（認証必須＋課金有効）で、サーバー保存の
 * 自前 API キーがあり、有効な有料プランが無いユーザー。キーを保存して
 * いない無料ユーザーや有料プランのユーザーには画像制限はかからない。
 */
import { billingEnabled } from "../gateways/stripeGateway";
import { Db } from "./db";
import { authRequired, currentUserIsAnonymous, currentUserId } from "./tenantContext";
import { hasSavedAgentApiKey } from "../repositories/agentSettingsRepository";
import { hasActivePlan } from "../repositories/subscriptionRepository";

/** 利用可否の一式。画面の出し分けと API のゲートが同じ判定を使う。 */
export interface AccessCapabilities {
  /** 画像（領収書・固定資産）のアップロードと画像解析ができるか。 */
  imageUpload: boolean;
  /** AI チャット（対話エージェント）が使えるか。 */
  agentChat: boolean;
}

/**
 * DB を見ない範囲の capabilities（匿名かどうかだけ）。
 * 画像可否の BYOK 判定は DB が必要なため、ここでは制限なしとして返し、
 * 厳密な判定は resolveCapabilities（非同期）を使う。
 */
export function baseCapabilities(): AccessCapabilities {
  const anonymous = currentUserIsAnonymous();
  return {
    imageUpload: !anonymous,
    agentChat: !anonymous,
  };
}

/**
 * 現在のテナントが BYOK ティア（画像制限の対象）か。
 * DB が無い・認証オフ・課金無効の環境では常に対象外。
 */
export async function currentUserIsByokTier(db: Db | null): Promise<boolean> {
  if (!db || !authRequired() || !billingEnabled()) return false;
  if (currentUserId() === undefined || currentUserIsAnonymous()) return false;
  if (!(await hasSavedAgentApiKey(db))) return false;
  return !(await hasActivePlan(db));
}

/** 現在のテナントの capabilities（BYOK ティアの画像制限まで含む厳密な判定）。 */
export async function resolveCapabilities(db: Db | null): Promise<AccessCapabilities> {
  const base = baseCapabilities();
  if (base.imageUpload && (await currentUserIsByokTier(db))) {
    return { ...base, imageUpload: false };
  }
  return base;
}

/** AI チャットが使えない理由。使える場合は null。 */
export function agentChatDenialReason(): string | null {
  if (currentUserIsAnonymous()) {
    return "AIチャットは匿名利用では利用できません。アカウント登録後にご利用ください";
  }
  return null;
}
