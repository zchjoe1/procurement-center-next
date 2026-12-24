// 采购中心 PWA Service Worker（2026-12-21）。
//
// 缓存名 = 基线名 + 构建 ID（CI 把 GIT_SHA 注入 __BUILD_ID__），
// 沿用老项目 ADR 003 的收口：不用手改版本号，部署换 SHA 就自动换 cache 名。
// ⛔ SW 脚本字节也必须随构建变化，否则浏览器不会重新 install，缓存名再新也没用。
// ⛔ 取不到版本/接口异常一律静默回退基线名 —— install 失败会让 SW 永不更新，更糟。
const BASE_CACHE = "pcn-web-v1";
const BUILD_ID = "__BUILD_ID__";
const SHA_RE = /^[0-9a-f]{7,40}$/i;
let CACHE_NAME = SHA_RE.test(BUILD_ID) ? `${BASE_CACHE}-${BUILD_ID}` : BASE_CACHE;

function resolveCacheName() {
  if (SHA_RE.test(BUILD_ID)) return Promise.resolve();
  return fetch("/api/health", { cache: "no-store" })
    .then((r) => (r && r.ok ? r.json() : null))
    .then((j) => {
      const v = j && typeof j.version === "string" ? j.version.trim() : "";
      if (SHA_RE.test(v)) CACHE_NAME = `${BASE_CACHE}-${v}`;
    })
    .catch(() => {
      /* 离线/接口异常：保持基线名，不阻断 install */
    });
}

// 预缓存只放 PWA 自身资产（公开、无用户数据）。构建产物走运行时 cache-first。
const PRECACHE = [
  "/manifest.webmanifest",
  "/icon-180.png",
  "/icon-180-dark.png",
  "/icon-192.png",
  "/icon-192-maskable.png",
  "/icon-192-dark.png",
  "/icon-512-maskable.png",
  "/icon-512.png",
  "/icon-512-dark.png",
  "/logo-clear.svg",
  "/logo-dark.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    resolveCacheName()
      .then(() => caches.open(CACHE_NAME))
      // 逐个容错：addAll 原子失败会让 install 失败、SW 永不更新。
      .then((cache) =>
        Promise.all(
          PRECACHE.map((url) =>
            cache.add(url).catch(() => {
              /* 单个静态资源缺失不影响安装 */
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("pcn-web-") && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

/** 静态资源：命中缓存直接回；未命中取网并落缓存。 */
async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res && res.ok && res.type === "basic") {
    const copy = res.clone();
    void caches
      .open(CACHE_NAME)
      .then((cache) => cache.put(request, copy))
      .catch(() => {});
  }
  return res;
}

/** 页面导航/脚本：网络优先，断网回缓存；只缓存允许缓存的响应（不碰 no-store）。 */
async function networkFirst(request) {
  try {
    const res = await fetch(request);
    const cc = (res.headers.get("cache-control") || "").toLowerCase();
    if (res && res.ok && res.type === "basic" && !cc.includes("no-store")) {
      const copy = res.clone();
      void caches
        .open(CACHE_NAME)
        .then((cache) => cache.put(request, copy))
        .catch(() => {});
    }
    return res;
  } catch (error) {
    const isHtml =
      request.mode === "navigate" ||
      (request.headers.get("accept") || "").includes("text/html");
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (isHtml) {
      return new Response(
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>离线</title><body style="font-family:system-ui;padding:24px;color:#333">当前离线，请检查网络后重试。</body>',
        { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
      );
    }
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // 接口（鉴权/数据）一律不拦、不缓存。
  if (url.pathname.startsWith("/api/")) return;
  // Next RSC / prefetch 请求带登录态与路由树，跳过缓存避免脏负载。
  if (
    request.headers.get("rsc") === "1" ||
    request.headers.get("next-router-prefetch") ||
    url.searchParams.has("_rsc")
  ) {
    return;
  }
  // 构建产物与 PWA 资产（文件名带 hash 或固定图标）：cache-first。
  if (
    url.pathname.startsWith("/_next/static/") ||
    PRECACHE.includes(url.pathname) ||
    /\.(?:png|jpg|jpeg|svg|ico|webmanifest|woff2?|css|js|mjs)$/.test(url.pathname)
  ) {
    event.respondWith(cacheFirst(request));
    return;
  }
  // 其余同源 GET（页面导航等）：network-first。
  if (request.mode === "navigate" || (request.headers.get("accept") || "").includes("text/html")) {
    event.respondWith(networkFirst(request));
  }
});
