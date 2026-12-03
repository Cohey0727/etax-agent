/**
 * freeeTrialBalanceRepository.ts — freee 試算表ファイル（所有者別）の読み込み（repositories）。
 *
 * REST（usecases/getFreeeTrialBalance）と MCP（services/mcp/mcpMetaTools）で
 * 読み込み・パース・スキーマ検証の経路を統一する。
 */
import { readFile } from "node:fs/promises";
import { ownerIdForWrite } from "../lib/tenantContext";
import {
  FreeeTrialBalanceResponse,
  FreeeTrialBalanceResponseSchema,
} from "../schemas/freee";
import { settingsFilePath } from "./settingsFiles";

export type ReadFreeeTrialBalanceResult =
  | { status: "ok"; data: FreeeTrialBalanceResponse }
  | { status: "not_found" }
  | { status: "invalid" };

/** 現在の所有者の freee 試算表ファイルを読み込み、スキーマで検証する。 */
export async function readFreeeTrialBalance(): Promise<ReadFreeeTrialBalanceResult> {
  let text: string;
  try {
    text = await readFile(
      settingsFilePath("freee-trial-balance.json", ownerIdForWrite()),
      "utf-8",
    );
  } catch {
    return { status: "not_found" };
  }
  let stored: unknown;
  try {
    stored = JSON.parse(text);
  } catch {
    return { status: "invalid" };
  }
  const parsed = FreeeTrialBalanceResponseSchema.safeParse(stored);
  if (!parsed.success) return { status: "invalid" };
  return { status: "ok", data: parsed.data };
}
