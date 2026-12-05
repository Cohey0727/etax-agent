import {
  applyCsvClassificationEdits,
  ledgerRowToTransaction,
  Transaction,
  transactionToLedgerInput,
} from "@etax/shared";
import { useEffect, useRef, useState } from "react";
import { AppView } from "@types";
import { fetchLedgerTransactions, updateLedgerTransaction } from "@utils/api";

/**
 * useLedgerSync.ts — 帳簿（DB）と画面の取引状態の同期（AppPage 用フック）。
 *
 * 起動時に帳簿を読み、保存済みの取引があればそれを正として表示する。
 * 認証の確認が終わるまでは取得しない。未ログインのまま初回取得すると
 * 401 で失敗し、ログイン後も読み直されず取引0件表示のままになるため、
 * ログイン状態（ユーザーID）が変わるたびに読み直す。
 */
export function useLedgerSync(options: {
  authChecked: boolean;
  authUserId: number | null;
  sample: Transaction[];
  setActiveView: (view: AppView) => void;
}) {
  const { authChecked, authUserId, sample, setActiveView } = options;
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [dataSource, setDataSource] = useState("帳簿");
  // 起動時の帳簿読み込みが終わるまではスケルトンを出す（サンプルデータは初期表示に使わない）。
  const [ledgerLoading, setLedgerLoading] = useState(true);
  // アカウント切替や後続の再取得より古い非同期応答が上書きしないための世代番号。
  const syncEpochRef = useRef(0);

  useEffect(() => {
    if (!authChecked) return;
    const epoch = ++syncEpochRef.current;
    let cancelled = false;
    void (async () => {
      const rows = await fetchLedgerTransactions();
      if (cancelled || epoch !== syncEpochRef.current) return;
      // 読めなかったとき（未ログイン・DB未接続）は空にする。ログイン切れのあとに別の
      // アカウントでログインしても、前のユーザーの取引を画面に残さない。
      setTransactions(rows ? rows.map(ledgerRowToTransaction) : []);
      setDataSource("帳簿");
      setLedgerLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [authChecked, authUserId]);

  /**
   * DB に保存されなかった CSV 取込（DB 未接続・保存失敗）の「ダッシュボードで使う」。
   * 帳簿へは書かず、画面の取引にだけ反映する（取込画面も「保存されていません」と出している）。
   */
  const handleUseImported = (imported: Transaction[]) => {
    setTransactions((current) => mergeImportedPreview(current, imported));
    setDataSource("取込CSV");
    setActiveView(AppView.Dashboard);
  };

  /**
   * 領収書から登録した取引（帳簿への保存は登録側で済んでいる）を画面へ加える。
   * 取込と違い、登録しても画面は遷移させない（その場で続けて撮影・登録できるようにする）。
   */
  const handleRegisterTransaction = (tx: Transaction) => {
    setTransactions((current) => [...current, tx]);
  };

  // CSV取込（DB保存済み）の「ダッシュボードで使う」専用経路。
  // 取込レスポンスの transactions は新規分のみ（最大500件）で年度の完全な
  // 集合ではないため、それで画面を置き換えると既存行が消え、続く年度置換で
  // DBからも消える。影響年度はサーバーの帳簿を正として
  // 読み直し、その年度の分だけ画面へ反映する。年度置換は行わない
  // （取込分はサーバーが保存済みで、置き換える必要がない）。
  const handleUseCsvImported = (imported: Transaction[]) => {
    setActiveView(AppView.Dashboard);
    const importedYears = [...new Set(imported.map((tx) => tx.year))];
    if (importedYears.length === 0) return;
    const epoch = ++syncEpochRef.current;
    void (async () => {
      const fetchedByYear = new Map<number, Transaction[]>();
      for (const importYear of importedYears) {
        const rows = await fetchLedgerTransactions(importYear);
        if (epoch !== syncEpochRef.current) return;
        if (!rows) continue;
        const edited = await applyCsvClassificationEdits(
          rows,
          imported.filter((tx) => tx.year === importYear),
          (row) =>
            updateLedgerTransaction(row.id, transactionToLedgerInput(ledgerRowToTransaction(row))),
        );
        if (epoch !== syncEpochRef.current) return;
        fetchedByYear.set(importYear, edited.map(ledgerRowToTransaction));
      }
      if (epoch !== syncEpochRef.current) return;
      setTransactions((current) => {
        const merged = current.filter((tx) => !importedYears.includes(tx.year));
        for (const importYear of importedYears) {
          const fetched = fetchedByYear.get(importYear);
          if (fetched) {
            merged.push(...fetched);
          } else {
            // 読み直せなかった年度はメモリ上の既存分＋取込分で保持する（消さない）
            merged.push(
              ...current.filter((tx) => tx.year === importYear),
              ...imported.filter((tx) => tx.year === importYear),
            );
          }
        }
        return merged;
      });
      if (fetchedByYear.size > 0) setDataSource("帳簿");
    })();
  };

  const handleSyncTransactions = (next: Transaction[]) => {
    syncEpochRef.current += 1;
    setTransactions(next);
    setDataSource("帳簿");
  };

  const handleLoadSample = () => {
    syncEpochRef.current += 1;
    setTransactions(sample);
    setDataSource("サンプルデータ");
  };

  /** エージェントが帳簿DBへ書き込んだ後に、帳簿の最新状態を読み直して反映する。 */
  const reloadTransactions = () => {
    const epoch = ++syncEpochRef.current;
    void (async () => {
      const rows = await fetchLedgerTransactions();
      if (!rows || epoch !== syncEpochRef.current) return;
      setTransactions(rows.map(ledgerRowToTransaction));
      setDataSource("帳簿");
    })();
  };

  return {
    transactions,
    dataSource,
    ledgerLoading,
    handleUseImported,
    handleRegisterTransaction,
    handleUseCsvImported,
    handleSyncTransactions,
    handleLoadSample,
    reloadTransactions,
  };
}

/**
 * 保存されなかった取込を画面の取引へ重ねる。取込に含まれる年度は取込分に差し替え、
 * それ以外の年度は残す（同じ CSV を取り込み直しても重ならない）。
 */
export function mergeImportedPreview(
  current: Transaction[],
  imported: Transaction[],
): Transaction[] {
  const importedYears = new Set(imported.map((tx) => tx.year));
  return [...current.filter((tx) => !importedYears.has(tx.year)), ...imported];
}
