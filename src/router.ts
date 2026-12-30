import { signal } from '@preact/signals';
import { drillById, stageById } from './content';
import { faultById } from './content/faults';
import type { Aim, Drill, Easier, StageId } from './content';
import { metaOf } from './meta';

/** 站点根路径，结尾带斜杠 */
export const BASE: string = import.meta.env.BASE_URL;

export type Route =
  | { name: 'home' }
  | { name: 'stage'; id: StageId }
  | { name: 'moves' }
  | { name: 'drill'; id: string }
  | { name: 'go'; id: string }
  | { name: 'faults' }
  | { name: 'fault'; id: string }
  | { name: 'about' }
  | { name: 'missing' };

export const link = {
  home: () => BASE,
  stage: (id: StageId) => `${BASE}s/${id}/`,
  /** 这一级的更多动作；给了动作，就翻到那一个 */
  more: (id: StageId, d?: Drill) => `${BASE}s/${id}/#${d?.id ?? 'more'}`,
  moves: (aim?: Aim) => `${BASE}moves/${aim ? `#${aim}` : ''}`,
  drill: (id: string) => `${BASE}d/${id}/`,
  /** 退回去练：整个练习，或者它的那一步。主线的在级别页上，更多动作的在动作页上 */
  easier: ({ drill: d, run }: Easier) => (run === undefined ? link.drill(d.id) : `${d.extra ? link.drill(d.id) : link.stage(d.stage)}#${d.id}-${run + 1}`),
  go: (id: string) => `${BASE}go/${id}/`,
  faults: () => `${BASE}fix/`,
  fault: (id: string) => `${BASE}fix/${id}/`,
  about: () => `${BASE}about/`,
};

export function parse(pathname: string, base = BASE): Route {
  const rel = pathname.startsWith(base) ? pathname.slice(base.length) : `${pathname}/` === base ? '' : pathname;
  const [a, b, c] = rel.replace(/index\.html$/, '').split('/').filter(Boolean);
  if (!a) return { name: 'home' };
  if (c) return { name: 'missing' };
  if (a === 's' && b && stageById(b as StageId)) return { name: 'stage', id: b as StageId };
  if (a === 'moves' && !b) return { name: 'moves' };
  if (a === 'd' && b && drillById(b)) return { name: 'drill', id: b };
  if (a === 'go' && b && drillById(b)) return { name: 'go', id: b };
  if (a === 'fix' && !b) return { name: 'faults' };
  if (a === 'fix' && b && faultById(b)) return { name: 'fault', id: b };
  if (a === 'about' && !b) return { name: 'about' };
  return { name: 'missing' };
}

export const route = signal<Route>({ name: 'home' });

function enter() {
  route.value = parse(location.pathname);
  document.title = metaOf(route.value).title;
}

function navigate(href: string) {
  history.pushState(null, '', href);
  enter();
  // 等新页面渲染出来，再定位
  setTimeout(() => {
    const id = decodeURIComponent(location.hash.slice(1));
    const at = id ? document.getElementById(id) : null;
    if (at) at.scrollIntoView();
    else window.scrollTo(0, 0);
    // 让读屏软件从新页面的开头读起
    document.getElementById('main')?.focus({ preventScroll: true });
  });
}

export function startRouter() {
  enter();
  window.addEventListener('popstate', enter);
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.('a');
    if (!a || a.target || a.hasAttribute('download') || a.origin !== location.origin) return;
    if (!a.pathname.startsWith(BASE) || /\.[a-z0-9]+$/i.test(a.pathname)) return;
    if (a.pathname === location.pathname && a.hash) return;
    e.preventDefault();
    navigate(a.pathname + a.hash);
  });
}
