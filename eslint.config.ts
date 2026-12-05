/**
 * eslint.config.ts — リポジトリ共有の ESLint flat config（正本）。
 *
 * 規約（CODING_CONVENTIONS.md / CODING_CONVENTIONS_BACKEND.md）のうち
 * 機械判定できるものをここで強制する。段階導入中のルールは warn とし、
 * error 化の条件は規約側の「段階導入」節と docs/gaps.md に記録する。
 * 設定ファイル自体も TypeScript で書き、Bun で実行する（リポジトリ原則）。
 */
import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

/**
 * ローカルルール（プラグインを増やさずに機械化する規約）。
 * - no-default-export: named export 原則（共通規約）。例外形態
 *   （routes の `export default app`、サーバー入口、スタイル）は
 *   下の対象外ブロックで表現する。
 * - no-year-literal-branch: 年度パラメータは parameters[year] で引き、
 *   年度リテラルとの比較で分岐しない（shared / server の計算まわり）。
 */
const localPlugin = {
  rules: {
    "no-default-export": {
      meta: { type: "suggestion", schema: [] },
      create(context: { report: (descriptor: { node: object; message: string }) => void }) {
        return {
          ExportDefaultDeclaration(node: object) {
            context.report({
              node,
              message:
                "default export は禁止です（named export を使用。例外は共通規約の定める 3 形態のみ）。",
            });
          },
        };
      },
    },
    "no-year-literal-branch": {
      meta: { type: "problem", schema: [] },
      create(context: { report: (descriptor: { node: object; message: string }) => void }) {
        const isYearLiteral = (node: { type?: string; value?: unknown }): boolean =>
          node?.type === "Literal" &&
          typeof node.value === "number" &&
          node.value >= 1900 &&
          node.value <= 2100;
        const isYearRef = (node: {
          type?: string;
          name?: string;
          property?: { type?: string; name?: string };
        }): boolean =>
          (node?.type === "Identifier" && /year/i.test(node.name ?? "")) ||
          (node?.type === "MemberExpression" &&
            node.property?.type === "Identifier" &&
            /year/i.test(node.property?.name ?? ""));
        const yearBranchMessage =
          "年度リテラルとの比較で分岐しないでください（年度パラメータは parameters[year] で引く）。";
        return {
          BinaryExpression(node: { operator: string; left: object; right: object }) {
            if (!["===", "!==", "==", "!="].includes(node.operator)) return;
            const left = node.left as { type?: string; value?: unknown; name?: string };
            const right = node.right as { type?: string; value?: unknown; name?: string };
            if (
              (isYearLiteral(left) && isYearRef(right)) ||
              (isYearLiteral(right) && isYearRef(left))
            ) {
              context.report({ node, message: yearBranchMessage });
            }
          },
          SwitchStatement(node: { discriminant: object; cases: Array<{ test: object | null }> }) {
            if (!isYearRef(node.discriminant as { type?: string; name?: string })) return;
            for (const c of node.cases) {
              if (c.test && isYearLiteral(c.test as { type?: string; value?: unknown })) {
                context.report({ node: c, message: yearBranchMessage });
              }
            }
          },
          CallExpression(node: {
            callee: {
              type?: string;
              object?: { type?: string; elements?: Array<object | null> };
              property?: { type?: string; name?: string };
            };
            arguments: object[];
          }) {
            if (
              node.callee?.type !== "MemberExpression" ||
              node.callee.property?.type !== "Identifier" ||
              node.callee.property.name !== "includes" ||
              node.callee.object?.type !== "ArrayExpression" ||
              node.arguments.length !== 1
            ) {
              return;
            }
            const hasYearLit = (node.callee.object.elements ?? []).some(
              (el) => el !== null && isYearLiteral(el as { type?: string; value?: unknown }),
            );
            if (hasYearLit && isYearRef(node.arguments[0] as { type?: string; name?: string })) {
              context.report({ node, message: yearBranchMessage });
            }
          },
        };
      },
    },
  },
};

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      // ネイティブシェルは別ツールチェーン（対象外）
      "packages/native/**",
      "packages/native-android/**",
      // OpenAPI からの生成物（scripts/generateApiClient.ts が作る）
      "packages/api-client/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      globals: { ...globals.node, Bun: "readonly" },
    },
    rules: {
      // 規約: any 禁止（必要な場合は unknown）
      "@typescript-eslint/no-explicit-any": "error",
      // 規約: 型のみの import でも `import type` を使わない
      "@typescript-eslint/consistent-type-imports": ["error", { prefer: "no-type-imports" }],
      // `_` 始まりは「意図的に使わない」印（分割代入の残り受け等）
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      // 全角スペースは日本語テキスト処理では意味のあるデータ
      // （正規表現・文字列・コメント内は対象外とし、コード位置のみ検出）
      "no-irregular-whitespace": [
        "error",
        {
          skipStrings: true,
          skipComments: true,
          skipRegExps: true,
          skipTemplates: true,
        },
      ],
      "preserve-caught-error": "error",
      "no-useless-assignment": "error",
      // 言語安全ルール（Google TS Style Guide / TigerStyle 由来の機械化項目）
      eqeqeq: ["error", "always"],
      "no-eval": "error",
      "no-new-func": "error",
      "no-implied-eval": "error",
      "no-throw-literal": "error",
      radix: "error",
      "array-callback-return": "error",
      "no-promise-executor-return": "error",
      "no-self-compare": "error",
      "no-unreachable-loop": "error",
      "default-case-last": "error",
      // Props 型を interface で拡張するのがこのリポジトリの型パターン
      "@typescript-eslint/no-empty-object-type": "off",
    },
  },
  {
    // 型情報付き安全ルール（typescript-eslint strictTypeChecked の主要項目）
    files: [
      "packages/shared/src/**/*.{ts,tsx}",
      "packages/server/src/**/*.{ts,tsx}",
      "packages/web/src/**/*.{ts,tsx}",
      "packages/cli/src/**/*.{ts,tsx}",
      "packages/ocr/src/**/*.{ts,tsx}",
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "no-throw-literal": "off",
      "no-implied-eval": "off",
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": [
        "error",
        { checksVoidReturn: { attributes: false } },
      ],
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/only-throw-error": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/no-implied-eval": "error",
      "@typescript-eslint/no-for-in-array": "error",
      "@typescript-eslint/prefer-promise-reject-errors": "error",
    },
  },
  {
    // 規約: コンポーネントは 300 行以内（FE 規約）。機械化済み。
    files: ["packages/web/src/components/**/*.tsx"],
    rules: {
      "max-lines": ["error", { max: 300, skipBlankLines: false, skipComments: false }],
    },
  },
  {
    // 規約: コンポーネントはフォルダ経由（index.ts）でのみ import する。
    // パスの形で内部ファイルへの直接 import を禁止する：エイリアスは
    // 「層／グループ／フォルダ」より深いパスと「層／フォルダ／ファイル」の
    // 形、相対パスはコンポーネントフォルダ（PascalCase）内部への到達。
    // グループフォルダ（小文字）経由のフォルダ import は対象外。
    // ※ regex は caseSensitive を付けないと大小無視で照合される。
    files: ["packages/web/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^@components/[^/]+/[^/]+/[^/]+/.+",
              caseSensitive: true,
              message:
                "コンポーネント内部ファイルへの直接 import は禁止です（フォルダの index.ts 経由で import する）。",
            },
            {
              regex: "^@components/[^/]+/[A-Z][^/]*/[^/]+$",
              caseSensitive: true,
              message:
                "コンポーネント内部ファイルへの直接 import は禁止です（フォルダの index.ts 経由で import する）。",
            },
            {
              regex: "^\\.\\.(/\\.\\.)*/[A-Z][^/]*/.+",
              caseSensitive: true,
              message:
                "コンポーネント内部ファイルへの直接 import は禁止です（フォルダの index.ts 経由で import する）。",
            },
          ],
        },
      ],
    },
  },
  {
    // 規約: API は OpenAPI から生成したクライアント（@etax/api-client）で呼ぶ。
    // 画面に API のパスを手書きしない。例外は client.buildUrl の url（生成した
    // 型の url リテラルと一致しないと型エラーになる）だけ。
    files: ["packages/web/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: ":not(Property[key.name='url']) > Literal[value=/^\\/api\\//]",
          message: "API のパスを手書きせず、@etax/api-client の生成関数で呼んでください。",
        },
        {
          selector: "TemplateElement[value.raw=/^\\/api\\//]",
          message: "API のパスを手書きせず、@etax/api-client の生成関数で呼んでください。",
        },
      ],
    },
  },
  {
    // 規約: 年度リテラル分岐の禁止（計算まわり）
    files: ["packages/shared/src/**/*.ts", "packages/server/src/**/*.ts"],
    plugins: { local: localPlugin },
    rules: {
      "local/no-year-literal-branch": "error",
    },
  },
  {
    // 規約: default export 禁止（共通規約）。例外は次のブロックで外す。
    files: [
      "packages/shared/src/**/*.{ts,tsx}",
      "packages/server/src/**/*.{ts,tsx}",
      "packages/web/src/**/*.{ts,tsx}",
      "packages/cli/src/**/*.{ts,tsx}",
      "packages/ocr/src/**/*.{ts,tsx}",
      "scripts/**/*.ts",
    ],
    plugins: { local: localPlugin },
    rules: {
      "local/no-default-export": "error",
    },
  },
  {
    // default export の例外形態（共通規約）: routes の app 合成、
    // サーバー入口の Bun 起動形式、スタイルファイル（FE 規約の定め）。
    files: [
      "packages/server/src/routes/**/*.ts",
      "packages/server/src/index.ts",
      "packages/web/src/**/*.css.ts",
    ],
    plugins: { local: localPlugin },
    rules: {
      "local/no-default-export": "off",
    },
  },
  {
    // Service Worker（静的アセットとして配信されるスクリプト）
    files: ["packages/web/public/**/*.js"],
    languageOptions: {
      globals: { ...globals.serviceworker, ...globals.browser },
    },
  },
  {
    files: ["packages/web/src/**/*.{ts,tsx}"],
    languageOptions: {
      globals: { ...globals.browser },
    },
    plugins: {
      react,
      "react-hooks": reactHooks,
    },
    settings: {
      react: { version: "detect" },
    },
    rules: {
      ...react.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      "react-hooks/set-state-in-effect": "error",
      "react-hooks/immutability": "error",
      // JSX ランタイムが自動のため不要
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",
    },
  },
);
