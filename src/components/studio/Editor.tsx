'use client';
import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';

/** Soft-wrapping textarea with a line-number gutter; Tab inserts spaces, Ctrl/Cmd+Enter runs. */
export function Editor({ value, onChange, onRun, editorRef }: { value: string; onChange(v: string): void; onRun(): void; editorRef?: React.RefObject<HTMLTextAreaElement | null> }) {
  const gutter = useRef<HTMLDivElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const own = useRef<HTMLTextAreaElement>(null);
  const ta = editorRef ?? own;
  const lines = value.split('\n');

  // Wrapped lines are taller than one row: measure each source line in a hidden copy and size its number to match.
  useLayoutEffect(() => {
    const m = mirror.current, g = gutter.current, area = ta.current;
    if (!m || !g || !area) return;
    const fit = () => {
      m.style.width = `${area.clientWidth}px`;
      const rows = m.children, nums = g.children;
      for (let i = 0; i < nums.length; i++) (nums[i] as HTMLElement).style.height = `${(rows[i] as HTMLElement | undefined)?.offsetHeight ?? 0}px`;
      g.scrollTop = area.scrollTop;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(area);
    return () => ro.disconnect();
  }, [value, ta]);

  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    if (e.key === 'Tab') { e.preventDefault(); el.setRangeText('        ', el.selectionStart, el.selectionEnd, 'end'); onChange(el.value); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onRun(); }
  };
  return (
    <div className="code">
      <div ref={gutter} className="gutter" aria-hidden="true">{lines.map((_, i) => <div key={i}>{i + 1}</div>)}</div>
      <textarea ref={ta} value={value} spellCheck={false} autoCapitalize="off" autoComplete="off" aria-label="6502 source"
        onChange={(e) => onChange(e.target.value)} onKeyDown={key}
        onScroll={(e) => { if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop; }} />
      <div ref={mirror} className="code-mirror" aria-hidden="true">{lines.map((l, i) => <div key={i}>{l || ' '}</div>)}</div>
    </div>
  );
}

/** Selects line `line` of the textarea and scrolls it into view. */
export function jumpTo(ta: HTMLTextAreaElement, line: number): void {
  const lines = ta.value.split('\n'), pos = lines.slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
  ta.focus();
  ta.setSelectionRange(pos, pos + (lines[line - 1]?.length ?? 0));
  const row = ta.parentElement?.querySelector<HTMLElement>(`.code-mirror > :nth-child(${line})`);
  ta.scrollTop = Math.max(0, (row ? row.offsetTop : (line - 1) * parseFloat(getComputedStyle(ta).lineHeight || '22')) - ta.clientHeight / 3);
}
