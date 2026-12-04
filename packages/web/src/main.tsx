import React from "react";
import { createRoot } from "react-dom/client";
import { AppPage } from "@components/pages";
import "@configs/global.css";

// ネイティブシェル内ではセーフエリアをシェル側が確保するため、
// Web 側のセーフエリア加算を止める目印を付ける（AppTemplate の CSS が参照）。
if (window.eTaxNative) {
  document.documentElement.dataset.etaxNative = "true";
}

const el = document.getElementById("root");
if (!el) throw new Error("#root が見つかりません");
createRoot(el).render(
  <React.StrictMode>
    <AppPage />
  </React.StrictMode>,
);

// PWA: 本番ビルドでのみサービスワーカーを登録する（開発時はキャッシュが邪魔になるため）。
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // 登録に失敗してもアプリ自体は通常通り使える
    });
  });
}
