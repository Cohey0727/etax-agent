/**
 * gate.ts — ローカルゲート。CI（.github/workflows/ci.yml）と同一内容を
 * 単一コマンド `bun run gate` で実行する。
 *
 * 判定は各ステップの exit code で行う。部分実行（lint だけ等）は
 * ゲートの代替にならない。段階導入中のステップ（fatal: false）は
 * 失敗を警告として報告するが、ゲート全体の成否には影響しない。
 * 段階導入の状態は CODING_CONVENTIONS*.md と docs/gaps.md に記録する。
 */
import { dirname, join } from "node:path";

type GateStep = {
  /** 表示名 */
  name: string;
  /** 実行コマンド（Bun のみで構成する） */
  command: string[];
  /** true なら失敗でゲート全体を失敗にする */
  fatal: boolean;
};

const gateSteps: GateStep[] = [
  {
    name: "format (bun fmt --check)",
    command: ["bun", "fmt", "--check"],
    // 段階導入中: 既存コード全体の整形は専用の変更で行う
    fatal: false,
  },
  {
    name: "lint (eslint)",
    command: ["bun", "x", "eslint", "."],
    fatal: true,
  },
  {
    name: "typecheck (bun check)",
    command: ["bun", "run", "typecheck"],
    fatal: true,
  },
  {
    name: "build (web)",
    command: ["bun", "run", "build"],
    fatal: true,
  },
  {
    name: "test (bun test)",
    command: ["bun", "run", "test"],
    fatal: true,
  },
];

const repoRoot = join(dirname(import.meta.path), "..");

type StepResult = { name: string; exitCode: number; fatal: boolean };

const results: StepResult[] = [];
for (const step of gateSteps) {
  console.log(`\n=== gate: ${step.name} ===`);
  const proc = Bun.spawn(step.command, {
    cwd: repoRoot,
    stdout: "inherit",
    stderr: "inherit",
    stdin: "inherit",
  });
  const exitCode = await proc.exited;
  results.push({ name: step.name, exitCode, fatal: step.fatal });
}

console.log("\n=== gate summary ===");
for (const result of results) {
  const status = result.exitCode === 0 ? "ok" : result.fatal ? "FAILED" : "warning (段階導入中)";
  console.log(`${result.name}: ${status} (exit ${result.exitCode})`);
}

const failed = results.some((result) => result.fatal && result.exitCode !== 0);
console.log(failed ? "\ngate: FAILED" : "\ngate: PASSED");
process.exit(failed ? 1 : 0);
