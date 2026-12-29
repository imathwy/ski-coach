import { useRef } from 'preact/hooks';

interface Props<T extends string> {
  label: string;
  tabs: [T, string][];
  at: T;
  onPick: (t: T) => void;
}

/** 一排标签，左右方向键也能换。内容放在 id="panel" 的那一块里 */
export function Tabs<T extends string>({ label, tabs, at, onPick }: Props<T>) {
  const box = useRef<HTMLDivElement>(null);
  const keys = (e: KeyboardEvent) => {
    const i = tabs.findIndex(([t]) => t === at);
    const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    const n = (to + tabs.length) % tabs.length;
    onPick(tabs[n][0]);
    (box.current?.children[n] as HTMLElement).focus();
  };
  return (
    <div class="tabs" role="tablist" aria-label={label} ref={box} onKeyDown={keys}>
      {tabs.map(([t, name]) => (
        <button type="button" role="tab" key={t} id={`tab-${t}`} aria-controls="panel" aria-selected={at === t} tabIndex={at === t ? 0 : -1} onClick={() => onPick(t)}>
          {name}
        </button>
      ))}
    </div>
  );
}
