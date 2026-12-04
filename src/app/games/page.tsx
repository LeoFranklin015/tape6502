import type { Metadata } from 'next';
import Link from 'next/link';
import { PageShell } from '@/components/PageShell';
import { GameCard } from '@/components/GameCard';
import { T } from '@/lib/client/i18n';
import { CARTS } from '@/lib/engine/carts';

export const metadata: Metadata = {
  title: 'Games',
  description: '13 original cartridges running on a 6502 built from 2,978 TapeOut NAND gates. Play in the browser, then claim scores on X Layer.',
  alternates: { canonical: '/games' },
};

export default function Games() {
  return (
    <PageShell
      title={<T k="navGames">Games</T>}
      lead={<T k="gamesLead">Every cartridge runs gate by gate on the Tape6502 netlist taped out on X Layer. Pick one to play, see its tournaments and leaderboard.</T>}
    >
      <ul className="carts carts-l">{CARTS.map((c) => <GameCard key={c.id} c={c} />)}</ul>
      <p className="more"><T k="ownCart">Built your own?</T> <Link href="/games/local"><T k="playLocal">Play your Studio cartridge</T></Link> · <Link href="/studio"><T k="studio">Open Studio</T></Link></p>
    </PageShell>
  );
}
