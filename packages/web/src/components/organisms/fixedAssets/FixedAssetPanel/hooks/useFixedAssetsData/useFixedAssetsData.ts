import { validateFixedAssetInput } from "@etax/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  DepreciationSummary,
  FixedAssetImageRecord,
  FixedAssetInput,
  FixedAssetRecord,
} from "@types";
import {
  createFixedAsset,
  deleteFixedAsset,
  deleteFixedAssetImage,
  fetchDepreciationSummary,
  fetchFixedAssetImages,
  fetchFixedAssets,
  updateFixedAsset,
  uploadFixedAssetImage,
} from "@utils/api";

export type LoadStatus = "loading" | "ready" | "unavailable";

/** 画像一覧を同時に取得する資産数の上限。 */
const MAX_IMAGE_FETCH_CONCURRENCY = 4;

/** 台帳とその年度のサマリを読む。台帳を読めなければ null。 */
async function fetchLedger(
  year: number,
): Promise<{ assets: FixedAssetRecord[]; summary: DepreciationSummary | null } | null> {
  const [assets, summary] = await Promise.all([fetchFixedAssets(), fetchDepreciationSummary(year)]);
  return assets ? { assets, summary } : null;
}

/**
 * useFixedAssetsData.ts — 固定資産台帳の読み込みと CRUD・画像の管理。
 * 台帳（DB）が正。サマリは対象年度ごとにサーバー集計を取り直す。
 * 画像の一覧は一覧のサムネイルにも使うので、資産ごとに1回だけ取得する。
 */
export function useFixedAssetsData(year: number) {
  // 読み込み状態とエラーは、どの年度に対するものかと組で持つ。年度を切り替えたら
  // 新しい結果が届くまで読み込み中として扱い、前の年度のエラーは出さない。
  const [loaded, setLoaded] = useState<{ year: number; status: LoadStatus } | null>(null);
  const status: LoadStatus = loaded?.year === year ? loaded.status : "loading";
  const [assets, setAssets] = useState<FixedAssetRecord[]>([]);
  const [summary, setSummary] = useState<DepreciationSummary | null>(null);
  const [errorEntry, setErrorEntry] = useState<{ year: number; message: string } | null>(null);
  const error = errorEntry?.year === year ? errorEntry.message : null;
  const setError = useCallback(
    (message: string | null) => setErrorEntry(message === null ? null : { year, message }),
    [year],
  );
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [images, setImages] = useState<Record<number, FixedAssetImageRecord[]>>({});
  const [imagesBusy, setImagesBusy] = useState(false);
  const [deleteArmedId, setDeleteArmedId] = useState<number | null>(null);

  // 最後に出した読み込みの番号。年度を切り替えた後に前の年度の応答が届いても反映しない。
  const latestReloadRef = useRef(0);
  // 画像一覧を取得済み・取得中の資産。
  const imagesRequestedRef = useRef(new Set<number>());

  const loadImagesOnce = useCallback(
    (list: readonly FixedAssetRecord[]) => {
      const queue = list.filter((asset) => !imagesRequestedRef.current.has(asset.id));
      if (queue.length === 0) return;
      for (const asset of queue) imagesRequestedRef.current.add(asset.id);
      // 同時取得数を制限し、大量の資産で API 接続や状態更新が一斉に輻輳するのを防ぐ。
      const concurrency = Math.min(MAX_IMAGE_FETCH_CONCURRENCY, queue.length);
      let cursor = 0;
      const batchUpdates: Record<number, FixedAssetImageRecord[]> = {};
      void Promise.all(
        Array.from({ length: concurrency }, async () => {
          while (cursor < queue.length) {
            const asset = queue[cursor++];
            if (!asset) break;
            try {
              batchUpdates[asset.id] = await fetchFixedAssetImages(asset.id);
            } catch (e: unknown) {
              imagesRequestedRef.current.delete(asset.id);
              setError(e instanceof Error ? e.message : "画像の取得に失敗しました");
            }
          }
        }),
      ).then(() => {
        if (Object.keys(batchUpdates).length > 0) {
          setImages((prev) => ({ ...prev, ...batchUpdates }));
        }
      });
    },
    [setError],
  );

  /** 読み込んだ台帳を反映する。後から出した読み込みがあれば何もしない。 */
  const applyLedger = useCallback(
    (request: number, ledger: Awaited<ReturnType<typeof fetchLedger>>) => {
      if (request !== latestReloadRef.current) return;
      if (!ledger) {
        setLoaded({ year, status: "unavailable" });
        return;
      }
      setAssets(ledger.assets);
      setSummary(ledger.summary);
      setSelectedId((prev) =>
        prev !== null && ledger.assets.some((asset) => asset.id === prev)
          ? prev
          : (ledger.assets[0]?.id ?? null),
      );
      loadImagesOnce(ledger.assets);
      setLoaded({ year, status: "ready" });
    },
    [year, loadImagesOnce],
  );

  /** 台帳とサマリを読み直す。 */
  const reload = async () => {
    const request = ++latestReloadRef.current;
    applyLedger(request, await fetchLedger(year));
  };

  useEffect(() => {
    const request = ++latestReloadRef.current;
    void fetchLedger(year).then((ledger) => applyLedger(request, ledger));
  }, [year, applyLedger]);

  const select = (assetId: number) => {
    setSelectedId(assetId);
    setDeleteArmedId(null);
  };

  const handleCreate = async (input: FixedAssetInput): Promise<boolean> => {
    const problem = validateFixedAssetInput(input);
    if (problem) {
      setError(problem);
      return false;
    }
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      const created = await createFixedAsset(input);
      await reload();
      setSelectedId(created.id);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "登録に失敗しました");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleUpdate = async (id: number, input: FixedAssetInput): Promise<boolean> => {
    const problem = validateFixedAssetInput(input);
    if (problem) {
      setError(problem);
      return false;
    }
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      await updateFixedAsset(id, input);
      await reload();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "更新に失敗しました");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (asset: FixedAssetRecord) => {
    if (deleteArmedId !== asset.id) {
      setDeleteArmedId(asset.id);
      return;
    }
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await deleteFixedAsset(asset.id);
      imagesRequestedRef.current.delete(asset.id);
      setImages((prev) => {
        const next = { ...prev };
        delete next[asset.id];
        return next;
      });
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "削除に失敗しました");
    } finally {
      setBusy(false);
      setDeleteArmedId(null);
    }
  };

  const handleUploadImages = async (assetId: number, files: File[]) => {
    if (files.length === 0 || imagesBusy) return;
    setImagesBusy(true);
    setError(null);
    const uploaded: FixedAssetImageRecord[] = [];
    try {
      for (const file of files) {
        uploaded.push(await uploadFixedAssetImage(assetId, file));
      }
      setImages((prev) => ({
        ...prev,
        [assetId]: [...(prev[assetId] ?? []), ...uploaded],
      }));
    } catch (e) {
      if (uploaded.length > 0) {
        setImages((prev) => ({
          ...prev,
          [assetId]: [...(prev[assetId] ?? []), ...uploaded],
        }));
      }
      setError(e instanceof Error ? e.message : "画像のアップロードに失敗しました");
    } finally {
      setImagesBusy(false);
    }
  };

  const handleDeleteImage = async (assetId: number, fileId: string) => {
    if (imagesBusy) return;
    setImagesBusy(true);
    setError(null);
    try {
      await deleteFixedAssetImage(assetId, fileId);
      setImages((prev) => ({
        ...prev,
        [assetId]: (prev[assetId] ?? []).filter((image) => image.file_id !== fileId),
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "画像の削除に失敗しました");
    } finally {
      setImagesBusy(false);
    }
  };

  return {
    status,
    assets,
    summary,
    error,
    setError,
    busy,
    selectedId,
    images,
    imagesBusy,
    deleteArmedId,
    select,
    handleCreate,
    handleUpdate,
    handleDelete,
    handleUploadImages,
    handleDeleteImage,
  };
}
