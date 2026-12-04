import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EmbedPlayer } from '@/components/play/EmbedPlayer';
import { CARTS, cartInfo } from '@/lib/engine/carts';
import { HELP } from '@/lib/games';
import { SITE_URL } from '@/lib/site';

type Props = { params: Promise<{ id: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => CARTS.map((c) => ({ id: c.id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const c = cartInfo(id)!;
  const url = `${SITE_URL}/embed/${id}`;
  return {
    title: `${c.title} on Tape6502`,
    description: `Play ${c.title} on a 6502 built from 2,978 NAND gates, taped out on X Layer.`,
    alternates: { canonical: `/games/${id}` },
    twitter: { card: 'player', players: { playerUrl: url, streamUrl: url, width: 480, height: 640 }, images: [`/assets/thumbs/${id}.png`] },
  };
}

export default async function Embed({ params }: Props) {
  const { id } = await params;
  const c = cartInfo(id);
  if (!c) notFound();
  return <EmbedPlayer cart={{ id, title: c.title, hint: HELP[id].hint, two: HELP[id].two }} />;
}
