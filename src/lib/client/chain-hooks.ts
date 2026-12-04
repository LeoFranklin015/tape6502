'use client';
// Contract clients for the mainnet arcade and store, created once per page.
import { useEffect, useState } from 'react';
import { Arcade } from './arcade.ts';
import { Store } from './store.ts';
import { loadAbi } from './assets.ts';
import { CHAIN } from '../site.ts';

let clients: Promise<{ arcade: Arcade; store: Store }> | null = null;
export const chainClients = () => (clients ??= Promise.all([loadAbi('arcade'), loadAbi('store')])
  .then(([a, s]) => ({ arcade: new Arcade(CHAIN, a), store: new Store(CHAIN, s, a) })));

export function useChainClients(): { arcade: Arcade; store: Store } | null {
  const [c, setC] = useState<{ arcade: Arcade; store: Store } | null>(null);
  useEffect(() => { let live = true; chainClients().then((x) => live && setC(x)); return () => { live = false; }; }, []);
  return c;
}

/** Polls `load` every `ms` while mounted; returns the latest value and error. */
export function usePoll<T>(load: (() => Promise<T>) | null, ms: number, deps: unknown[]): { data: T | null; error: string | null; refresh: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!load) return;
    let live = true, timer = 0;
    const run = () => load().then((d) => { if (live) { setData(d); setError(null); } }, (e: Error) => { if (live) setError(e.message); })
      .finally(() => { if (live) timer = window.setTimeout(run, ms); });
    run();
    return () => { live = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- callers pass the inputs of `load` as deps
  }, [load === null, ms, tick, ...deps]);
  return { data, error, refresh: () => setTick((t) => t + 1) };
}
