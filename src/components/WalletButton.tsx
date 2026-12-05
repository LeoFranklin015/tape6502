'use client';
// Header wallet control: connect OKX Wallet on X Layer, then show the connected address.
import { useEffect, useState } from 'react';
import { useWallet, errText } from '@/lib/client/wallet-context';
import { useLang } from '@/lib/client/i18n';

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function WalletButton() {
  const { wallet, connect } = useWallet();
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    const w = window.okxwallet || window.ethereum;
    if (!w || wallet) return;
    w.request({ method: 'eth_accounts' }).then((a) => { if (Array.isArray(a) && a.length) connect().catch(() => {}); }).catch(() => {});
  }, [wallet, connect]);

  useEffect(() => { if (!err) return; const id = setTimeout(() => setErr(''), 6000); return () => clearTimeout(id); }, [err]);

  if (wallet) {
    return (
      <span className="wallet-on" title={`${wallet.kind} · ${wallet.address}`}>
        <span className="wallet-dot" aria-hidden="true" />
        <span className="wallet-net">X Layer</span>
        <span className="wallet-addr">{short(wallet.address)}</span>
      </span>
    );
  }
  const go = async () => {
    setBusy(true); setErr('');
    try { await connect(); } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  return (
    <span className="wallet">
      <button type="button" className="btn btn-s wallet-btn" onClick={go} disabled={busy}>
        {busy ? t('Connecting…', '连接中…') : t('Connect wallet', '连接钱包')}
      </button>
      {err && <span className="wallet-err" role="alert">{err}</span>}
    </span>
  );
}
