import { t } from './lang';
import { BASE, route } from './router';

const HOUR = 3_600_000;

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
    if (document.querySelector('.update-new')) return;
    // 这个地址旧版本里没有，多半是新版本加的页面：不用问，直接换
    if (route.peek().name === 'missing') return swap();
    const bar = document.createElement('div');
    bar.className = 'update update-new';
    bar.setAttribute('role', 'status');
    const text = document.createElement('span');
    text.textContent = t('有新版本', 'New version available');
    const yes = document.createElement('button');
    yes.type = 'button';
    yes.textContent = t('更新', 'Update');
    yes.onclick = () => {
      yes.disabled = true;
      yes.textContent = t('正在换', 'Updating');
      swap();
    };
    bar.append(text, yes);
    document.body.append(bar);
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
  });
}
