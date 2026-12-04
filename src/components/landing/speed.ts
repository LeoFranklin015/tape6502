'use client';
// Measured gate-level clock in this tab, shared by the hero meter and the CPU facts.
import { useSyncExternalStore } from 'react';

interface SpeedState { khz: number | null; report: (cycles: number) => void }
let state: SpeedState;
let lastC = 0, lastT = 0;
const subs = new Set<() => void>();
const report = (cycles: number) => {
  const now = performance.now();
  if (now - lastT <= 1000) return;
  const khz = lastT && cycles > lastC ? Math.round((cycles - lastC) / (now - lastT)) : state.khz;
  lastT = now; lastC = cycles;
  if (khz !== state.khz) { state = { ...state, khz }; subs.forEach((f) => f()); }
};
state = { khz: null, report };

export function useSpeed<T>(pick: (s: SpeedState) => T): T {
  return pick(useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state, () => state));
}
