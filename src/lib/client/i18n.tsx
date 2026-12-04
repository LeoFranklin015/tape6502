'use client';
// English is the default copy in each component; Chinese comes from ZH by key, or from t(en, zh) for dynamic text.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ZH } from './zh.ts';

export type Lang = 'en' | 'zh';
interface LangCtx { lang: Lang; setLang: (l: Lang) => void; t: (en: string, zh: string) => string; tk: (key: string, en: string) => string }

const Ctx = createContext<LangCtx>({ lang: 'en', setLang: () => {}, t: (en) => en, tk: (_k, en) => en });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');
  useEffect(() => {
    try { if (localStorage.getItem('lang') === 'zh') setLangState('zh'); } catch { /* storage unavailable */ }
  }, []);
  useEffect(() => { document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'; }, [lang]);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem('lang', l); } catch { /* storage unavailable */ }
  }, []);
  const value = useMemo<LangCtx>(() => ({
    lang, setLang,
    t: (en, zh) => (lang === 'zh' ? zh : en),
    tk: (key, en) => (lang === 'zh' ? ZH[key] ?? en : en),
  }), [lang, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useLang = (): LangCtx => useContext(Ctx);

/** Translatable text by key: <T k="play">Play now</T>. */
export function T({ k, children }: { k: string; children: string }) {
  return <>{useLang().tk(k, children)}</>;
}
