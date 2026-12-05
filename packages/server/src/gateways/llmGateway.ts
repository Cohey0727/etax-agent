/**
 * llmGateway.ts — CSV マッピング・領収書抽出向けの LLM API 接続点（gateways）。
 * （対話エージェントのツール呼び出しループは agentModelGateway.ts を使う。）
 *
 * 接続先は AGENT_BASE_URL で差し替え可能な任意の OpenAI互換エンドポイント
 * （OpenRouter / OpenCode Zen 等）と Anthropic Messages API の2系統。
 * 差し替え先ごとの公式SDKは無い（OpenCode Zen には公式SDKも OpenAPI
 * スキーマも無い）ため fetch で呼び、応答エンベロープは本ファイル内の
 * zod スキーマで検証してから使う。
 *
 * 内部の会話形式は OpenAI スタイルに統一する:
 *   messages: [{role, content, tool_calls?, tool_call_id?, name?}, ...]
 *   tools   : OpenAI 形式 [{type:"function", function:{name, description, parameters}}]
 *
 * chat() の戻り値（正規化済み）:
 *   { content: string, toolCalls: [{id, name, arguments(dict)}] }
 *
 *   - openai スキーマ: POST {base_url}/chat/completions（OpenRouter / OpenCode 互換）
 *   - claude スキーマ: POST {base_url}/v1/messages（Anthropic Messages API）
 *                      tool_use / tool_result 形式へ相互変換する。
 *
 * 送信ヘッダーの注意（互換性要件）:
 *   - User-Agent は USER_AGENT を明示する（userAgent.ts）。
 *   - OpenCode Go は x-opencode-session ヘッダーが無いリクエストを拒否する
 *     （MissingSessionID）ため、OpenAI互換では常に送る。他のエンドポイントでは無視される。
 */
import { z } from "@hono/zod-openapi";
import { AgentConfig } from "../lib/config";
import { USER_AGENT } from "./userAgent";

/** LLM の応答を待つ上限時間。 */
const LLM_REQUEST_TIMEOUT_MS = 120_000;

/** LLM 呼び出しの失敗を表す例外。instanceof 判定のための慣用としてクラスで定義する。 */
export class LLMError extends Error {}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ChatImage {
  mimeType: string;
  /** Base64（data: プレフィックスなし）。 */
  dataBase64: string;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  /** user メッセージに添付する画像（領収書の読み取りなど）。 */
  images?: ChatImage[];
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  name?: string;
}

export interface ToolDef {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface ChatResult {
  content: string;
  toolCalls: ToolCall[];
}

export interface LLMClient {
  chat(messages: ChatMessage[], tools?: ToolDef[]): Promise<ChatResult>;
}

/** OpenAI互換 Chat Completions 応答のエンベロープ（使う部分だけを検証する）。 */
const openAiChatCompletionSchema = z.looseObject({
  choices: z.array(
    z.looseObject({
      message: z
        .looseObject({
          content: z.unknown().optional(),
          tool_calls: z.unknown().optional(),
        })
        .optional(),
    }),
  ),
});

/** Anthropic Messages 応答のエンベロープ（使う部分だけを検証する）。 */
const anthropicMessagesSchema = z.looseObject({
  content: z.array(
    z.looseObject({
      // type を欠くブロックは空文字として読み、後段の分岐で読み飛ばす
      type: z.string().catch(""),
      text: z.unknown().optional(),
      id: z.unknown().optional(),
      name: z.unknown().optional(),
      input: z.unknown().optional(),
    }),
  ),
});

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeToolArguments(raw: unknown): Record<string, unknown> {
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      return isPlainObject(parsed) ? parsed : { _raw: raw };
    } catch {
      return { _raw: raw };
    }
  }
  return isPlainObject(raw) ? raw : {};
}

function extractOpenAiContentText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) =>
      isPlainObject(part) && part["type"] === "text" && typeof part["text"] === "string"
        ? part["text"]
        : "",
    )
    .join("");
}

/** ログ・エラー文言用に URL からクエリ文字列と資格情報を除去する。 */
function sanitizeUrlForLog(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return rawUrl.split("?")[0] ?? rawUrl;
  }
}

/**
 * JSON を POST し、応答 JSON をオブジェクトとして返す。
 * 接続失敗・HTTPエラーは LLMError にする。
 */
async function httpPostJson(
  url: string,
  headers: Record<string, string>,
  payload: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const safeUrl = sanitizeUrlForLog(url);
  let resp: Response;
  try {
    resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": USER_AGENT, ...headers },
      body: JSON.stringify(payload),
      // 接続先は利用者が指定できるため、リダイレクトで内部アドレスへ
      // 誘導されないよう追わずに失敗にする。
      redirect: "error",
      signal: AbortSignal.timeout(LLM_REQUEST_TIMEOUT_MS),
    });
  } catch (e) {
    throw new LLMError(`接続失敗 ${safeUrl}: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!resp.ok) {
    // 上流のエラー本文にはプロンプトや利用者データのエコーが含まれ得るため、
    // ステータス・接続先・本文サイズだけを記録する。
    const body = await resp.text().catch(() => "");
    console.warn(`LLM 上流エラー HTTP ${resp.status} ${safeUrl} (body=${body.length}B)`);
    throw new LLMError(`HTTP ${resp.status} ${safeUrl}: 上流サービスがエラーを返しました`);
  }
  let parsed: unknown;
  try {
    parsed = await resp.json();
  } catch (e) {
    throw new LLMError(
      `応答の JSON 解析に失敗しました ${safeUrl}: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
  if (!isPlainObject(parsed)) {
    throw new LLMError(`応答形式が想定外です ${safeUrl}`);
  }
  return parsed;
}

// ---------------------------------------------------------------------------
// OpenAI 互換（OpenRouter / OpenCode 等）
// ---------------------------------------------------------------------------

class OpenAICompatibleLLM implements LLMClient {
  private sessionId = crypto.randomUUID();
  constructor(private config: AgentConfig) {}

  /** 1回の Chat Completions 呼び出しを行い、内部形式へ正規化して返す。 */
  async chat(messages: ChatMessage[], tools?: ToolDef[]): Promise<ChatResult> {
    const apiKey = this.config.requireKey();
    const payload: Record<string, unknown> = {
      model: this.config.model,
      messages: messages.map((m) => {
        const out: Record<string, unknown> = { role: m.role, content: m.content };
        if (m.images && m.images.length > 0) {
          // 画像つきメッセージは content をパート配列にする（OpenAI 形式）
          out["content"] = [
            { type: "text", text: m.content },
            ...m.images.map((image) => ({
              type: "image_url",
              image_url: { url: `data:${image.mimeType};base64,${image.dataBase64}` },
            })),
          ];
        }
        if (m.tool_calls) {
          out["tool_calls"] = m.tool_calls.map((tc) => ({
            id: tc.id,
            type: "function",
            function: { name: tc.name, arguments: JSON.stringify(tc.arguments) },
          }));
        }
        if (m.tool_call_id) out["tool_call_id"] = m.tool_call_id;
        if (m.name) out["name"] = m.name;
        return out;
      }),
    };
    if (tools) payload["tools"] = tools;
    const data = await httpPostJson(
      `${this.config.baseUrl}/chat/completions`,
      {
        Authorization: `Bearer ${apiKey}`,
        // OpenCode Go は x-opencode-session ヘッダ必須。他の互換先では無視される。
        "x-opencode-session": this.sessionId,
      },
      payload,
    );
    const envelope = openAiChatCompletionSchema.safeParse(data);
    const msg = envelope.success ? envelope.data.choices[0]?.message : undefined;
    if (!msg) {
      // 応答本文（利用者データを含み得る）はログにも残さない。
      console.warn(`LLM 応答形式が想定外です (keys=${Object.keys(data).join(",")})`);
      throw new LLMError("応答形式が想定外です");
    }
    const toolCalls: ToolCall[] = [];
    const rawCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
    for (const tc of rawCalls) {
      if (!isPlainObject(tc)) continue;
      const fn = isPlainObject(tc["function"]) ? tc["function"] : {};
      const args = normalizeToolArguments(fn["arguments"] ?? "{}");
      toolCalls.push({
        id: typeof tc["id"] === "string" ? tc["id"] : "",
        name: typeof fn["name"] === "string" ? fn["name"] : "",
        arguments: args,
      });
    }
    return { content: extractOpenAiContentText(msg.content), toolCalls };
  }
}

// ---------------------------------------------------------------------------
// Anthropic Messages API
// ---------------------------------------------------------------------------

class ClaudeLLM implements LLMClient {
  private static ANTHROPIC_VERSION = "2023-06-01";
  constructor(private config: AgentConfig) {}

  /** 内部形式 → Anthropic 形式への変換 */
  private convert(messages: ChatMessage[], tools?: ToolDef[]) {
    const systemParts: string[] = [];
    const conv: Array<Record<string, unknown>> = [];
    for (const m of messages) {
      if (m.role === "system") {
        if (m.content) systemParts.push(m.content);
      } else if (m.role === "user") {
        if (m.images && m.images.length > 0) {
          conv.push({
            role: "user",
            content: [
              ...m.images.map((image) => ({
                type: "image",
                source: { type: "base64", media_type: image.mimeType, data: image.dataBase64 },
              })),
              { type: "text", text: m.content },
            ],
          });
        } else {
          conv.push({ role: "user", content: m.content });
        }
      } else if (m.role === "assistant") {
        const blocks: Array<Record<string, unknown>> = [];
        if (m.content) blocks.push({ type: "text", text: m.content });
        for (const tc of m.tool_calls ?? []) {
          blocks.push({ type: "tool_use", id: tc.id, name: tc.name, input: tc.arguments ?? {} });
        }
        if (blocks.length > 0) conv.push({ role: "assistant", content: blocks });
      } else if (m.role === "tool") {
        const block = {
          type: "tool_result",
          tool_use_id: m.tool_call_id ?? "",
          content: m.content,
        };
        const prev = conv[conv.length - 1];
        // Anthropic Messages API は連続する user メッセージを拒否するため、
        // 連続する tool 結果は同一の user メッセージへまとめる。
        if (prev && prev["role"] === "user" && Array.isArray(prev["content"])) {
          (prev["content"] as Array<Record<string, unknown>>).push(block);
        } else {
          conv.push({ role: "user", content: [block] });
        }
      }
    }
    const anthropicTools = tools
      ? tools.map((t) => ({
          name: t.function.name,
          description: t.function.description ?? "",
          input_schema: t.function.parameters ?? { type: "object", properties: {} },
        }))
      : undefined;
    return { system: systemParts.join("\n\n"), conv, anthropicTools };
  }

  /** 1回の Messages 呼び出しを行い、内部形式へ正規化して返す。 */
  async chat(messages: ChatMessage[], tools?: ToolDef[]): Promise<ChatResult> {
    const apiKey = this.config.requireKey();
    const { system, conv, anthropicTools } = this.convert(messages, tools);
    const payload: Record<string, unknown> = {
      model: this.config.model,
      max_tokens: 4096,
      messages: conv,
    };
    if (system) payload["system"] = system;
    if (anthropicTools) payload["tools"] = anthropicTools;
    const baseWithoutV1 = this.config.baseUrl.replace(/\/v1\/?$/, "");
    const data = await httpPostJson(
      `${baseWithoutV1}/v1/messages`,
      { "x-api-key": apiKey, "anthropic-version": ClaudeLLM.ANTHROPIC_VERSION },
      payload,
    );
    const envelope = anthropicMessagesSchema.safeParse(data);
    if (!envelope.success) {
      console.warn(`LLM 応答形式が想定外です (keys=${Object.keys(data).join(",")})`);
      throw new LLMError("応答形式が想定外です");
    }
    const textParts: string[] = [];
    const toolCalls: ToolCall[] = [];
    for (const block of envelope.data.content) {
      if (block.type === "text") {
        textParts.push(typeof block.text === "string" ? block.text : "");
      } else if (block.type === "tool_use") {
        toolCalls.push({
          id: typeof block.id === "string" ? block.id : "",
          name: typeof block.name === "string" ? block.name : "",
          arguments: normalizeToolArguments(block.input),
        });
      }
    }
    return { content: textParts.join(""), toolCalls };
  }
}

/** 設定のスキーマに応じて LLM クライアントを作る（gateways の入口）。 */
export function createLlmClient(config: AgentConfig): LLMClient {
  if (config.schema === "claude") return new ClaudeLLM(config);
  return new OpenAICompatibleLLM(config);
}
