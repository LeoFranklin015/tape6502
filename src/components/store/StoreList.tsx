'use client';
import Link from 'next/link';
import { useCallback, useMemo } from 'react';
import { useChainClients, usePoll } from '@/lib/client/chain-hooks';
import { useWallet } from '@/lib/client/wallet-context';
import { formatPrice, reviveCart, soldOut } from '@/lib/client/store';
import type { CartSeed } from '@/lib/server/chainread';
import { short } from '@/lib/client/arcade';
import { thumbOf } from '@/lib/client/catalog';
import { useLang } from '@/lib/client/i18n';
import { Thumb } from '@/components/Thumb';

export function StoreList({ seed }: { seed?: CartSeed[] | null }) {
  const chain = useChainClients();
  const { wallet } = useWallet();
  const { t } = useLang();
  const me = wallet?.address;
  const load = useCallback(() => chain!.store.carts(me), [chain, me]);
  const { data: live, error } = usePoll(chain ? load : null, 30000, [load]);
  const first = useMemo(() => seed?.map(reviveCart) ?? null, [seed]);
  const data = live ?? first;
  if (!data) return <p className="hint">{error ? t('Could not reach X Layer, retrying…', '无法连接 X Layer，正在重试…') : t('Loading cartridges from X Layer…', '正在从 X Layer 读取卡带…')}</p>;
  if (!data.length) return <p className="hint">{t('No cartridges published yet.', '还没有发布的卡带。')}</p>;
  const one = data.every((c) => c.dev.toLowerCase() === data[0].dev.toLowerCase());
  const devName = (d: string) => (me && d.toLowerCase() === me.toLowerCase() ? t('you', '你') : short(d));
  return (
    <>
    {one && <p className="hint list-sub">{t('Developer', '开发者')} <span className="mono">{devName(data[0].dev)}</span> · {data.length} {t('cartridges', '款卡带')}</p>}
    <ul className="slist">
      {data.map((c) => {
        const thumb = thumbOf(c.name);
        return (
          <li key={c.id}>
            <Link className="sc" href={`/store/${c.id}`}>
              {thumb ? <Thumb src={thumb} size={64} /> : <span className="sc-blank" aria-hidden="true">#{c.id}</span>}
              <span className="sc-main">
                <b>{c.name}</b>
                <span className="hint"><span className="mono">#{c.id}</span>{!one && <> · {t('by', '开发者')} <span className="mono">{devName(c.dev)}</span></>} · <span className="mono">{c.romSize.toLocaleString()}</span> {t('bytes', '字节')}</span>
              </span>
              <span className="sc-end">
                <b className="mono">{formatPrice(c.price)}</b>
                <span className="hint">{c.owned ? t('Owned', '已拥有') : soldOut(c) ? t('Sold out', '已售罄') : c.supply ? `${c.sold}/${c.supply} ${t('sold', '已售')}` : `${c.sold} ${t('sold', '已售')}`}</span>
              </span>
              <span className="sc-go" aria-hidden="true">{c.owned ? t('Play', '游玩') : soldOut(c) ? t('View', '查看') : c.price ? t('Buy', '购买') : t('Get free', '免费领取')} →</span>
            </Link>
          </li>
        );
      })}
    </ul>
    </>
  );
}
