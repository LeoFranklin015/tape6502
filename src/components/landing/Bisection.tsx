'use client';
// Recorded dispute from test/arcade-e2e.mjs: Bob claimed 52 for a run whose real score is 2. The contract halves
// [lo, hi) each round; every midpoint state matched, so the range closes on the last cycle, run on the circuit.
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { useLang } from '@/lib/client/i18n';

const N = 630785, GAS = 7241431;
const steps: [number, number][] = [[0, N]];
while (steps.at(-1)![1] - steps.at(-1)![0] > 1) { const [lo, hi] = steps.at(-1)!; steps.push([(lo + hi) >> 1, hi]); }
const R = steps.length - 1;
const n = (v: number) => v.toLocaleString('en-US');
/** Rounds drawn as bars: the start, a few anchors and the last, so the chart stays readable. */
const SHOWN = new Set([0, 1, 5, 10, 15, R]);

const REDUCED = '(prefers-reduced-motion: reduce)';
const subscribeMotion = (f: () => void) => { const q = matchMedia(REDUCED); q.addEventListener('change', f); return () => q.removeEventListener('change', f); };

export function Bisection() {
  const [step, setAt] = useState(-1);
  const still = useSyncExternalStore(subscribeMotion, () => matchMedia(REDUCED).matches, () => false);
  const at = still ? R : step;
  const list = useRef<HTMLOListElement>(null);
  const { t } = useLang();
  useEffect(() => {
    if (still) return;
    let timer = 0;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !timer) timer = window.setInterval(() => setAt((a) => (a >= R + 6 ? -1 : a + 1)), 380);
      else if (!e.isIntersecting) { clearInterval(timer); timer = 0; }
    }, { threshold: 0.3 });
    io.observe(list.current!);
    return () => { io.disconnect(); clearInterval(timer); };
  }, [still]);
  const state = at <= 0
    ? t(`Bob claims 52. Carol replays the run, gets 2, and disputes ${n(N)} cycles.`, `Bob 声明 52 分。Carol 重放得到 2 分，对 ${n(N)} 个周期提出争议。`)
    : at < R
      ? t(`Round ${at} of ${R}: the first half matches, so ${n(steps[at][1] - steps[at][0])} cycles stay in dispute.`, `第 ${at} / ${R} 轮：前半段一致，仍有 ${n(steps[at][1] - steps[at][0])} 个周期存在争议。`)
      : t(`X Layer runs cycle ${n(steps[R][0])} on the TapeOut circuit (${n(GAS)} gas). Bob's claim is rejected and he loses his bond.`, `X Layer 在 TapeOut 电路上执行第 ${n(steps[R][0])} 周期（${n(GAS)} gas）。Bob 的声明被驳回，失去保证金。`);
  return (
    <>
      <ol className="bis" ref={list} aria-hidden="true">
        {steps.map(([lo, hi], i) => SHOWN.has(i) && (
          <li key={i} className={[i <= at && 'on', i === at && 'now'].filter(Boolean).join(' ')} style={{ '--w': `${(Math.log2(hi - lo + 1) / Math.log2(N + 1)) * 100}%` } as CSSProperties}>
            <span className="r">{i ? `R${i}` : ''}</span><span className="row"><i /><b>{n(hi - lo)}</b></span>
          </li>
        ))}
        <li className={`end${at >= R ? ' on' : ''}`}><span className="r" /><span className="row"><i /><b>{t(`cycle ${n(steps[R][0])} · rejected`, `第 ${n(steps[R][0])} 周期 · 驳回`)}</b></span></li>
      </ol>
      <p className="run-state" aria-live="polite">{state}</p>
    </>
  );
}
