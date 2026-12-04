import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageShell } from '@/components/PageShell';
import { ChainTitle } from '@/components/ChainTitle';
import { TournamentDetail } from '@/components/tournaments/TournamentDetail';
import { readTournament } from '@/lib/server/chainread';

type Props = { params: Promise<{ id: string }> };
const parse = (s: string): number | null => (/^\d{1,6}$/.test(s) ? Number(s) : null);

/** The page is cached and re-read from X Layer at most every 30 s; the client polls live values on top. */
export const revalidate = 30;
export const generateStaticParams = (): { id: string }[] => [];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const n = parse(id);
  const seed = n === null ? null : await readTournament(n);
  const name = seed && seed !== 'missing' ? seed.name : `Tournament #${id}`;
  return {
    title: name,
    description: seed && seed !== 'missing'
      ? `${seed.name}: a free on-chain ${seed.game ?? 'Tape6502'} tournament on X Layer. Scores are replayed and any dispute is settled by a 6502 built from 2,978 NAND gates.`
      : undefined,
    alternates: { canonical: `/tournaments/${id}` },
  };
}

export default async function TournamentPage({ params }: Props) {
  const id = parse((await params).id);
  if (id === null) notFound();
  const seed = await readTournament(id);
  if (seed === 'missing') notFound();
  return (
    <PageShell title={seed ? seed.name : <ChainTitle kind="tournament" id={id} />} crumbs={[{ href: '/tournaments', k: 'navTour', en: 'Tournaments' }]}>
      <TournamentDetail id={id} seed={seed} />
    </PageShell>
  );
}
