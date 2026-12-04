/**
 * testEnv.ts — テスト間の環境変数・一時ディレクトリの分離ヘルパー。
 *
 * bun test は複数テストファイルを同一プロセスで実行するため、process.env の
 * 上書きと mkdtemp で作った一時ディレクトリを確実に元へ戻す。
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** 指定した環境変数の現在値を記録し、未設定だった項目は delete で戻す復元関数を返す。 */
export function captureEnv(keys: readonly string[]): () => void {
  const saved = new Map<string, string | undefined>(keys.map((key) => [key, process.env[key]]));
  return () => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

/** 一時ディレクトリを作成し、再帰削除する後処理関数と組にして返す。 */
export function createTempDir(prefix: string): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  return {
    dir,
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}
