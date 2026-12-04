'use client';
// The Studio hands its cartridge over in localStorage, so this station only renders in the browser.
import { useState, type ReactNode } from 'react';
import { GameStation } from './GameStation';
import { readLocalCart } from '@/lib/client/assets';
import { LOCAL_HINT } from '@/lib/games';

export default function LocalStation({ children }: { children?: ReactNode }) {
  const [base] = useState(() => {
    const c = readLocalCart();
    return { id: 'local', title: c?.name ?? 'Your cartridge', bytes: c?.bytes ?? new Uint8Array([0x4c, 0x00, 0x09]), hint: c ? LOCAL_HINT : 'No Studio cartridge found. Build one in the Studio and press Play, or drop a .bin or .s file on the screen.' };
  });
  return <GameStation base={base} tids={[]} allowFiles>{children}</GameStation>;
}
