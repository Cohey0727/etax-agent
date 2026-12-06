/**
 * Auth.ts — ログイン画面まわりの型。
 */

/** ログイン画面の表示モード。パスワード／登録／TOTP／マジックリンク／再設定／送信完了の各状態。 */
export type LoginMode =
  | "login"
  | "register"
  | "totp"
  | "magic"
  | "magicSent"
  | "verifySent"
  | "forgot"
  | "forgotSent"
  | "reset";
