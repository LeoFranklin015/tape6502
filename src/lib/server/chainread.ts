// Server-side reads from X Layer for first paint: pages render with on-chain values already in the HTML.
import fs from 'node:fs';
import path from 'node:path';
import { cache } from 'react';
import { ethers } from 'ethers';
import { CHAIN } from '@/lib/site';
import { RPC_URL } from './rpc';

const abi = (n: string): ethers.InterfaceAbi => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'public/assets', `${n}.abi.json`), 'utf8'));
// X Layer's public node rejects JSON-RPC batches, so every call goes on its own.
const provider = () => new ethers.JsonRpcProvider(RPC_URL(), CHAIN.chainId, { staticNetwork: true, batchMaxCount: 1 });

/** A tournament as plain JSON (bigints as decimal strings), plus chain time and its game's store name. */
export interface TournamentSeed {
  id: number; name: string; prize: string; end: number; finalized: boolean; bond: string; challengeWindow: number;
  storeCart: number | null; game: string | null; now: number;
}

const within = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

/** null: the chain could not be read in time (the client loads it). 'missing': no such tournament. */
export const readTournament = cache(async (id: number): Promise<TournamentSeed | 'missing' | null> => {
  if (!CHAIN.arcade || !CHAIN.store) return null;
  try {
    return await within((async () => {
      const p = provider();
      const arcade = new ethers.Contract(CHAIN.arcade!, abi('arcade'), p);
      if (id >= Number(await arcade.tournamentCount())) return 'missing' as const;
      const [t, cartId, block] = await Promise.all([arcade.tournament(id), arcade.storeCartId(id), p.getBlock('latest')]);
      const storeCart = Number(cartId) ? Number(cartId) - 1 : null;
      const game = storeCart === null ? null : String((await new ethers.Contract(CHAIN.store!, abi('store'), p).cart(storeCart)).name);
      return {
        id, name: String(t.name), prize: t.prize.toString(), end: Number(t.end), finalized: Boolean(t.finalized), bond: t.bond.toString(),
        challengeWindow: Number(t.challengeWindow), storeCart, game, now: block!.timestamp,
      };
    })(), 5000);
  } catch { return null; }
});

/** A store cartridge as sent from the server; `price` is wei as a decimal string. */
export interface CartSeed { id: number; name: string; dev: string; price: string; supply: number; sold: number; romSize: number; romHash: string }

const cartSeed = async (store: ethers.Contract, id: number): Promise<CartSeed> => {
  const c = await store.cart(id);
  return { id, name: String(c.name), dev: String(c.dev), price: c.price.toString(), supply: Number(c.supply), sold: Number(c.sold), romSize: Number(c.romSize), romHash: String(c.romHash) };
};
const storeContract = () => new ethers.Contract(CHAIN.store!, abi('store'), provider());

export const readCarts = cache(async (): Promise<CartSeed[] | null> => {
  if (!CHAIN.store) return null;
  try {
    return await within((async () => {
      const s = storeContract();
      const n = Number(await s.cartCount());
      return Promise.all([...Array(n).keys()].map((i) => cartSeed(s, i)));
    })(), 6000);
  } catch { return null; }
});

/** One cartridge with its ROM as hex, or 'missing' if the id is past the end of the store. */
export const readCart = cache(async (id: number): Promise<{ cart: CartSeed; rom: string } | 'missing' | null> => {
  if (!CHAIN.store) return null;
  try {
    return await within((async () => {
      const s = storeContract();
      if (id >= Number(await s.cartCount())) return 'missing' as const;
      const [cart, rom] = await Promise.all([cartSeed(s, id), s.romOf(id)]);
      return { cart, rom: String(rom) };
    })(), 5000);
  } catch { return null; }
});

/** Every tournament, newest first; entrant counts and top scores are left to the client. */
export const readTournaments = cache(async (): Promise<TournamentSeed[] | null> => {
  if (!CHAIN.arcade) return null;
  try {
    const n = Number(await within(new ethers.Contract(CHAIN.arcade, abi('arcade'), provider()).tournamentCount(), 4000));
    const all = await Promise.all([...Array(n).keys()].map((i) => readTournament(i)));
    return all.every((t): t is TournamentSeed => !!t && t !== 'missing') ? all.reverse() : null;
  } catch { return null; }
});
