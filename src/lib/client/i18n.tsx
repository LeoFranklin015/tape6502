'use client';
// English is the default copy in each component; Chinese comes from ZH by key, or from t(en, zh) for dynamic text.
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { ZH } from './zh.ts';

export type Lang = 'en' | 'zh';
interface LangCtx { lang: Lang; setLang: (l: Lang) => void; t: (en: string, zh: string) => string; tk: (key: string, en: string) => string }

const subs = new Set<() => void>();
let current: Lang | null = null;
const read = (): Lang => {
  if (current) return current;
  try { current = localStorage.getItem('lang') === 'zh' ? 'zh' : 'en'; } catch { current = 'en'; }
  return current;
};
const setLang = (l: Lang) => {
  current = l;
  try { localStorage.setItem('lang', l); } catch { /* storage unavailable */ }
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

const Ctx = createContext<LangCtx>({ lang: 'en', setLang: () => {}, t: (en) => en, tk: (_k, en) => en });

export function LangProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribe, read, () => 'en' as const);
  useEffect(() => { document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'; }, [lang]);
  const value = useMemo<LangCtx>(() => ({
    lang, setLang,
    t: (en, zh) => (lang === 'zh' ? zh : en),
    tk: (key, en) => (lang === 'zh' ? ZH[key] ?? en : en),
  }), [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useLang = (): LangCtx => useContext(Ctx);

/** Translatable text by key: <T k="play">Play now</T>. */
export function T({ k, children }: { k: string; children: string }) {
  return <>{useLang().tk(k, children)}</>;
}
