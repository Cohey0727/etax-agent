/**
 * accessProfile.ts — プラン・使い方ごとの利用可否（capabilities）の判定（lib）。
 *
 * 制約（LP で公開している内容）:
 *   - 画像アップロードは全プランで利用できる（セルフホスト／無料／Pro、
 *     匿名利用でも可）。保存・添付そのものは制限しない。
 *   - AI 機能（AI チャット・画像の自動判定）は Pro では標準で使える。
 *     セルフホストと無料プランでは、トークン持ち込み（自分の API キーを
 *     登録する機能）で有効になる。
 *   - 匿名ユーザー: AI 機能は使えない（AI チャット不可・画像の自動判定
 *     不可）。画像アップロードと MCP は利用可能。
 *
 * セルフホスト・課金未設定では XTX・申告書 PDF の生成と出力に制限はなく、
 * SaaS 課金有効時は有料プランゲート（planGateMiddleware / PLAN_GATED_TOOLS）で制御する。
 */
import { Db } from "./db";
import { currentUserIsAnonymous } from "./tenantContext";

/** 利用可否の一式。画面の出し分けと API のゲートが同じ判定を使う。 */
export interface AccessCapabilities {
  /** 画像（領収書・固定資産）のアップロード・保存・添付ができるか。全プラン可。 */
  imageUpload: boolean;
  /** AI 機能（AI チャット・画像の自動判定）が使えるか。 */
  agentChat: boolean;
}

/** 現在のテナントの capabilities。 */
export function baseCapabilities(): AccessCapabilities {
  const anonymous = currentUserIsAnonymous();
  return {
    imageUpload: true,
    agentChat: !anonymous,
  };
}

/** 現在のテナントの capabilities（非同期の呼び出し口。判定は baseCapabilities と同じ）。 */
export async function resolveCapabilities(_db: Db | null): Promise<AccessCapabilities> {
  return baseCapabilities();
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
