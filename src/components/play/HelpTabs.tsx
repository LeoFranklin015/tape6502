'use client';
// How to play and Controls as two tabs; folded into a disclosure where another action should lead (store pages).
import { useRef, useState, type KeyboardEvent } from 'react';
import { Controls } from './Controls';
import { T } from '@/lib/client/i18n';

export function HelpTabs({ hint, two, twoPlayer, folded = false }: { hint: string; two?: string; twoPlayer: boolean; folded?: boolean }) {
  const [tab, setTab] = useState<'how' | 'keys'>('how');
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next = tab === 'how' ? 'keys' : 'how';
    setTab(next); refs.current[next === 'how' ? 0 : 1]?.focus();
  };
  const body = (
    <div className="help">
      <div className="tabs" role="tablist" onKeyDown={onKey}>
        {(['how', 'keys'] as const).map((k, i) => (
          <button key={k} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" id={`tab-${k}`} aria-controls={`panel-${k}`}
            aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} onClick={() => setTab(k)}>
            {k === 'how' ? <T k="howTo">How to play</T> : <T k="controls">Controls</T>}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="tab-panel">
        {tab === 'how' ? <><p>{hint}</p>{two && <p className="hint">{two}</p>}</> : <Controls two={twoPlayer} />}
      </div>
    </div>
  );
  return folded ? <details className="fold"><summary><T k="howCtl">How to play and controls</T></summary>{body}</details> : body;
}
