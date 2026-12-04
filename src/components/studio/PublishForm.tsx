'use client';
// Put the current build on sale: the ROM is stored on X Layer and 85% of each sale goes to the publishing wallet.
import Link from 'next/link';
import { useState } from 'react';
import { useWallet, errText } from '@/lib/client/wallet-context';
import { chainClients } from '@/lib/client/chain-hooks';
import { T, useLang } from '@/lib/client/i18n';

export function PublishForm({ name, build }: { name: string; build(): Promise<Uint8Array | null> }) {
  const { connect } = useWallet();
  const { t } = useLang();
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('0');
  const [supply, setSupply] = useState('0');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; id?: number } | null>(null);

  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const rom = await build();
    if (!rom) return setMsg({ ok: false, text: t('Fix the assembly errors first.', '请先修正汇编错误。') });
    setBusy(true);
    try {
      const w = await connect();
      const { store } = await chainClients();
      const id = await store.publish(w, (title || name).slice(0, 40), rom, price, Number(supply));
      setMsg({ ok: true, text: t(`Published as cartridge #${id}. You receive 85% of every sale.`, `已上架，编号 #${id}。每笔销售你获得 85%。`), id });
    } catch (err) { setMsg({ ok: false, text: errText(err) }); }
    setBusy(false);
  };

  return (
    <section className="agent" id="publish" aria-labelledby="pubH">
      <h2 className="h3" id="pubH"><T k="pubH">Publish to the store</T></h2>
      <p><T k="pubLine">Assembles the editor&apos;s code and stores the ROM on X Layer. Anyone can play it; buyers pay you directly, and it can host tournaments.</T></p>
      <form className="form" onSubmit={publish}>
        <label className="field"><span className="field-label">{t('Name', '名称')}</span><input placeholder={name} maxLength={40} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="field"><span className="field-label">{t('Price (OKB)', '价格（OKB）')}</span><input placeholder="0 = free" inputMode="decimal" pattern="\d*(\.\d{0,18})?" value={price} onChange={(e) => setPrice(e.target.value)} title={t('Price in OKB, 0 for free', '价格（OKB），0 表示免费')} /></label>
        <label className="field"><span className="field-label">{t('Supply', '份数')}</span><input placeholder="0 = unlimited" inputMode="numeric" pattern="\d*" value={supply} onChange={(e) => setSupply(e.target.value)} title={t('Copies for sale, 0 for unlimited', '出售份数，0 表示不限')} /></label>
        <button type="submit" className="btn btn-1 btn-s" disabled={busy}>{busy ? t('Confirm in wallet…', '请在钱包中确认…') : t('Publish', '上架')}</button>
      </form>
      <p className="fine">{t('Price in OKB (0 = free) and copies for sale (0 = unlimited). You pay only gas.', '价格单位 OKB（0 = 免费），份数（0 = 不限量）。只需支付 gas。')}</p>
      {msg && <p className={`fine ${msg.ok ? 'ok' : 'bad'}`} role="status">{msg.text} {msg.id !== undefined && <Link href={`/store/${msg.id}`}>{t('Open it in the store', '在商店中查看')}</Link>}</p>}
    </section>
  );
}
