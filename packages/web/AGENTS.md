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

- API クライアントは `src/utils/api.ts` に集約する。
- API のワイヤ型は `src/types/Api.ts` を供給口とする。ワイヤ型は
  OpenAPI から生成するのが設計の正であり、手書き型への移行状態は
  `docs/gaps.md` の G2 にある。供給口以外の場所にワイヤ型を新設しない。
- 計算の正本は持たない。表示用の整形はよいが、税額等の計算を
  画面側で再実装しない（計算は `packages/shared` と API が正）。

## 表示

- 初期表示にサンプル／モックデータを出さない。読み込み中は
  実際のレイアウトに忠実なスケルトンを出す。
- 入力欄のプレースホルダー等に、利用者本人の実値を出さない。
