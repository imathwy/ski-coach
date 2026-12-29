/**
 * 大字标题的中文断行：优先在标点后断，其次在词之间断，不把一个词拆开。
 * 每个分句是一个 inline-block，放得下就不拆。
 */
const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;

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

/** 一行放几个字，才能把短句放到最大：四字以内一行，再长就两行 */
export function perLine(text: string): number {
  const longest = Math.max(...(text.match(/[^，。；：？！]+[，。；：？！]*/g) ?? [text]).map((c) => [...c].length));
  return longest <= 5 ? longest : Math.max(4, Math.ceil(longest / 2) + 1);
}
