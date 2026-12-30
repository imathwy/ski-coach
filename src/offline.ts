import { EN, t } from './lang';
import { BASE, route } from './router';
import { fromIcon, inIosIcon } from './session/device';
import { pack } from './store/backup';
import { progress } from './store/progress';

const HOUR = 3_600_000;

/** 页面底部的一条提示：一句话，一个按钮。同一件事再说一次，就换掉上一条。没有 go 的，点一下就收起来 */
function say(name: string, words: string, act: string, busy = '', go?: () => void) {
  document.querySelector(`.${name}`)?.remove();
  const bar = document.createElement('div');
  bar.className = `update ${name}`;
  bar.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = words;
  const yes = document.createElement('button');
  yes.type = 'button';
  yes.textContent = act;
  yes.onclick = () => {
    if (!go) return bar.remove();
    yes.disabled = true;
    yes.textContent = busy || act;
    go();
  };
  bar.append(text, yes);
  document.body.append(bar);
}

/**
 * 换了域名以后，GitHub 会把旧地址整个转到新地址。可用过旧地址的设备，打开的是离线存着的旧版，转不过去，也再等不到更新。
 * 所以自己去问一句：离线脚本这个文件被转走了，就是搬家了。这一段装到手机上就改不了了，宁可不说，不能说错。
 * 新网站要真能用了才算：开了 HTTPS（没开的，浏览器不让读），地址也重新生成过（离线脚本里写着自己的根路径）。
 * 返回新网站的首页。没搬、没信号、那边还没准备好，都是空的，下次再问
 */
async function moved(): Promise<string> {
  try {
    const { redirected, url } = await fetch(`${BASE}sw.js`, { method: 'HEAD', cache: 'no-store' });
    if (!redirected) return '';
    const script = await (await fetch(url, { cache: 'no-store' })).text();
    const home = new URL('.', url);
    return script.includes(`BASE = '${home.pathname}'`) ? home.href : '';
  } catch {
    return '';
  }
}

/** 新网站上的这一页 */
const there = (home: string) => home + location.pathname.slice(BASE.length) + location.hash;
/** 有练习进度的，去新网站的说明页，进度放在链接里。带着 ?moved，到了那边直接并好（src/pages/Keep.tsx），不带的先问一句 */
function withProgress(home: string, mark = '') {
  const p = progress.peek();
  return Object.keys(p.drills).length || p.exams ? `${home}about/${mark}#p=${pack(p)}` : there(home);
}

/** 问要不要过去。离线存着的这一份不撤：路上没信号，回来还在 */
const ask = (words: string): void =>
  say('update-moved', words, t('过去', 'Go there'), t('正在过去', 'On the way'), async () => {
    const home = await Promise.race([moved(), new Promise<string>((late) => setTimeout(late, 10_000, ''))]);
    if (!home) return ask(t('还连不上，过一会儿再点', 'Can’t reach it yet. Try again in a bit'));
    location.href = withProgress(home, '?moved');
    setTimeout(ask, 5000, words); // 按“返回”回到这一页的，还能再点
  });

/** iPhone 的图标自己存自己的，从旧图标里过去，进度到不了新图标。把新地址连进度复制好，让人拿去 Safari 里粘贴 */
async function carry(home: string) {
  const to = withProgress(home);
  try {
    await navigator.clipboard.writeText(to);
  } catch {
    location.href = to; // 不让复制，就直接过去
    return;
  }
  const words = to.includes('#p=')
    ? t('新地址复制好了，带着进度。到 Safari 里粘贴打开，添加到主屏幕。再打开新图标，在“说明”里粘贴进度', 'New address copied, with your progress. Paste it in Safari and add it to your home screen. Then open the new icon and paste again under About')
    : t('新地址复制好了。到 Safari 里粘贴打开，重新添加到主屏幕', 'New address copied. Paste it in Safari and add it to your home screen again');
  say('update-moved', words, t('知道了', 'Got it'));
}

async function lookAround() {
  const home = navigator.onLine && (await moved());
  if (!home) return;
  // 旧版本里没有这一页，多半是搬家以后才加的：不用问，直接过去。进度下次再带，旧的这一份还在。
  // 要换掉这一页，不能留着：留着的话，按“返回”又回到这里，又被带过去
  if (route.peek().name === 'missing') return location.replace(there(home));
  const words = t('网站换地址了', 'This site has moved');
  if (inIosIcon()) say('update-moved', words, t('怎么搬', 'What to do'), '', () => void carry(home));
  else ask(fromIcon() ? words + t('。过去以后，重新添加到主屏幕', '. Once you’re there, add it to your home screen again') : words);
}

/** 没信号时换语言：另一种打开过、存下来了，才换得过去。没存过的说一声，不然只剩浏览器的报错页 */
export async function cross(href: string) {
  const kept = await caches.keys().catch(() => [] as string[]);
  // 两种语言的缓存怎么取名，见 scripts/build.mjs
  if (kept.some((k) => k.startsWith(EN ? 'yitang-' : 'turns-') && !k.endsWith('-voice'))) location.href = href;
  else {
    const words = t('没信号，换不过去。英文版要联网打开过一次', 'No signal. Open the Chinese version once while you’re online first');
    say('update-lang', words, t('知道了', 'Got it'));
  }
}

/** 装好离线缓存。发现新版本时，在页面底部问一句要不要换 */
export async function register() {
  let reg: ServiceWorkerRegistration;
  try {
    reg = await navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE });
  } catch {
    return; // 装不上就在线使用
  }
  // 换了一版就重新打开，不管“更新”是在哪个标签页点的：旧页面留着，一保存就会把新版记的进度盖掉。
  // 第一次装好也会走到这里，那一次不用重开
  let first = !reg.active;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!first) location.reload();
    first = false;
  });
  // 提示出来以后可能又发了一版，要换就换最新的那个
  const swap = () => (reg.waiting ? reg.waiting.postMessage('skip') : location.reload());
  const offer = () => {
    // 这个地址旧版本里没有，多半是新版本加的页面：不用问，直接换
    if (route.peek().name === 'missing') return swap();
    say('update-new', t('有新版本', 'New version available'), t('更新', 'Update'), t('正在换', 'Updating'), swap);
  };
  // 已经有一版在用，后来的才算新版本。不能看 controller：第一次装好时，Safari 可能先让页面归它管，再报“装好了”
  const watch = (w: ServiceWorker | null) => {
    if (!w || !reg.active) return;
    w.addEventListener('statechange', () => {
      if (w.state === 'installed') offer();
    });
  };
  if (reg.waiting && reg.active) offer();
  watch(reg.installing);
  reg.addEventListener('updatefound', () => watch(reg.installing));

  // 放在主屏幕上的网页常常好几天不重新打开。回到前台时，顺便看看有没有新版本
  let asked = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - asked < HOUR) return;
    asked = Date.now();
    reg.update().catch(() => {}); // 没信号，下次再看
    void lookAround();
  });
  void lookAround();
}
