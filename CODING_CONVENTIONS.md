# コーディング規約（フロントエンド）

`packages/web`（React 19 / TypeScript / Vite / Vanilla Extract / 状態ベース画面遷移）固有の規約。共通規約（`CODING_CONVENTIONS_COMMON.md`）と矛盾する場合は共通規約を正とする。

## 1. ディレクトリとコンポーネント構造

- **階層分類（基準はドメインの有無）**:
  - `atoms/`: ドメインを含まない最小 UI 部品（`Button`・`Input`・`Row`・`Col`・`Table` 等）
  - `molecules/`: ドメインを含まない複合 UI 部品（`Modal`・`Drawer`・`Tabs` 等。API 呼び出し禁止）
  - `organisms/<domain>/`: ドメイン機能を持つ複合部品（API 呼び出し可。ドメイン直下に `index.ts` を置く）
  - `templates/`: 画面全体の骨格（`AppTemplate` 等）
  - `pages/`: 画面単位（`AppPage/appViews.ts` で遅延読み込み）
- **hooks の扱い**: ツリー上で動く hooks もコンポーネントと同じ規則（階層・大きさ・フォルダ構成）に従う。
- **1 フォルダ 1 コンポーネント**: `Name/Name.tsx`（named export）・`Name.css.ts`（default export）・`Name.utils.ts`（専用純粋関数のみ）・`index.ts`（`export * from "./Name"`）。外部からは必ずフォルダ経由で import する（ESLint 強制。共有ユーティリティは `src/utils/`）。
- **ファイル内順序**: 型定義（`interface {Name}Props`）→ 定数 → コンポーネント本体 → helper 関数。
- **大きさ**: **300 行を超えるコンポーネントは禁止**（ESLint `max-lines` 強制）。関心事ごとに分割する。

## 2. コンポーネント設計・Props

- **命名**: 挙動を表す `PascalCase`。衝突回避名（`Row2`・`Item`）禁止。画面/organism 専用の部品にはドメイン名を付け、汎用名は `atoms`/`molecules` のみ。
- **標準部品の再利用**: まず `atoms`/`molecules` を使い、不足は `variant`/`size` 等の props 拡張で補う。2 画面目で共通化が必要になったら昇格させる。
- **Props 設計**: `interface` で HTML 属性を継承し、自身の描画を取り消す props（`hidden`・`noframes`・枠無し `Card` 等）は禁止。表示有無やカード包囲は呼び出し元が制御する。
- **`forwardRef` 禁止**: React 19 では `ref` を通常の props として受け取る。

## 3. state と副作用

- **props・他 state への追随書き換え禁止**: state はイベントハンドラで更新し、派生値は描画中に計算する。`useEffect` での同期書き換えや、前回値を state に複製して描画中に比較する回避策は禁止。
- **イベント props 禁止**: `{ nonce, value }` のような一度きりの指示 props を子へ渡さない（DOM 制御のみ `useImperativeHandle` 可）。
- **描画中の `ref.current` 読み書き禁止**: 描画に使う値は state にする。
- **lint の指摘は設計で直す**: `react-hooks/*` 違反を除外コメントや小手先の回避で消さない。

## 4. 画面・分岐・型

- **画面規約**: `templates` で包み、画面直下に重複する `h1` タイトルを置かない。読込中は `LoadingCircle` を使う。値が `0` / `null` でも置き場所を消さず `0` / `—` を表示する。表の行からは対象画面へ辿れるようにする。
- **モーダル**: `window.alert` / `window.confirm` は禁止し、`Modal` molecule を使う。
- **列挙可能な分岐はトップレベル写像で書く**: union / enum による分岐は `if`/`&&` 羅列を避け、モジュールトップレベルの対応表（`as const satisfies Record<Key, ...>`、JSX でなくコンポーネント参照）にまとめる。レンダー中で表を組み立てず、同一キーの表を複数に割らない。判別共用体で枝ごとに型が異なる場合のみ `switch` + `never` を使う。
- **Context の肥大化禁止**: 画面のローカル state やハンドラを 1 つの Context に詰め込まない。渡すのは識別子と共通の少数項目に留める。
- **API は生成クライアントだけで呼ぶ**: API の呼び出しと型は、サーバーの OpenAPI から生成した `@etax/api-client`（`bun run generate:api`）だけを使う。パス・リクエスト・応答の型を手書きしない。`src/types/Api.ts` は生成型に画面での呼び名を付けるだけにする（画面のフォームが全項目を送る入力型は生成型から `Required` 等で導く）。API のパスの文字列リテラルは ESLint で禁止している。

## 5. レイアウト・スタイリング

- **レイアウト**: フレックス配置は生の `display: flex` ではなく `Row` / `Col` と `gap` を使う（兄弟要素への `margin` 禁止）。
- **Vanilla Extract**: 1 ファイル 1 `styles` オブジェクトにまとめて `export default styles`（`keyframes` は外に定義）。複数クラス結合は `clsx` を使う（テンプレートリテラル結合禁止）。
- **レスポンシブ**: モバイルファースト（`min-width`）で記述し、ブレークポイントは `@configs` の `mediaquery` を使う（直書き禁止）。DOM 構造やデータ取得が変わる切替は `useMediaQuery` で非表示側を描画しない（CSS `display: none` で隠さない）。
