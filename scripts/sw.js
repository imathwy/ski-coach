/* 离线缓存。版本号和文件清单由 scripts/build.mjs 写入。中文、英文各有一份，缓存各存各的，名字不能一样 */
const NAME = '__NAME__';
const CACHE = NAME + '-__VERSION__';
/** 教练的声音单独存，换版本时不清：刚更新完就上山，照样有得念 */
const VOICE = NAME + '-voice';
const BASE = '__BASE__';
/** 两种语言共用的静态图放在这里 */
const POSTERS = '__ROOT__posters/';
/** 英文版在中文版的目录下面，自己有一份离线脚本，中文版的不管它。英文版里这一项是空的 */
const OTHER = '__OTHER__';
const mine = (path) => path.startsWith(BASE) && !(OTHER && `${path}/`.startsWith(OTHER));
const SHELL = BASE + '__SHELL__';
const FILES = __FILES__;
const BLANK = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="750"/>';
/** 用来停掉还没下完的图和声音：手上有东西没下完，浏览器就不让新版本接手 */
let halt = new AbortController();
/** 新旧两版之间传话。不能用 postMessage：它会叫醒睡着的旧版，又要等 30 秒才换得过去。Safari 15.4 才有频道，更早的没法停，只能等 */
const peers = self.BroadcastChannel && new self.BroadcastChannel(NAME);
if (peers)
  peers.onmessage = () => {
    halt.abort();
    halt = new AbortController();
  };

self.addEventListener('install', (e) => {
  // 绕过 HTTP 缓存，避免拿到旧文件
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(BASE + f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((k) => k.startsWith(NAME + '-') && k !== CACHE && k !== VOICE);
      await Promise.all(old.map((k) => caches.delete(k)));
      const open = old.length ? await self.clients.matchAll({ type: 'window', includeUncontrolled: true }) : [];
      await self.clients.claim();
      void reopen(open); // 不等它：激活没完成以前，页面的请求都要排队
    })(),
  );
});

/**
 * 别的标签页可能还开着旧版。页面自己会换过来，1.2.0 和更早的不会，就替它们重新打开，不然它们一保存，新版记的进度就没了。
 * 这里只知道标签页最初打开的地址。带上 ?again，新页面会自己回到原来那一屏（src/main.tsx）
 */
async function reopen(open) {
  await new Promise((done) => setTimeout(done, 1500));
  const still = new Set((await self.clients.matchAll({ type: 'window' })).map((c) => c.id));
  for (const c of open) {
    if (!still.has(c.id) || !mine(new URL(c.url).pathname)) continue;
    await c.navigate(c.url.split(/[?#]/)[0] + '?again').catch(() => {});
    c.postMessage(''); // 浏览器会留着换下来的旧页面，按“返回”就原样拿出来。收到过消息的，它就不留了
  }
}

self.addEventListener('message', (e) => {
  if (e.data !== 'skip') return;
  peers?.postMessage('');
  self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  const poster = url.pathname.startsWith(POSTERS);
  if (request.method !== 'GET' || url.origin !== location.origin || !(poster || mine(url.pathname))) return;
  // 换了域名，页面要搬过去（src/offline.ts）：放它去网上，那边会把它转到新地址
  if (request.mode === 'navigate' && url.search === '?moved') return;
  // 打开页面：直接用缓存里的外壳，缆车上没信号也能开
  if (request.mode === 'navigate' && !/\.[a-z0-9]+$/i.test(url.pathname)) {
    e.respondWith(caches.match(SHELL).then((r) => r ?? fetch(request)));
    return;
  }
  // 其他文件：缓存里有就用，没有就下载并存起来（主要是练习的静态图和教练的声音）
  const voice = url.pathname.startsWith(BASE + 'voice/');
  const store = async (copy) => {
    const c = await caches.open(voice ? VOICE : CACHE);
    if (voice) await c.delete(request, { ignoreSearch: true }); // 同一个练习只留最新的一份
    await c.put(request, copy);
  };
  e.respondWith(
    // 声音的地址里带着版本，重新合成过的不能拿旧的顶
    caches.match(request, { ignoreSearch: !voice }).then(
      (hit) =>
        hit ??
        fetch(request, poster || voice ? { signal: halt.signal } : {})
          .then((res) => {
            if (res.ok && res.type === 'basic') e.waitUntil(store(res.clone()));
            return res;
          })
          .catch((err) => {
            // 断网时打开没看过的练习：静态图取不到，先给空白图，3D 画面马上会盖上来
            if (poster) return new Response(BLANK, { headers: { 'content-type': 'image/svg+xml' } });
            throw err;
          }),
    ),
  );
});
