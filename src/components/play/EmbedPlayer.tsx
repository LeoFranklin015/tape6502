'use client';
// The player for X cards and iframes: just the console, a game switcher and a link back to the full game page.
import { useRouter } from 'next/navigation';
import { GamePlayer, type PlayerCart } from './GamePlayer';
import { useLog } from './useLog';
import { CARTS } from '@/lib/engine/carts';

export function EmbedPlayer({ cart }: { cart: PlayerCart }) {
  const router = useRouter();
  const { log } = useLog();
  return (
    <GamePlayer cart={cart} log={log} embed
      top={(
        <>
          <a className="mark" href={`/games/${cart.id}`} target="_blank" rel="noopener">Tape6502</a>
          <label className="sel"><span className="sr">Game</span>
            <select value={cart.id} onChange={(e) => router.replace(`/embed/${e.target.value}`)}>
              {CARTS.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
        </>
      )} />
  );
}
