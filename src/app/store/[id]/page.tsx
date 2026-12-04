import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageShell } from '@/components/PageShell';
import { ChainTitle } from '@/components/ChainTitle';
import { StoreDetail } from '@/components/store/StoreDetail';

type Props = { params: Promise<{ id: string }> };
const parse = (s: string): number | null => (/^\d{1,6}$/.test(s) ? Number(s) : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `Store cartridge #${id}`, alternates: { canonical: `/store/${id}` } };
}

export default async function StoreCartPage({ params }: Props) {
  const id = parse((await params).id);
  if (id === null) notFound();
  return (
    <PageShell title={<ChainTitle kind="store" id={id} />} crumbs={[{ href: '/store', k: 'navStore', en: 'Store' }]}>
      <StoreDetail id={id} />
    </PageShell>
  );
}
