'use client';
import { useRef, type KeyboardEvent } from 'react';

/** Plain textarea with a line-number gutter; Tab inserts spaces, Ctrl/Cmd+Enter runs. */
export function Editor({ value, onChange, onRun, editorRef }: { value: string; onChange(v: string): void; onRun(): void; editorRef?: React.RefObject<HTMLTextAreaElement | null> }) {
  const gutter = useRef<HTMLPreElement>(null);
  const n = value.split('\n').length;
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('        ', ta.selectionStart, ta.selectionEnd, 'end'); onChange(ta.value); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onRun(); }
  };
  return (
    <div className="code">
      <pre ref={gutter} className="gutter" aria-hidden="true">{Array.from({ length: n }, (_, i) => i + 1).join('\n')}</pre>
      <textarea ref={editorRef} value={value} spellCheck={false} autoCapitalize="off" autoComplete="off" aria-label="6502 source"
        onChange={(e) => onChange(e.target.value)} onKeyDown={key}
        onScroll={(e) => { if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop; }} />
    </div>
  );
}

/** Selects line `line` of the textarea and scrolls it into view. */
export function jumpTo(ta: HTMLTextAreaElement, line: number): void {
  const lines = ta.value.split('\n'), pos = lines.slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
  ta.focus();
  ta.setSelectionRange(pos, pos + (lines[line - 1]?.length ?? 0));
  ta.scrollTop = Math.max(0, (line - 5) * parseFloat(getComputedStyle(ta).lineHeight || '22'));
}
