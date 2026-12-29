/* 离线缓存。版本号和文件清单由 scripts/build.mjs 写入 */
const CACHE = 'yitang-__VERSION__';
const BASE = '__BASE__';
const SHELL = BASE + 'shell.html';
const FILES = __FILES__;
const BLANK = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="750"/>';

self.addEventListener('install', (e) => {
  // 绕过 HTTP 缓存，避免拿到旧文件
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(BASE + f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith('yitang-') && k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'skip') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(BASE)) return;
  // 打开页面：直接用缓存里的外壳，缆车上没信号也能开
  if (request.mode === 'navigate' && !/\.[a-z0-9]+$/i.test(url.pathname)) {
    e.respondWith(caches.match(SHELL).then((r) => r ?? fetch(request)));
    return;
  }
  // 其他文件：缓存里有就用，没有就下载并存起来（主要是练习的静态图）
  e.respondWith(
    caches.match(request, { ignoreSearch: true }).then(
      (hit) =>
        hit ??
        fetch(request)
          .then((res) => {
            if (res.ok && res.type === 'basic') {
              const copy = res.clone();
              e.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)));
            }
            return res;
          })
          .catch((err) => {
            // 断网时打开没看过的练习：静态图取不到，先给空白图，3D 画面马上会盖上来
            if (url.pathname.startsWith(BASE + 'posters/')) return new Response(BLANK, { headers: { 'content-type': 'image/svg+xml' } });
            throw err;
          }),
    ),
  );
});
