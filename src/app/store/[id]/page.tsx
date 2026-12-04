import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageShell } from '@/components/PageShell';
import { ChainTitle } from '@/components/ChainTitle';
import { StoreDetail } from '@/components/store/StoreDetail';
import { readCart } from '@/lib/server/chainread';

export const revalidate = 30;
export const generateStaticParams = (): { id: string }[] => [];

type Props = { params: Promise<{ id: string }> };
const parse = (s: string): number | null => (/^\d{1,6}$/.test(s) ? Number(s) : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const n = parse(id);
  const seed = n === null ? null : await readCart(n);
  const c = seed && seed !== 'missing' ? seed.cart : null;
  return {
    title: c ? c.name : `Store cartridge #${id}`,
    description: c ? `${c.name}: a 6502 cartridge stored on X Layer (${c.romSize} bytes). Play it free in the browser on a CPU built from 2,978 NAND gates; 85% of each sale goes to its developer.` : undefined,
    alternates: { canonical: `/store/${id}` },
  };
}

export default async function StoreCartPage({ params }: Props) {
  const id = parse((await params).id);
  if (id === null) notFound();
  const seed = await readCart(id);
  if (seed === 'missing') notFound();
  return (
    <PageShell title={<ChainTitle kind="store" id={id} initial={seed?.cart.name} />} crumbs={[{ href: '/store', k: 'navStore', en: 'Store' }]}>
      <StoreDetail id={id} seed={seed} />
    </PageShell>
  );
}
