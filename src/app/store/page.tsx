import type { Metadata } from 'next';
import Link from 'next/link';
import { PageShell } from '@/components/PageShell';
import { StoreList } from '@/components/store/StoreList';
import { T } from '@/lib/client/i18n';
import { readCarts } from '@/lib/server/chainread';

export const revalidate = 30;

export const metadata: Metadata = {
  title: 'Cartridge store',
  description: 'Cartridges published on X Layer. ROMs live on chain, 85% of each sale goes to the developer, and any cartridge can host a tournament.',
  alternates: { canonical: '/store' },
};

export default async function StorePage() {
  const seed = await readCarts();
  return (
    <PageShell title={<T k="navStore">Store</T>} lead={<T k="storeLead">Cartridges published on X Layer. The ROM lives on chain, 85% of every sale goes to its developer, and any cartridge can host a tournament.</T>}>
      <StoreList seed={seed} />
      <p className="more"><T k="publishCta">Made a game?</T> <Link href="/studio#publish"><T k="publishLink">Publish it from the Studio</T></Link></p>
    </PageShell>
  );
}
