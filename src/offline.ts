import { BASE, route } from './router';

/** 装好离线缓存。发现新版本时，在页面底部问一句要不要换 */
export async function register() {
  let reg: ServiceWorkerRegistration;
  try {
    reg = await navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE });
  } catch {
    return; // 装不上就在线使用
  }
  const swap = (w: ServiceWorker) => {
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    w.postMessage('skip');
  };
  const offer = (w: ServiceWorker) => {
    if (document.querySelector('.update')) return;
    // 这个地址旧版本里没有，多半是新版本加的页面：不用问，直接换
    if (route.peek().name === 'missing') return swap(w);
    const bar = document.createElement('div');
    bar.className = 'update';
    bar.setAttribute('role', 'status');
    const text = document.createElement('span');
    text.textContent = '有新版本';
    const yes = document.createElement('button');
    yes.type = 'button';
    yes.textContent = '更新';
    yes.onclick = () => swap(w);
    bar.append(text, yes);
    document.body.append(bar);
  };
  const watch = (w: ServiceWorker | null) =>
    w?.addEventListener('statechange', () => {
      if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
    });
  if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
  watch(reg.installing);
  reg.addEventListener('updatefound', () => watch(reg.installing));
}
