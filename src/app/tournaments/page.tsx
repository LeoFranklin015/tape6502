import type { Metadata } from 'next';
import Link from 'next/link';
import { PageShell } from '@/components/PageShell';
import { TournamentList } from '@/components/tournaments/TournamentList';
import { T } from '@/lib/client/i18n';

export const metadata: Metadata = {
  title: 'Tournaments',
  description: 'Free-entry score tournaments on X Layer. Scores are optimistic claims; disputes are settled by bisecting to one CPU cycle and running it on the TapeOut circuit.',
  alternates: { canonical: '/tournaments' },
};

export default function Tournaments() {
  return (
    <PageShell title={<T k="navTour">Tournaments</T>} lead={<T k="tourLead">Free entry, prizes in OKB. Every score is a claim anyone can challenge; a dispute is settled by running the one contested CPU cycle on the TapeOut circuit.</T>}>
      <TournamentList />
      <p className="more"><T k="sponsorCta">Want your game in a tournament?</T> <Link href="/studio#sponsor"><T k="sponsorLink">Sponsor one from the Studio</T></Link></p>
    </PageShell>
  );
}
