'use client';
import { useState } from 'react';
import { formatPrice, soldOut, type Store, type StoreCart } from '@/lib/client/store';
import { useWallet, errText } from '@/lib/client/wallet-context';
import { useLang } from '@/lib/client/i18n';

/** Buy (or collect, when free) one copy; 85% of the price goes straight to the developer. */
export function BuyButton({ store, cart, onBought, onError }: { store: Store; cart: StoreCart; onBought(): void; onError(msg: string): void }) {
  const { connect } = useWallet();
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  if (cart.owned) return <button type="button" disabled>{t('Owned', '已拥有')}{cart.owned > 1 ? ` ×${cart.owned}` : ''}</button>;
  if (soldOut(cart)) return <button type="button" disabled>{t('Sold out', '已售罄')}</button>;
  const buy = async () => {
    setBusy(true);
    try { await store.buy(await connect(), cart); onBought(); } catch (e) { onError(`Buy failed: ${errText(e)}`); }
    setBusy(false);
  };
  return <button type="button" className="btn btn-1" onClick={buy} disabled={busy}>{busy ? t('Confirm in wallet…', '请在钱包中确认…') : cart.price ? `${t('Buy', '购买')} ${formatPrice(cart.price)}` : t('Collect (free)', '免费领取')}</button>;
}
