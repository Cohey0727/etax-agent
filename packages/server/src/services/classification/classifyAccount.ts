/**
 * classifyAccount.ts — 勘定科目の判定（services/classification）。
 *
 * 判定の優先順位:
 *   1. 正規表現ルール: 学習履歴から自動生成したルール（generateRules）。
 *      設定画面で手編集されたルール（regexRulesOverride）があればそちらを
 *      実効ルールとして使う。決定的に当たるため、引っ掛かれば自動で対応する。
 *   2. SystemOne: 正規表現で決められないものを、判定モデルAPI
 *      （/v1/systemone）に choice 質問として投げ、科目ごとの確率分布を
 *      得る。その際、生成ルールと確定例を文章化したプロンプト
 *      （generateRules の jevPrompt）を判定プロンプトに組み込む。
 *      設定画面で手編集されたプロンプト（jevPromptOverride）があれば、
 *      自動生成よりそちらを優先する。接続できない/未設定なら静かに次へ落ちる。
 *   3. キーワードルール: shared の categoryRules による決定的な推定。
 *   4. どれにも当たらなければ「未分類」。
 *
 * 学習履歴は生成ルールとプロンプトの材料としてだけ使い、直接照合はしない。
 * 依存（履歴・SystemOneクライアント）は引数で受け取る（規約: services は
 * 依存を引数で受ける純粋な業務関数として書く）。
 */
import { accountCriteria, normalizeSearchText, suggestCategory } from "@etax/shared";
import { SystemOneClient } from "../../gateways/systemOneGateway";
import { ClassificationHistoryRecord } from "../../repositories/classificationHistoryRepository";
import { RegexRule, generateRules, matchGeneratedRule } from "./generateRules";

export type ClassificationSource = "generated" | "systemone" | "rules" | "none";

/** 一括判定で1回に受け付ける摘要の最大件数（1件ごとに判定モデルへ問い合わせるため）。 */
export const MAX_CLASSIFY_BATCH_ITEMS = 200;

export interface AccountCandidate {
  account: string;
  probability: number;
}

export interface AccountClassification {
  account: string;
  /** 0..1 の確信度。ルール判定など確率が無い場合は null。 */
  confidence: number | null;
  source: ClassificationSource;
  /** 候補（確率の降順、最大5件）。 */
  candidates: AccountCandidate[];
}

export interface ClassifyAccountDeps {
  history: ClassificationHistoryRecord[];
  systemOne: SystemOneClient | null;
  /** 判定モデルへ渡す state の前に付ける文脈（例: 「三井住友銀行・出金」）。 */
  stateHint?: string;
  /** 設定画面で手編集された jev 用プロンプト。非空なら自動生成より優先する。 */
  jevPromptOverride?: string;
  /**
   * 設定画面で手編集された正規表現ルール。null でない場合は自動生成の
   * 代わりにこれが実効ルールになる（空配列ならルールなし）。
   */
  regexRulesOverride?: readonly RegexRule[] | null;
}

/**
 * 店舗らしい摘要か（店名・業態のキーワードで判定する）。
 * 判定モデルは店舗名を地代家賃に寄せる偏りがあり、プロンプトの注意書き
 * だけでは止めきれないため、決定的な歯止めとして使う。
 */
const storeLikeKeys: readonly string[] = [
  "セブン-イレブン",
  "セブンイレブン",
  "ローソン",
  "ファミリーマート",
  "ミニストップ",
  "デイリーヤマザキ",
  "ハローズ",
  "イオン",
  "ゆめタウン",
  "エブリイ",
  "ユーホー",
  "ザグザグ",
  "ダイレックス",
  "ウエルシア",
  "サンドラッグ",
  "ドラッグ",
  "ドン・キホーテ",
  "ダイソー",
  "ユニクロ",
  "アウトレット",
  "デパート",
  "ショッピング",
  "マート",
  "ストア",
  "マクドナルド",
  "スターバックス",
  "ガスト",
  "一蘭",
  "居酒屋",
  "焼肉",
  "レストラン",
  "食堂",
  "カフェ",
  "珈琲",
  "コーヒー",
  "寿司",
  "すし",
  "ラーメン",
  "うどん",
  "そば",
  "パスタ",
  "ピザ",
  "バーガー",
  "ドーナツ",
];

/** 照合用に正規化した店舗キーワード（半角カタカナ等を吸収する）。 */
const storeLikeKeysNormalized: readonly string[] = storeLikeKeys.map((k) => normalizeSearchText(k));

export function isStoreLikeDescription(description: string): boolean {
  // 銀行明細の半角カタカナ（例: ｾﾌﾞﾝ-ｲﾚﾌﾞﾝ）を正規化してから照合する。
  // 生文字列の includes では半角表記が素通りしてしまう。
  const normalized = normalizeSearchText(description);
  return storeLikeKeysNormalized.some((k) => normalized.includes(k));
}

/**
 * 判定結果の補正: 店舗名を「地代家賃」にするのは科目としてあり得ない
 * （地代家賃は不動産の賃借料だけ）ため、店舗らしい摘要で地代家賃に
 * なった場合は雑費に寄せる。
 */
export function guardStoreRent(account: string, description: string): string {
  if (account === "地代家賃" && isStoreLikeDescription(description)) return "雑費";
  return account;
}

/** SystemOne へ渡す摘要テキストの最大文字数。 */
const MAX_STATE_DESCRIPTION_LENGTH = 500;

/** 一括判定で SystemOne を打ち切る連続失敗回数（サーキットブレーカー）。 */
const MAX_CONSECUTIVE_SYSTEMONE_FAILURES = 2;

const allowedAccountNames: ReadonlySet<string> = new Set(
  accountCriteria.map((item) => item.account),
);

/** 1件の摘要について勘定科目を判定する。 */
export async function classifyAccount(
  description: string,
  deps: ClassifyAccountDeps,
  options?: {
    signal?: AbortSignal;
    onSystemOneError?: () => void;
    onSystemOneSuccess?: () => void;
  },
): Promise<AccountClassification> {
  // 学習履歴から適用ルールを自動生成する（正規表現ルール＋jev用プロンプト）。
  // 履歴が変われば生成結果も変わるため、判定のたびに作り直す。
  // 履歴そのものを直接照合はしない（材料としてだけ使う）。
  const generated = generateRules(deps.history);
  // 手編集ルールがあれば自動生成より優先する（空配列なら正規表現は使わない）。
  const effectiveRules = deps.regexRulesOverride ?? generated.regexRules;
  const ruleHit = matchGeneratedRule(description, effectiveRules);
  if (ruleHit) {
    return {
      account: ruleHit.category,
      confidence: null,
      source: "generated",
      candidates: [],
    };
  }
  if (deps.systemOne && !options?.signal?.aborted) {
    try {
      const clipped = description.slice(0, MAX_STATE_DESCRIPTION_LENGTH);
      const state = deps.stateHint ? `【${deps.stateHint}】${clipped}` : clipped;
      // 手編集されたプロンプトがあれば、自動生成よりそちらを優先する。
      const jevPrompt = deps.jevPromptOverride?.trim()
        ? deps.jevPromptOverride
        : generated.jevPrompt;
      const judgement = await deps.systemOne.judgeAccount(
        state,
        accountCriteria,
        jevPrompt || undefined,
        options?.signal,
      );
      options?.onSystemOneSuccess?.();
      const candidates = Object.entries(judgement.probabilities)
        .filter(
          ([account, probability]) =>
            allowedAccountNames.has(account) &&
            Number.isFinite(probability) &&
            probability >= 0 &&
            probability <= 1,
        )
        .map(([account, probability]) => ({ account, probability }))
        .sort((a, b) => b.probability - a.probability)
        .slice(0, 5);
      const top = candidates[0];
      if (top) {
        const chosen =
          judgement.top && allowedAccountNames.has(judgement.top) ? judgement.top : top.account;
        const confidence =
          judgement.probabilities[chosen] !== undefined &&
          Number.isFinite(judgement.probabilities[chosen])
            ? judgement.probabilities[chosen]
            : top.probability;
        return {
          account: guardStoreRent(chosen, description),
          confidence,
          source: "systemone",
          candidates,
        };
      }
    } catch (e) {
      options?.onSystemOneError?.();
      // SystemOne に繋がらない環境ではキーワードルールへフォールバックする。
      // ただし理由はサーバーログに残す（無言だと設定ミスに気づけないため）。
      console.warn(
        `[classify] SystemOne判定に失敗しフォールバックします: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }
  const ruled = suggestCategory(description);
  if (ruled) {
    return { account: ruled, confidence: null, source: "rules", candidates: [] };
  }
  return { account: "未分類", confidence: null, source: "none", candidates: [] };
}

/** バッチ判定で SystemOne へ並列に投げる最大同時実行数。 */
const CLASSIFY_BATCH_CONCURRENCY = 4;

/**
 * 複数摘要を一括判定する（REST / MCP 共用）。
 * - 正規化済み摘要でバッチ内重複排除し、同じ店舗名の重複問い合わせを避ける。
 * - 一意な摘要は上限付きで並列実行し、待ち時間を抑える。
 * - SystemOne が連続失敗した場合はサーキットブレーカーで残りをルール判定へ即座に切り替える。
 */
export async function classifyAccountsBatch(
  descriptions: readonly string[],
  deps: ClassifyAccountDeps,
  signal?: AbortSignal,
): Promise<AccountClassification[]> {
  let consecutiveFailures = 0;
  const activeDeps: ClassifyAccountDeps = { ...deps };
  const uniqueKeys: { key: string; description: string }[] = [];
  const keyOrder: string[] = [];
  const seen = new Set<string>();
  for (const description of descriptions) {
    const key = normalizeSearchText(description);
    keyOrder.push(key);
    if (!seen.has(key)) {
      seen.add(key);
      uniqueKeys.push({ key, description });
    }
  }
  const cache = new Map<string, AccountClassification>();
  let cursor = 0;
  let systemOneVerified = false;
  const runOne = async (current: { key: string; description: string }): Promise<void> => {
    const result = await classifyAccount(current.description, activeDeps, {
      signal,
      onSystemOneSuccess: () => {
        consecutiveFailures = 0;
        systemOneVerified = true;
      },
      onSystemOneError: () => {
        consecutiveFailures += 1;
        if (consecutiveFailures >= MAX_CONSECUTIVE_SYSTEMONE_FAILURES) {
          activeDeps.systemOne = null;
        }
      },
    });
    cache.set(current.key, result);
  };

  // SystemOne の疎通が確認できるまでは逐次実行し、障害時に並列リクエストで
  // サーキットブレーカーのしきい値を超過して呼び出すのを防ぐ。
  while (
    cursor < uniqueKeys.length &&
    activeDeps.systemOne !== null &&
    !systemOneVerified &&
    !signal?.aborted
  ) {
    const current = uniqueKeys[cursor++];
    if (!current) break;
    await runOne(current);
  }

  if (cursor < uniqueKeys.length) {
    const remaining = uniqueKeys.length - cursor;
    const workerCount =
      activeDeps.systemOne !== null && !signal?.aborted
        ? Math.min(CLASSIFY_BATCH_CONCURRENCY, remaining)
        : 1;
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (cursor < uniqueKeys.length) {
          const current = uniqueKeys[cursor++];
          if (!current) break;
          await runOne(current);
        }
      }),
    );
  }
  return keyOrder.map(
    (key) =>
      cache.get(key) ?? { account: "未分類", confidence: null, source: "none", candidates: [] },
  );
}
