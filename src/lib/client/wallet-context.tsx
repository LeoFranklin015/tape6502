'use client';
// One wallet connection shared by every panel on the page.
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { connectWallet, type Wallet } from './wallet.ts';
import { CHAIN } from '../site.ts';

interface WalletCtx { wallet: Wallet | null; connect: () => Promise<Wallet> }
const Ctx = createContext<WalletCtx>({ wallet: null, connect: () => Promise.reject(new Error('no wallet provider')) });

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const pending = useRef<Promise<Wallet> | null>(null);
  const connect = useCallback(() => {
    if (wallet) return Promise.resolve(wallet);
    pending.current ??= connectWallet(CHAIN).then((w) => { setWallet(w); return w; }).finally(() => { pending.current = null; });
    return pending.current;
  }, [wallet]);
  const value = useMemo(() => ({ wallet, connect }), [wallet, connect]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useWallet = (): WalletCtx => useContext(Ctx);
export const errText = (e: unknown): string => { const x = e as { shortMessage?: string; reason?: string; message?: string }; return x.shortMessage || x.reason || x.message || String(e); };
