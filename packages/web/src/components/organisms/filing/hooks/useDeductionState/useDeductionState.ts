import { DeductionState, freshDeductionState } from "@etax/shared";
import { useEffect, useState } from "react";
import { fetchDeductionState, saveDeductionState } from "../../DeductionPanel";

/** 申告入力を読み込めなかったときに出す文言。 */
export const DEDUCTION_STATE_LOAD_FAILED =
  "申告入力をサーバーから読み込めませんでした。読み込めるまで、ここでの変更は保存されません。";

export interface UseDeductionStateResult {
  /** 対象年の申告入力。サーバーから読み込むまでは空の入力。 */
  state: DeductionState;
  /** サーバーの値の読み込みが終わったか。終わるまでは変更を保存しない。 */
  hydrated: boolean;
  /** サーバーから読み込めなかったか。 */
  loadFailed: boolean;
  /** 一部を書き換えて、読み込み後なら保存する。 */
  update: (patch: Partial<DeductionState>) => void;
  /** 状態をまるごと差し替えて、読み込み後なら保存する。 */
  replace: (next: DeductionState) => void;
  /** 読み込みに失敗したあと、もう一度読み込む。 */
  retry: () => void;
}

/**
 * 年度別の申告入力（DeductionState）を読み書きするフック。年度ごとに
 * 作り直す（key={year}）前提で、year は変わらない。
 * サーバーの値を読み込むまでは保存しない。保存は状態全体の置き換え
 * なので、読み込む前（または読み込みに失敗した状態）で保存すると、
 * 保存済みの控除などを空で上書きしてしまうため。
 */
export const useDeductionState = (year: number): UseDeductionStateResult => {
  const [state, setState] = useState<DeductionState>(() => freshDeductionState());
  const [hydrated, setHydrated] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void fetchDeductionState(year).then((loaded) => {
      if (cancelled) return;
      if (loaded === null) {
        setLoadFailed(true);
        return;
      }
      setState(loaded);
      setHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, [year, loadAttempt]);

  const replace = (next: DeductionState) => {
    setState(next);
    if (hydrated) saveDeductionState(year, next);
  };

  return {
    state,
    hydrated,
    loadFailed,
    update: (patch) => replace({ ...state, ...patch }),
    replace,
    retry: () => {
      setLoadFailed(false);
      setLoadAttempt((n) => n + 1);
    },
  };
};
