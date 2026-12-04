// 遅延読み込みする各画面は AppPage/appViews.ts から動的 import する。
// ここで静的 re-export するとエントリチャンクへ巻き込まれてコード分割が無効になるため、
// エントリポイント（main.tsx）から直接使う AppPage のみを公開する。
export * from "./AppPage";
