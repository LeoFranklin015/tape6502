'use client';
// One on-chain cartridge: play its ROM straight from the store contract, buy a copy and see its tournaments.
import Link from 'next/link';
import { useCallback, useEffect, useState, useRef } from 'react';
import { ethers } from 'ethers';
import { GameStation } from '@/components/play/GameStation';
import { HelpTabs } from '@/components/play/HelpTabs';
import { BuyButton } from './BuyButton';
import { useChainClients } from '@/lib/client/chain-hooks';
import { useWallet, errText } from '@/lib/client/wallet-context';
import { formatPrice, reviveCart, type StoreCart } from '@/lib/client/store';
import type { CartSeed } from '@/lib/server/chainread';
import { short } from '@/lib/client/arcade';
import { builtinOf } from '@/lib/client/catalog';
import { HELP, LOCAL_HINT } from '@/lib/games';
import { addressUrl, CHAIN } from '@/lib/site';
import { T, useLang } from '@/lib/client/i18n';

export function StoreDetail({ id, seed }: { id: number; seed?: { cart: CartSeed; rom: string } | null }) {
  const chain = useChainClients();
  const { wallet } = useWallet();
  const { t } = useLang();
  const [cart, setCart] = useState<StoreCart | null>(() => (seed ? reviveCart(seed.cart) : null));
  const [rom, setRom] = useState<Uint8Array | null>(() => (seed ? ethers.getBytes(seed.rom) : null));
  const [err, setErr] = useState<string | null>(null);
  const me = wallet?.address;
  const refresh = useCallback(() => {
    if (!chain) return;
    chain.store.cart(id, me).then(setCart, (e) => setErr(errText(e)));
  }, [chain, id, me]);
  // A purchase may connect the wallet first, so the callback must read the latest address, not the one at render.
  const latest = useRef(refresh);
  useEffect(() => { latest.current = refresh; }, [refresh]);
  useEffect(() => {
    if (!chain) return;
    if (seed) { refresh(); return; }
    let live = true;
    Promise.all([chain.store.count(), chain.store.rom(id).catch(() => null)]).then(([n, r]) => {
      if (!live) return;
      if (id >= n) setErr('missing'); else { setRom(r); refresh(); }
    }, (e) => live && setErr(errText(e)));
    return () => { live = false; };
  }, [chain, id, refresh, seed]);

  if (err === 'missing') return <p className="hint">{t(`Cartridge #${id} is not in the store.`, `商店中没有卡带 #${id}。`)} <Link href="/store">{t('Back to the store', '返回商店')}</Link></p>;
  if (!cart || !rom) return <p className={err ? 'hint bad' : 'hint'}>{err ?? t('Loading the cartridge from X Layer…', '正在从 X Layer 读取卡带…')}</p>;

  const b = builtinOf(cart);
  const help = b ? HELP[b.id] : undefined;
  const base = { id: b?.id ?? 'local', title: cart.name, bytes: rom, hint: help?.hint ?? LOCAL_HINT, two: help?.two };
  return (
    <GameStation base={base} tids={{ store: id }}
      links={b && <Link className="btn-text" href={`/games/${b.id}`}>{t('Game page', '游戏页面')}</Link>}>
      <div className="tour-summary">
        <dl className="tour-meta">
          <div><dt><T k="dev">Developer</T></dt><dd className="mono"><a href={addressUrl(cart.dev)} target="_blank" rel="noopener">{me && cart.dev.toLowerCase() === me.toLowerCase() ? t('You', '你') : short(cart.dev)}</a></dd></div>
          <div><dt><T k="aPrice">Price</T></dt><dd className="mono">{formatPrice(cart.price)}</dd></div>
          <div><dt><T k="sold">Sold</T></dt><dd className="mono">{cart.sold}{cart.supply ? ` / ${cart.supply}` : ''}</dd></div>
        </dl>
        <div className="actions">{chain ? <BuyButton store={chain.store} cart={cart} onBought={() => latest.current()} onError={setErr} /> : <div className="skel skel-btn" />}</div>
        <p className="hint">{t('85% of every sale goes straight to the developer; 15% funds the arcade. The ROM is stored on X Layer: ', '每笔销售的 85% 直接归开发者，15% 用于街机运营。ROM 存储在 X Layer 上：')}<span className="mono">{cart.romSize.toLocaleString()}</span> {t('bytes', '字节')}, <a href={addressUrl(CHAIN.store!)} target="_blank" rel="noopener">{t('store contract', '商店合约')}</a>.</p>
        {err && <p className="hint bad">{err}</p>}
      </div>
      <HelpTabs hint={base.hint} two={help?.two} twoPlayer={!!b?.two} folded />
    </GameStation>
  );
}
