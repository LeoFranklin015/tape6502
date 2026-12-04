'use client';
import { useCallback } from 'react';
import { useChainClients, usePoll } from '@/lib/client/chain-hooks';
import type { TournamentInfo } from '@/lib/client/arcade';

export interface TournamentRow extends TournamentInfo { game: string; players: number; top: number | null }

/** Every tournament with its game's name, entrants and best accepted score. */
export function useTournaments() {
  const chain = useChainClients();
  const load = useCallback(async (): Promise<{ rows: TournamentRow[]; now: number }> => {
    const { arcade, store } = chain!;
    const [all, carts, now] = await Promise.all([arcade.tournaments(), store.carts(), arcade.now()]);
    const names = new Map(carts.map((c) => [c.id, c.name]));
    const rows = await Promise.all(all.map(async (t) => {
      const claims = (await arcade.claims(t, now)).filter((c) => c.st !== 4);
      return {
        ...t,
        game: t.storeCart === null ? 'Uploaded cartridge' : names.get(t.storeCart) ?? `Store cartridge #${t.storeCart}`,
        players: new Set(claims.map((c) => c.player.toLowerCase())).size,
        top: claims.length ? Math.max(...claims.map((c) => c.score)) : null,
      };
    }));
    return { rows: rows.reverse(), now };
  }, [chain]);
  return usePoll(chain ? load : null, 20000, [load]);
}
