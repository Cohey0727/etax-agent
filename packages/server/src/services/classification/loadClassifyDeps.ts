/**
 * loadClassifyDeps.ts — 科目判定の依存の組み立て（services/classification）。
 *
 * 現在のテナントの学習履歴・判定モデルの接続設定・手編集のプロンプトと
 * 正規表現ルールから、classifyAccount に渡す依存を作る。科目判定の REST・
 * 領収書の解析・MCP・エージェントで共有する。一括判定では1回だけ作って全件に使う。
 */
import { createSystemOneClient } from "../../gateways/systemOneGateway";
import {
  getJevPromptOverride,
  getRegexRulesOverride,
  getSystemOneOverrides,
  loadSystemOneConfig,
} from "../../lib/config";
import { assertSafeUserBaseUrl, UnsafeUrlError } from "../../lib/ssrfGuard";
import { loadClassificationHistory } from "../../repositories/classificationHistoryRepository";
import { ClassifyAccountDeps } from "./classifyAccount";

/** 現在の設定で科目判定の依存を組み立てる。 */
export async function loadClassifyDeps(): Promise<ClassifyAccountDeps> {
  // ユーザー指定の接続先 URL は実行時にも SSRF 再検証を行う（保存後の DNS 変更対策）。
  // 検証に失敗した場合は SystemOne を無効化し、ルール判定へフォールバックする。
  let systemOneAllowed = true;
  const customBaseUrl = getSystemOneOverrides().baseUrl?.trim();
  if (customBaseUrl) {
    try {
      await assertSafeUserBaseUrl(customBaseUrl);
    } catch (e) {
      if (e instanceof UnsafeUrlError) {
        console.warn(
          `[classify] 保存済み SystemOne URL が安全基準を満たさないため無効化します: ${e.message}`,
        );
        systemOneAllowed = false;
      } else {
        throw e;
      }
    }
  }
  return {
    history: await loadClassificationHistory(),
    systemOne: systemOneAllowed ? createSystemOneClient(loadSystemOneConfig()) : null,
    jevPromptOverride: getJevPromptOverride(),
    regexRulesOverride: getRegexRulesOverride(),
  };
}
