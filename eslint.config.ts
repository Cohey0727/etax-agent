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

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      // ネイティブシェルは別ツールチェーン（対象外）
      "packages/native/**",
      "packages/native-android/**",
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
      // 規約: any 禁止（必要な場合は unknown）。段階導入のため当面 warn
      "@typescript-eslint/no-explicit-any": "warn",
      // 規約: 型のみの import でも `import type` を使わない
      "@typescript-eslint/consistent-type-imports": [
        "warn",
        { prefer: "no-type-imports" },
      ],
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
      // 段階導入: 既存コードの是正は専用の変更で行う（docs/gaps.md）
      "preserve-caught-error": "warn",
      "no-useless-assignment": "warn",
      // Props 型を interface で拡張するのがこのリポジトリの型パターン
      "@typescript-eslint/no-empty-object-type": "off",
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
      // 段階導入: state 同期・不変性の既存違反は専用の変更で是正する
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/immutability": "warn",
      // JSX ランタイムが自動のため不要
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",
    },
  },
);
