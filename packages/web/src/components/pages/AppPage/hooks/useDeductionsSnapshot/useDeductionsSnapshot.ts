import { DeductionState } from "@etax/shared";
import { useEffect, useState } from "react";
import { fetchDeductionState } from "@components/organisms/filing";

/**
 * useDeductionsSnapshot.ts — エージェントへ渡す控除入力の読み込み（AppPage 用フック）。
 *
 * エージェントへ送る控除入力は、サーバーから読み込めた年度のものだけにする
 * （読み込む前の値は空の入力で、保存済みの控除と取り違えるため）。
 * 対象年度の読み込みが済んでいなければ null を返す。
 */
export function useDeductionsSnapshot(
  authChecked: boolean,
  loginRequired: boolean,
  authUserId: number | null,
  year: number,
): { year: number; state: DeductionState } | null {
  const [snapshot, setSnapshot] = useState<{
    userId: number | null;
    year: number;
    state: DeductionState;
  } | null>(null);

  useEffect(() => {
    if (!authChecked || loginRequired) return;
    let cancelled = false;
    void fetchDeductionState(year).then((state) => {
      if (cancelled) return;
      setSnapshot(state !== null ? { userId: authUserId, year, state } : null);
    });
    return () => {
      cancelled = true;
    };
  }, [authChecked, loginRequired, authUserId, year]);

  if (!snapshot || snapshot.userId !== authUserId || snapshot.year !== year) return null;
  return { year: snapshot.year, state: snapshot.state };
}
