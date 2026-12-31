import FILES from '../content/voice-files.json';
import { linesOf } from '../content/voice';
import { BASE } from '../router';
import type { Who } from '../store/progress';
import { hush, play, speak } from './device';

/** 教练这会儿：在念；要手指点一下才肯出声；念不了，声音没存下来，手机自己又不会念 */
export type Coach = 'on' | 'tap' | 'silent';

/** 隔多久念一句（毫秒） */
const EVERY = 20_000;
/** 声音还没下完，最多等这么久（毫秒）。再久就先用手机自己的声音念这一句 */
const PATIENCE = 4000;

const files: Record<Who, Record<string, { v: string; cut: number[] }>> = FILES;
const kept = new Map<string, Promise<string[]>>();

/** 下载一个练习的声音。一个文件里是一句接一句的 MP3，按长度切开，每一段都能单独放 */
export function load(who: Who, id: string): Promise<string[]> {
  const path = `voice/${who}/${id}.mp3`;
  let p = kept.get(path);
  if (!p) {
    const { v, cut } = files[who][id];
    p = fetch(`${BASE}${path}?${v}`).then(async (r) => {
      const all = r.ok ? await r.blob() : null;
      if (all?.size !== cut.reduce((a, b) => a + b, 0)) throw new Error('incomplete');
      let at = 0;
      return cut.map((n) => URL.createObjectURL(all.slice(at, (at += n), 'audio/mpeg')));
    });
    p.catch(() => kept.delete(path)); // 多半是没信号，下次再试
    kept.set(path, p);
  }
  return p;
}

/** 趁有信号先存好，一个接一个地下，不和页面抢网。下不来就算了，要念的时候会再试 */
export async function stock(who: Who, ids: string[]) {
  for (const id of ids) await load(who, id).catch(() => {});
}

/** 这个练习的声音在不在手边。等久了先当作不在，到了再改口。返回“不用再说了”的办法 */
export function atHand(who: Who, id: string, tell: (here: boolean) => void): () => void {
  const late = setTimeout(tell, PATIENCE, false);
  let on = true;
  void load(who, id).then(() => true, () => false).then((here) => {
    clearTimeout(late);
    if (on) tell(here);
  });
  return () => {
    on = false;
    clearTimeout(late);
  };
}

/**
 * 念哪几句，轮着来：热身和最后一趟念整个动作的两句，练某一步时念那一步的三句。
 * first：先念那三句里的第几句，0 做什么，1 提醒感觉，2 做不到怎么改
 */
export const turns = (step: number | null, first = 0) => (step === null ? [0, 1] : [0, 1, 2].map((i) => 2 + step * 3 + ((first + i) % 3)));

/** 开始念：马上念第一句，以后每 20 秒换一句。每一句念没念出来，都告诉页面。返回“停下”的办法 */
export function coach(who: Who, id: string, order: number[], tell: (now: Coach) => void): () => void {
  let on = true;
  let i = 0;
  const next = async () => {
    const n = order[i++ % order.length];
    const late = new Promise<null>((done) => setTimeout(done, PATIENCE, null));
    const url = await Promise.race([load(who, id).then((f) => f[n], () => null), late]);
    if (!on) return;
    try {
      if (!url) throw new Error('not loaded');
      await play(url);
      if (on) tell('on');
    } catch (e) {
      const why = (e as Error).name;
      // 念到一半被停掉、被下一句换掉，不算放不出来
      if (!on || why === 'AbortError') return;
      // 页面重新打开过，要手指再点一下才准出声。手机自己的声音也一样，换它没用
      if (why === 'NotAllowedError' || navigator.userActivation?.hasBeenActive === false) return tell('tap');
      const heard = await speak(linesOf(id)[n]);
      if (on) tell(heard ? 'on' : 'silent');
    }
  };
  void next();
  const t = setInterval(() => void next(), EVERY);
  return () => {
    on = false;
    clearInterval(t);
    hush();
  };
}
