'use client';
// One on-chain cartridge: play its ROM straight from the store contract, buy a copy and see its tournaments.
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { GameStation } from '@/components/play/GameStation';
import { Controls } from '@/components/play/Controls';
import { BuyButton } from './BuyButton';
import { useChainClients } from '@/lib/client/chain-hooks';
import { useWallet, errText } from '@/lib/client/wallet-context';
import { formatPrice, type StoreCart } from '@/lib/client/store';
import { short } from '@/lib/client/arcade';
import { builtinOf } from '@/lib/client/catalog';
import { HELP, LOCAL_HINT } from '@/lib/games';
import { addressUrl, CHAIN } from '@/lib/site';
import { T, useLang } from '@/lib/client/i18n';

export function StoreDetail({ id }: { id: number }) {
  const chain = useChainClients();
  const { wallet } = useWallet();
  const { t } = useLang();
  const [cart, setCart] = useState<StoreCart | null>(null);
  const [rom, setRom] = useState<Uint8Array | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const me = wallet?.address;
  const refresh = useCallback(() => {
    if (!chain) return;
    chain.store.cart(id, me).then(setCart, (e) => setErr(errText(e)));
  }, [chain, id, me]);
  useEffect(() => {
    if (!chain) return;
    let live = true;
    Promise.all([chain.store.count(), chain.store.rom(id).catch(() => null)]).then(([n, r]) => {
      if (!live) return;
      if (id >= n) setErr('missing'); else { setRom(r); refresh(); }
    }, (e) => live && setErr(errText(e)));
    return () => { live = false; };
  }, [chain, id, refresh]);

  if (err === 'missing') return <p className="hint">{t(`Cartridge #${id} is not in the store.`, `商店中没有卡带 #${id}。`)} <Link href="/store">{t('Back to the store', '返回商店')}</Link></p>;
  if (!cart || !rom || !chain) return <p className={err ? 'hint bad' : 'hint'}>{err ?? t('Loading the cartridge from X Layer…', '正在从 X Layer 读取卡带…')}</p>;

  const b = builtinOf(cart);
  const help = b ? HELP[b.id] : undefined;
  const base = { id: b?.id ?? 'local', title: cart.name, bytes: rom, hint: help?.hint ?? LOCAL_HINT, two: help?.two };
  return (
    <GameStation base={base} tids={{ store: id }}>
      <div className="store">
        <div className="tour"><div className="row">
          <div><p className="label"><T k="dev">Developer</T></p><div className="value mono"><a href={addressUrl(cart.dev)} target="_blank" rel="noopener">{me && cart.dev.toLowerCase() === me.toLowerCase() ? t('You', '你') : short(cart.dev)}</a></div></div>
          <div><p className="label"><T k="aPrice">Price</T></p><div className="value mono">{formatPrice(cart.price)}</div></div>
          <div><p className="label"><T k="sold">Sold</T></p><div className="value mono">{cart.sold}{cart.supply ? ` / ${cart.supply}` : ''}</div></div>
        </div></div>
        <div className="actions"><BuyButton store={chain.store} cart={cart} onBought={refresh} onError={setErr} /></div>
        <p className="hint">{t('85% of every sale goes straight to the developer; 15% funds the arcade. The ROM is stored on X Layer: ', '每笔销售的 85% 直接归开发者，15% 用于街机运营。ROM 存储在 X Layer 上：')}{cart.romSize.toLocaleString()} {t('bytes', '字节')}, <a href={addressUrl(CHAIN.store!)} target="_blank" rel="noopener">{t('store contract', '商店合约')}</a>.</p>
        {err && <p className="hint bad">{err}</p>}
      </div>
      {help && <div><h2 className="h3"><T k="howTo">How to play</T></h2><p>{help.hint}</p>{help.two && <p className="hint">{help.two}</p>}</div>}
      <Controls two={!!b?.two} />
      {b && <p className="links"><Link className="btn btn-2 btn-s" href={`/games/${b.id}`}>{t('Game page', '游戏页面')}</Link></p>}
    </GameStation>
  );
}
