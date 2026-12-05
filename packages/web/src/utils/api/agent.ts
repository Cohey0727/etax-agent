/**
 * agent.ts — CSV 取込・対話エージェント・科目判定の API 呼び出し。
 */
import * as sdk from "@etax/api-client";
import { Transaction } from "@etax/shared";
import {
  AccountClassification,
  AgentChatResponse,
  AgentConnectionConfig,
  ChatAttachmentUpload,
  ChatMessage,
  CsvMapping,
  ImportCsvResponse,
} from "@types";
import { fileToBase64 } from "../file";
import { ApiError, dataOf, errorMessageOf, succeeded } from "./apiResult";

/** CSV取込の結果。列マッピングの指定が必要な場合は、その指定に必要な情報が返る。 */
export type ImportCsvOutcome =
  | { status: "imported"; result: ImportCsvResponse }
  | { status: "mappingRequired"; headers: string[]; sampleRows: string[][] };

/**
 * CSVファイルを取り込む。バイト列を Base64 で送るため Shift_JIS でも
 * そのまま扱える（デコードはサーバー側）。mapping を渡すと、その列
 * マッピングで取り込む（画面での手動指定）。マッピングが無くサーバー側の
 * 自動判定も使えない場合は、422 で headers が返り mappingRequired になる。
 */
export async function importCsvFile(file: File, mapping?: CsvMapping): Promise<ImportCsvOutcome> {
  const { data, error, response } = await sdk.importCsv({
    body: {
      filename: file.name,
      contentBase64: await fileToBase64(file),
      ...(mapping ? { mapping } : {}),
    },
  });
  const status = response?.status ?? 0;
  if (response?.ok && data) return { status: "imported", result: data };
  if (status === 422 && error && "headers" in error) {
    return { status: "mappingRequired", headers: error.headers, sampleRows: error.sampleRows };
  }
  throw new ApiError(status, errorMessageOf(error) ?? "入力内容を確認してください");
}

export async function agentChat(
  messages: ChatMessage[],
  transactions: Transaction[],
  connection?: AgentConnectionConfig,
  deductions?: { year: number; state: unknown },
  attachments?: ChatAttachmentUpload[],
  signal?: AbortSignal,
): Promise<AgentChatResponse> {
  // 設定画面の外部接続は、入っている項目だけを上書きとして送る（空はサーバー設定）。
  const agentConfig = {
    ...(connection?.baseUrl.trim() ? { baseUrl: connection.baseUrl.trim() } : {}),
    ...(connection?.model.trim() ? { model: connection.model.trim() } : {}),
    ...(connection?.apiKey.trim() ? { apiKey: connection.apiKey.trim() } : {}),
  };
  return dataOf(
    sdk.runAgentChat({
      body: {
        // ツール実行ログは会話履歴として送らない（表示専用）。
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        transactions,
        ...(deductions ? { deductions } : {}),
        ...(attachments && attachments.length > 0 ? { attachments } : {}),
        ...(Object.keys(agentConfig).length > 0 ? { agentConfig } : {}),
      },
      signal,
    }),
  );
}

/** 勘定科目をまとめて判定する（カード明細の行など）。 */
export async function classifyAccountsBatch(
  descriptions: string[],
): Promise<AccountClassification[]> {
  const data = await dataOf(
    sdk.classifyAccountsBatch({
      body: { items: descriptions.map((description) => ({ description })) },
    }),
  );
  return data.results;
}

/** 確定した科目を学習履歴に記録する（生成ルールとプロンプトの材料になる）。 */
export async function recordClassificationFeedback(
  description: string,
  account: string,
): Promise<void> {
  await succeeded(sdk.recordClassificationFeedback({ body: { description, account } }));
}
