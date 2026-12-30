/** 离线脚本放进假的环境里跑，专看网卡住的时候。真浏览器里的流程在 tests/e2e/conditions.test.mjs */
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';

type Handler = (e: object) => void;
const ORIGIN = 'https://example.com';
const sw = readFileSync('scripts/sw.js', 'utf8').replace('__FILES__', '[]').replaceAll('__ROOT__', '/ski-coach/');
/** 中文版的在最外层，英文版的在下面的 en/ 里 */
const ZH = sw.replace('__NAME__', 'yitang').replace('__BASE__', '/ski-coach/').replace('__OTHER__', '/ski-coach/en/');
const EN = sw.replace('__NAME__', 'turns').replace('__BASE__', '/ski-coach/en/').replace('__OTHER__', '');

/** 开着的频道。发消息的那一个自己收不到 */
class Channel {
  static all: Channel[] = [];
  onmessage?: () => void;
  constructor() {
    Channel.all.push(this);
  }
  postMessage() {
    for (const c of Channel.all) if (c !== this) c.onmessage?.();
  }
}

/** 装上离线脚本，缓存是空的，网一直卡着：started = 图下到一半才卡住；channel = 浏览器有没有频道 */
function worker({ started = false, channel = true, src = ZH } = {}) {
  const on: Record<string, Handler> = {};
  const caches = {
    match: vi.fn(async (_: Request, __: CacheQueryOptions) => undefined),
    open: async () => ({ put: async (_: Request, res: Response) => void (await res.arrayBuffer()), delete: async () => true }),
    keys: async () => ['yitang-0', 'yitang-voice', 'yitang-__VERSION__', 'turns-0', 'turns-voice', 'turns-__VERSION__', '别的网站'],
    delete: vi.fn(async (_: string) => true),
  };
  const fetch = async (_: Request, o: RequestInit = {}) => {
    const stopped = new Promise<never>((_, no) => o.signal?.addEventListener('abort', () => no(new Error('停了'))));
    if (!started) return stopped;
    const body = new ReadableStream({ start: (c) => void stopped.catch((e) => c.error(e)) });
    return Object.defineProperty(new Response(body), 'type', { value: 'basic' });
  };
  const clients = { claim: async () => {}, matchAll: async () => [] };
  const self = { clients, addEventListener: (name: string, f: Handler) => (on[name] = f), skipWaiting: vi.fn(), ...(channel ? { BroadcastChannel: Channel } : {}) };
  new Function('self', 'caches', 'fetch', 'location', src)(self, caches, fetch, { origin: ORIGIN });
  /** 页面要一个文件，或者打开一页（open）：给页面的回答，还有没做完的事 */
  const ask = (path: string, open = false) => {
    let answer!: Promise<Response>;
    const work: Promise<unknown>[] = [];
    const url = `${ORIGIN}/ski-coach/${path}`;
    on.fetch({ request: open ? { url, method: 'GET', mode: 'navigate' } : new Request(url), respondWith: (p: Promise<Response>) => (answer = p), waitUntil: (p: Promise<unknown>) => work.push(p) });
    return { answer, work };
  };
  const activate = () => new Promise((done) => on.activate({ waitUntil: done }));
  return { ask, self, caches, activate, skip: () => on.message({ data: 'skip' }) };
}

/** 等一小会儿，看这件事完了没有 */
const settled = (p: Promise<unknown>) => Promise.race([p.then(() => true, () => true), new Promise((done) => setTimeout(done, 50, false))]);

// 手上有东西没下完，浏览器就不让新版本接手，点了“更新”半天没动静
it('要换新版本了：旧版还没来的图不等了，先给空白图', async () => {
  const [old, next] = [worker(), worker()];
  const { answer } = old.ask('posters/cradle.webp');
  expect(await settled(answer), '平时网慢，要一直等').toBe(false);
  next.skip();
  expect(next.self.skipWaiting).toHaveBeenCalled();
  expect(await settled(answer)).toBe(true);
  expect((await answer).headers.get('content-type')).toBe('image/svg+xml');
  // 只停手上的。之后再要的图照常下载
  expect(await settled(old.ask('posters/stork.webp').answer)).toBe(false);
});

it('要换新版本了：下到一半的图也停掉，存缓存的那一头跟着停', async () => {
  const [old, next] = [worker({ started: true }), worker()];
  const { answer, work } = old.ask('posters/cradle.webp');
  await answer;
  expect(work).toHaveLength(1);
  expect(await settled(work[0])).toBe(false);
  next.skip();
  expect(await settled(work[0])).toBe(true);
});

it('要换新版本了：教练的声音也不等了，让页面自己换别的办法念', async () => {
  const [old, next] = [worker(), worker()];
  const { answer } = old.ask('voice/f/stork.mp3?12345678');
  expect(await settled(answer)).toBe(false);
  next.skip();
  await expect(answer).rejects.toThrow('停了');
});

it('教练的声音：换版本时不清；重新合成过的，不拿旧的顶', async () => {
  const { ask, caches, activate } = worker();
  await activate();
  expect(caches.delete.mock.calls).toEqual([['yitang-0']]);
  ask('voice/f/stork.mp3?12345678').answer.catch(() => {});
  ask('posters/stork.webp');
  expect(caches.match.mock.calls.map(([, o]) => o.ignoreSearch)).toEqual([false, true]);
});

it('别的文件不停：可能是别的标签页正开着的一页', async () => {
  const [old, next] = [worker(), worker()];
  const { answer } = old.ask('licenses/three.js-MIT.txt');
  next.skip();
  expect(await settled(answer)).toBe(false);
});

it('Safari 15.4 以前没有频道：停不了，别的照旧', async () => {
  const { ask, self, skip } = worker({ channel: false });
  expect(await settled(ask('posters/cradle.webp').answer)).toBe(false);
  skip();
  expect(self.skipWaiting).toHaveBeenCalled();
});

it('换了域名：带着 ?moved 来的不拿缓存顶，让它去网上转到新地址', () => {
  const { ask } = worker();
  expect(ask('about/', true).answer).toBeDefined();
  expect(ask('about/?from=singlemessage', true).answer, '聊天软件加的参数不算').toBeDefined();
  expect(ask('about/?moved', true).answer).toBeUndefined();
});

it('两种语言各管各的：清缓存只清自己的，也不去接对方的网页', async () => {
  const [zh, en] = [worker(), worker({ src: EN })];
  await Promise.all([zh.activate(), en.activate()]);
  expect(zh.caches.delete.mock.calls).toEqual([['yitang-0']]);
  expect(en.caches.delete.mock.calls).toEqual([['turns-0']]);
  // 没人接（answer 是空的），就由浏览器自己去下载
  for (const path of ['en', 'en/', 'en/d/stork/', 'en/assets/x.js', 'en/voice/f/stork.mp3']) expect(zh.ask(path).answer, path).toBeUndefined();
  expect(zh.ask('d/stork/').answer).toBeDefined();
  expect(en.ask('en/assets/x.js').answer).toBeDefined();
  expect(en.ask('posters/stork.webp').answer, '静态图是共用的').toBeDefined();
  expect(en.ask('assets/x.js').answer).toBeUndefined();
});
