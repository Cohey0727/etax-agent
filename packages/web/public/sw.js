/**
 * sw.js — eTaxAgent のサービスワーカー。
 * 方針: 画面（ナビゲーション）はネットワーク優先で常に最新を取りに行き、
 * 静的アセットはキャッシュ優先＋裏で更新する。/api/ は一切キャッシュしない
 * （帳簿や判定などの業務データは常にサーバーの最新を正とする）。
 */
const CACHE_NAME = "etaxagent-v4";
const CORE_ASSETS = [
  "/",
  "/manifest.json",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
  "/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname === "/openapi.json" ||
    url.pathname === "/mcp" ||
    url.pathname.startsWith("/mcp/")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    // 画面はネットワーク優先。オフライン時のみキャッシュしたトップを返す。
    // トップとして控えるのはアプリの画面の正常な応答だけ（エラー応答や LP などの
    // 静的な HTML を控えると、オフラインで起動したときにアプリが出なくなる）。
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && !url.pathname.endsWith(".html")) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("/", copy));
          }
          return response;
        })
        .catch(() => caches.match("/")),
    );
    return;
  }

  // コンテンツハッシュ付きのビルド済みアセット（/assets/）は不変なのでキャッシュ優先（無駄な裏フェッチをしない）。
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
    return;
  }

  // その他の静的アセットはキャッシュ優先で返し、裏で最新に差し替える。
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached ?? network;
    }),
  );
});
