/**
 * totpVerification.ts — TOTP コードの検証と受理記録（services/auth）。
 * コードを検証し、受け入れた時間カウンタを記録する。前回受け入れた
 * カウンタ以前のコード（一度通ったコード）は通さない。
 */
import { Db } from "../../lib/db";
import { matchTotpCounter } from "../../lib/totp";
import { acceptTotpCounter } from "../../repositories/userRepository";

export async function consumeTotpCode(
  db: Db,
  userId: number,
  secret: string | null,
  code: string,
): Promise<boolean> {
  if (!secret) return false;
  const counter = matchTotpCounter(secret, code);
  return counter !== null && (await acceptTotpCounter(db, userId, counter));
}
