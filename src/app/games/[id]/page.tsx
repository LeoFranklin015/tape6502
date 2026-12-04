import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageShell } from '@/components/PageShell';
import { GameStation } from '@/components/play/GameStation';
import { Controls } from '@/components/play/Controls';
import { LocalGame } from '@/components/play/LocalGame';
import { T } from '@/lib/client/i18n';
import { CARTS, cartInfo } from '@/lib/engine/carts';
import { HELP, LOCAL_HINT } from '@/lib/games';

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
      {!c ? <LocalGame><Controls two={false} /></LocalGame> : <GameStation base={base} tids="auto">
        <div>
          <h2 className="h3"><T k="howTo">How to play</T></h2>
          <p>{base.hint}</p>
          {base.two && <p className="hint">{base.two}</p>}
        </div>
        <Controls two={!!c?.two} />
        {(
          <div className="links">
            <Link className="btn btn-2 btn-s" href={`/embed/${id}`} target="_blank"><T k="embedOpen">Open the embed player</T></Link>
            <Link className="btn btn-2 btn-s" href={`/studio?src=${id}`}><T k="viewSrc">View source in Studio</T></Link>
          </div>
        )}
      </GameStation>}
    </PageShell>
  );
}
