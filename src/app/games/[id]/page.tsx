import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageShell } from '@/components/PageShell';
import { GameStation } from '@/components/play/GameStation';
import { HelpTabs } from '@/components/play/HelpTabs';
import { LocalGame } from '@/components/play/LocalGame';
import { T } from '@/lib/client/i18n';
import { CARTS, cartInfo } from '@/lib/engine/carts';
import { HELP, LOCAL_HINT } from '@/lib/games';
import { JsonLd } from '@/components/JsonLd';
import { SITE_URL } from '@/lib/site';

type Props = { params: Promise<{ id: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => [...CARTS.map((c) => ({ id: c.id })), { id: 'local' }];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const c = cartInfo(id);
  const title = c ? c.title : 'Your cartridge';
  return {
    title,
    description: c ? `${c.title} (${c.genre}) running on a 6502 built from 2,978 NAND gates. ${HELP[id].hint}` : 'Play the cartridge you built in Tape6502 Studio.',
    alternates: { canonical: `/games/${id}` },
    openGraph: { images: c ? [`/assets/thumbs/${id}.png`] : undefined },
    robots: c ? undefined : { index: false },
  };
}

export default async function Game({ params }: Props) {
  const { id } = await params;
  const c = cartInfo(id);
  if (!c && id !== 'local') notFound();
  const help = HELP[id];
  const base = { id, title: c?.title ?? 'Your cartridge', hint: help?.hint ?? LOCAL_HINT, two: help?.two };
  return (
    <PageShell
      title={base.title}
      lead={c ? <><T k={`g_${id}`}>{c.genre}</T>{c.two && <> · <T k="twoP">1–2 players</T></>}</> : <T k="localLead">Your own cartridge from the Studio, running on the same gates.</T>}
      crumbs={[{ href: '/games', k: 'navGames', en: 'Games' }]}
    >
      {c && <JsonLd data={{
        '@type': 'VideoGame', name: c.title, genre: c.genre, url: `${SITE_URL}/games/${id}`, image: `${SITE_URL}/assets/thumbs/${id}.png`,
        description: help.hint, playMode: c.two ? ['SinglePlayer', 'MultiPlayer'] : 'SinglePlayer', numberOfPlayers: { '@type': 'QuantitativeValue', minValue: 1, maxValue: c.two ? 2 : 1 },
        gamePlatform: 'Web browser (Tape6502, a 6502 built from 2,978 NAND gates)', applicationCategory: 'Game', operatingSystem: 'Any', isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
      }} />}
      {!c ? <LocalGame><HelpTabs hint={base.hint} twoPlayer={false} /></LocalGame> : (
        <GameStation base={base} tids="auto" links={<>
          <Link className="btn-text" href={`/embed/${id}`} target="_blank"><T k="embedOpen">Open the embed player</T></Link>
          <Link className="btn-text" href={`/studio?src=${id}`}><T k="viewSrc">View source in Studio</T></Link>
        </>}>
          <HelpTabs hint={base.hint} two={base.two} twoPlayer={!!c.two} />
        </GameStation>
      )}
    </PageShell>
  );
}
