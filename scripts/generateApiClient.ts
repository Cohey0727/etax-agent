/**
 * generateApiClient.ts — サーバーの OpenAPI 定義から API クライアントを生成する。
 *
 * 画面（web / native）が使う API の型と呼び出し関数は、すべてここで生成した
 * packages/api-client のものを使う（手書きしない）。
 *   bun run generate:api          生成し直す
 *   bun run generate:api --check  生成物が最新か確かめる（gate で使う。古ければ失敗）
 */
import { createClient } from "@hey-api/openapi-ts";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { app } from "../packages/server/src/app";

const repoRoot = join(dirname(import.meta.path), "..");
const packageDir = join(repoRoot, "packages/api-client");
const specPath = join(packageDir, "openapi.json");
const sourceDir = join(packageDir, "src");

/** サーバーのアプリから OpenAPI 定義を取り出す（サーバーは起動しない）。 */
async function fetchOpenApiDocument(): Promise<string> {
  const res = await app.fetch(new Request("http://localhost/openapi.json"));
  if (!res.ok) throw new Error(`OpenAPI 定義を取得できませんでした (${res.status})`);
  return `${JSON.stringify(await res.json(), null, 2)}\n`;
}

/** 定義と生成物を outDir に書き出し、リポジトリの整形をかける。 */
async function generate(spec: string, outDir: string): Promise<void> {
  const outSpec = join(outDir, "openapi.json");
  await Bun.write(outSpec, spec);
  await createClient({
    input: outSpec,
    output: join(outDir, "src"),
    plugins: ["@hey-api/client-fetch", "@hey-api/typescript", "@hey-api/sdk"],
    logs: { level: "silent" },
  });
  const fmt = Bun.spawn(["bun", "fmt", outDir], { cwd: repoRoot, stdout: "ignore" });
  if ((await fmt.exited) !== 0) throw new Error("生成物の整形に失敗しました");
}

/** ディレクトリ配下のファイルを相対パス→中身で読む。 */
async function readTree(dir: string): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    files.set(relative(dir, path), await readFile(path, "utf8"));
  }
  return files;
}

const spec = await fetchOpenApiDocument();
if (process.argv.includes("--check")) {
  // 整形の設定（printWidth 等）はリポジトリの中でしか効かず、node_modules 配下は
  // 整形の対象外のため、作業場所はパッケージの中に置き、終わったら消す。
  const tmp = await mkdtemp(join(packageDir, ".check-"));
  try {
    await generate(spec, tmp);
    const expected = await readTree(join(tmp, "src"));
    expected.set("../openapi.json", await readFile(join(tmp, "openapi.json"), "utf8"));
    const actual = await readTree(sourceDir);
    actual.set("../openapi.json", await readFile(specPath, "utf8").catch(() => ""));
    const stale = [...new Set([...expected.keys(), ...actual.keys()])].filter(
      (path) => expected.get(path) !== actual.get(path),
    );
    if (stale.length > 0) {
      console.error(`API クライアントが OpenAPI 定義と一致しません: ${stale.join(", ")}`);
      console.error("bun run generate:api で生成し直してください。");
      process.exit(1);
    }
    console.log("API クライアントは最新です");
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
} else {
  await rm(sourceDir, { recursive: true, force: true });
  await generate(spec, packageDir);
  console.log(`API クライアントを生成しました: ${relative(repoRoot, sourceDir)}`);
}
process.exit(0);
