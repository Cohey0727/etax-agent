# packages/web — Web 画面

全体ルールはルートの `AGENTS.md` にもある。本ファイルは web 固有のルール。
詳細なコーディング規約は `CODING_CONVENTIONS.md`、デザインの正は
`packages/web/DESIGN.md` と theme。

## コンポーネント

- Atomic Design で配置する：atoms / molecules はドメインを持たず、
  organisms / pages がドメインを持つ。1 コンポーネント 1 フォルダとし、
  フォルダの `index.ts` からのみ import する。
- named export のみ（スタイルファイルの export は規約の定めに従う）。
- コンポーネントは 300 行以内。props から state へ同期しない
  （set-state-in-effect をしない）。分岐の列挙はトップレベルの
  マッピング表で書く。
- レイアウトは Row / Col と gap で組み、兄弟間の margin で調整しない。

## API との接続

- API の呼び出しと型は、OpenAPI から生成した `@etax/api-client` だけを
  使う（パス・リクエスト・応答の型を手書きしない）。呼び出しは
  `src/utils/api/` に集約し、生成関数の結果の取り出しと画面向けの流れ
  （署名付き URL のアップロード・ファイル保存）だけを書く。
- `src/types/Api.ts` は生成型に画面での呼び名を付けるだけの供給口とする。
- サーバーの API を変えたら `bun run generate:api` で生成し直す（gate が
  生成物の古さを検出する）。
- 計算の正本は持たない。表示用の整形はよいが、税額等の計算を
  画面側で再実装しない（計算は `packages/shared` と API が正）。

## 表示

- 初期表示にサンプル／モックデータを出さない。読み込み中は
  スケルトンを出さず、LoadingState（そろばんのアニメーション）で示す。
- 入力欄のプレースホルダー等に、利用者本人の実値を出さない。
