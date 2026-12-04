'use client';
// Page heading for on-chain things: shows "#id" until the name has been read from X Layer.
import { useEffect, useState } from 'react';
import { chainClients } from '@/lib/client/chain-hooks';

export function ChainTitle({ kind, id, initial }: { kind: 'store' | 'tournament'; id: number; initial?: string }) {
  const [name, setName] = useState<string | null>(initial ?? null);
  useEffect(() => {
    let live = true;
    chainClients()
      .then(({ arcade, store }): Promise<{ name: string }> => (kind === 'store' ? store.cart(id) : arcade.tournament(id)))
      .then((x) => {
        if (!live || !x.name) return;
        setName(x.name);
        document.title = `${x.name} · Tape6502`;
      })
      .catch(() => { /* the detail panel below reports read errors */ });
    return () => { live = false; };
  }, [kind, id]);
  return <>{name ?? `${kind === 'store' ? 'Cartridge' : 'Tournament'} #${id}`}</>;
}
