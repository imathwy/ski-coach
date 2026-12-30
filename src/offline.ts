import { EN, t } from './lang';
import { BASE, ROOT, route } from './router';
import { fromIcon } from './session/device';
import { backupUrl } from './store/backup';
import { progress } from './store/progress';

const HOUR = 3_600_000;

/** 页面底部的一条提示：一句话，一个按钮 */
function say(name: string, words: string, act: string, busy: string, go: () => void) {
  if (document.querySelector(`.${name}`)) return;
  const bar = document.createElement('div');
  bar.className = `update ${name}`;
  bar.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = words;
  const yes = document.createElement('button');
  yes.type = 'button';
  yes.textContent = act;
  yes.onclick = () => {
    yes.disabled = true;
    yes.textContent = busy;
    go();
  };
  bar.append(text, yes);
  document.body.append(bar);
}

/**
 * 换了域名以后，GitHub 会把旧地址整个转到新地址。可用过旧地址的设备，打开的是离线存着的旧版，转不过去，也再等不到更新。
 * 所以自己去问一句：离线脚本这个文件被转走了，就是搬家了。没信号问不到，下次再问
 */
async function moved(): Promise<boolean> {
  const res = await fetch(`${BASE}sw.js`, { method: 'HEAD', redirect: 'manual', cache: 'no-store' }).catch(() => null);
  return res?.type === 'opaqueredirect';
}

/** 搬过去，练习进度放在链接里一起带走。撤掉旧的离线脚本，以后再打开旧地址就直接转走了 */
async function move() {
  const p = progress.peek();
  const to = Object.keys(p.drills).length || p.exams ? backupUrl(p) : location.pathname + location.hash;
  const all = await navigator.serviceWorker.getRegistrations().catch(() => []);
  await Promise.all(all.filter((r) => r.scope.startsWith(location.origin + ROOT)).map((r) => r.unregister().catch(() => false)));
  // 带上 ?moved：离线脚本还没撤干净也会放行；人正好在这一页时，只改 # 后面的，浏览器不会真的去打开
  location.href = to.replace(/(?=#|$)/, '?moved');
}

async function lookAround() {
  if (!navigator.onLine || !(await moved())) return;
  // 旧版本里没有这一页，多半是搬家以后才加的：不用问，直接过去
  if (route.peek().name === 'missing') return move();
  const icon = fromIcon() ? t('。过去以后重新添加到主屏幕，旧图标没信号就打不开了', '. Once you’re there, add it to your home screen again. The old icon won’t open without a signal') : '';
  say('update-moved', t('网站换地址了', 'This site has moved') + icon, t('过去', 'Go there'), t('正在过去', 'On the way'), () => void move());
}

/** 没信号时换语言：另一种打开过、存下来了，才换得过去。没存过的说一声，不然只剩浏览器的报错页 */
export async function cross(href: string) {
  const kept = await caches.keys().catch(() => [] as string[]);
  // 两种语言的缓存怎么取名，见 scripts/build.mjs
  if (kept.some((k) => k.startsWith(EN ? 'yitang-' : 'turns-') && !k.endsWith('-voice'))) location.href = href;
  else {
    const words = t('没信号，换不过去。英文版要联网打开过一次', 'No signal. Open the Chinese version once while you’re online first');
    say('update-lang', words, t('知道了', 'Got it'), '', () => document.querySelector('.update-lang')?.remove());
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
