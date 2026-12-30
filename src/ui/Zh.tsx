import { EN } from '../lang';

/**
 * 大字标题的中文断行：优先在标点后断，其次在词之间断，不把一个词拆开。
 * 每个分句是一个 inline-block，放得下就不拆。英文本来就在空格处断，不用管。
 */
const seg = !EN && typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;

/** 单字虚词和标点跟在前一个词后面，避免落到行首 */
const STICK = /^[的了着过得地吗呢吧，。；：？！、」）”]+$/;

function words(clause: string): string[] {
  if (!seg) return [clause];
  const out: string[] = [];
  for (const { segment } of seg.segment(clause)) {
    if (out.length && STICK.test(segment)) out[out.length - 1] += segment;
    else out.push(segment);
  }
  return out;
}

export function Zh({ children }: { children: string }) {
  if (EN) return <>{children}</>;
  const clauses = children.match(/[^，。；：？！]+[，。；：？！]*/g) ?? [children];
  return (
    <>
      {clauses.map((c) => (
        <span class="clause">
          {words(c).map((w, i) => (
            <>
              {i > 0 && <wbr />}
              {w}
            </>
          ))}
        </span>
      ))}
    </>
  );
}

/** 标题字体里一个拉丁字母有多宽（单位 em）。窄的、宽的分开算，才知道一行放不放得下 */
const wide = (s: string) => [...s].reduce((w, c) => w + (/[mwMW]/.test(c) ? 0.68 : /[ijl1I.,’' ]/.test(c) ? 0.22 : /[A-Z]/.test(c) ? 0.49 : 0.43), 0);

/** 英文分成 n 行时，最宽的那一行有多宽。一个词一个词往下排，和浏览器一样 */
function widest(text: string, n: number): number {
  const all = text.split(' ').map(wide);
  let best = Infinity;
  // 从最长的词试到一整行，第一个 n 行放得下的宽度就是最窄的
  const sums = all.flatMap((_, i) => all.slice(i).map((_, j) => all.slice(i, i + j + 1).reduce((a, b) => a + b + 0.22)));
  for (const w of sums.sort((a, b) => a - b)) {
    let lines = 1;
    let at = 0;
    for (const x of all) {
      if (x > w + 1e-9) lines = Infinity;
      if (at && at + 0.22 + x > w + 1e-9) (lines++, (at = x));
      else at += (at ? 0.22 : 0) + x;
    }
    if (lines <= n) {
      best = w;
      break;
    }
  }
  return best;
}

/** 一行放几个字，才能把短句放到最大：四字以内一行，再长就两行。英文按同样的宽度折算，最多三行 */
export function perLine(text: string): number {
  if (EN) return Math.min(...[1, 2, 3].map((n) => Math.max(widest(text, n) + 0.1, n * 1.6))) / 0.82;
  const longest = Math.max(...(text.match(/[^，。；：？！]+[，。；：？！]*/g) ?? [text]).map((c) => [...c].length));
  return longest <= 5 ? longest : Math.max(4, Math.ceil(longest / 2) + 1);
}
