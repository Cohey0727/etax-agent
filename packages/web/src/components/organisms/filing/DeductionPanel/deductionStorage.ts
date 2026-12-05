/**
 * deductionStorage.ts — 申告入力（年度別の DeductionState）の保存と読み込み。
 *
 * 保存先はサーバーのDB（filing_inputs）のみ。読み込みはサーバーから
 * 取得し、保存は状態全体の置き換えをまとめて送る。
 * 保存値の形と検証は @etax/shared の filingInputs が持つ。
 */
import {
  DeductionPatch,
  DeductionState,
  applyDeductionPatch,
  freshDeductionState,
  parseDeductionState,
} from "@etax/shared";
import { fetchFilingInputs, saveFilingInputs } from "@utils/api";

/**
 * 対象年の申告入力をサーバーから読み込む。未保存なら空の入力を返す。
 * 取得に失敗した場合は null（保存済みの値を空で上書きしないよう、
 * 呼び出し側は編集・保存を止める）。
 */
export async function fetchDeductionState(year: number): Promise<DeductionState | null> {
  const remote = await fetchFilingInputs(year);
  if (remote.status === "failed") return null;
  if (remote.status === "empty") return freshDeductionState();
  return parseDeductionState(remote.value as Partial<DeductionState>);
}

/** まとめ保存を待っている年度ごとの状態。 */
/** 連続した編集を1回の保存にまとめる待ち時間。 */
const SERVER_SAVE_DEBOUNCE_MS = 400;

const pendingServerSaves = new Map<
  number,
  { timer: ReturnType<typeof setTimeout>; state: DeductionState }
>();

/** サーバーへの保存（失敗しても編集は続けられる。連続保存はまとめる）。 */
function saveDeductionStateToServer(year: number, state: DeductionState): void {
  const existing = pendingServerSaves.get(year);
  if (existing) clearTimeout(existing.timer);
  const timer = setTimeout(() => {
    pendingServerSaves.delete(year);
    void saveFilingInputs(year, state);
  }, SERVER_SAVE_DEBOUNCE_MS);
  pendingServerSaves.set(year, { timer, state });
}

/** まとめ保存を待っている分があれば、待たずにサーバーへ送る。 */
async function flushPendingServerSave(year: number): Promise<void> {
  const pending = pendingServerSaves.get(year);
  if (!pending) return;
  clearTimeout(pending.timer);
  pendingServerSaves.delete(year);
  await saveFilingInputs(year, pending.state);
}

/** ログアウト・アカウント切替時に未送信のデバウンス保存を破棄する（別アカウントへの誤送信防止）。 */
export function cancelPendingDeductionSaves(): void {
  for (const pending of pendingServerSaves.values()) {
    clearTimeout(pending.timer);
  }
  pendingServerSaves.clear();
}

export function saveDeductionState(year: number, state: DeductionState): void {
  saveDeductionStateToServer(year, state);
}

/**
 * エージェントの変更分を、サーバーの保存値に当てて保存する。保存は状態
 * 全体の置き換えなので、サーバーの値を元にする。画面の編集でまとめ保存を
 * 待っている分は、先に送ってから読む。読めない・保存できないときは false。
 */
export async function applyDeductionPatchToSaved(
  year: number,
  patch: DeductionPatch,
): Promise<boolean> {
  await flushPendingServerSave(year);
  const base = await fetchDeductionState(year);
  if (base === null) return false;
  const next = applyDeductionPatch(base, patch);
  return saveFilingInputs(year, next);
}
