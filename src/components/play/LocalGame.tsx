'use client';
import dynamic from 'next/dynamic';

export const LocalGame = dynamic(() => import('./LocalStation'), { ssr: false, loading: () => <p className="hint">Loading your cartridge…</p> });
