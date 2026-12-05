/**
 * gate.ts — ローカルゲート。CI（.github/workflows/ci.yml）と同一内容を
 * 単一コマンド `bun run gate` で実行する。
 *
 * 判定は各ステップの exit code で行い、1 つでも失敗すればゲート全体を
 * 失敗にする。部分実行（lint だけ等）はゲートの代替にならない。
 */
import { dirname, join } from "node:path";

type GateStep = {
  /** 表示名 */
  name: string;
  /** 実行コマンド（Bun のみで構成する） */
  command: string[];
};

const gateSteps: GateStep[] = [
  { name: "format (bun fmt --check)", command: ["bun", "fmt", "--check"] },
  { name: "lint (eslint)", command: ["bun", "x", "eslint", "."] },
  { name: "api client (generate:api --check)", command: ["bun", "run", "generate:api", "--check"] },
  { name: "typecheck (bun check)", command: ["bun", "run", "typecheck"] },
  { name: "build (web)", command: ["bun", "run", "build"] },
  { name: "test (bun test)", command: ["bun", "run", "test"] },
];

const repoRoot = join(dirname(import.meta.path), "..");

type StepResult = { name: string; exitCode: number };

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
  results.push({ name: step.name, exitCode });
}

console.log("\n=== gate summary ===");
for (const result of results) {
  const status = result.exitCode === 0 ? "ok" : "FAILED";
  console.log(`${result.name}: ${status} (exit ${result.exitCode})`);
}

const failed = results.some((result) => result.exitCode !== 0);
console.log(failed ? "\ngate: FAILED" : "\ngate: PASSED");
process.exit(failed ? 1 : 0);
