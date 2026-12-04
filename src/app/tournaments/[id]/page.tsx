import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageShell } from '@/components/PageShell';
import { ChainTitle } from '@/components/ChainTitle';
import { TournamentDetail } from '@/components/tournaments/TournamentDetail';

type Props = { params: Promise<{ id: string }> };
const parse = (s: string): number | null => (/^\d{1,6}$/.test(s) ? Number(s) : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `Tournament #${id}`, alternates: { canonical: `/tournaments/${id}` } };
}

export default async function TournamentPage({ params }: Props) {
  const id = parse((await params).id);
  if (id === null) notFound();
  return (
    <PageShell title={<ChainTitle kind="tournament" id={id} />} crumbs={[{ href: '/tournaments', k: 'navTour', en: 'Tournaments' }]}>
      <TournamentDetail id={id} />
    </PageShell>
  );
}
