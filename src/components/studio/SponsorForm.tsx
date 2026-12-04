'use client';
// Open a free-entry tournament on any store cartridge, with the prize paid into the arcade up front.
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { useWallet, errText } from '@/lib/client/wallet-context';
import { useChainClients, usePoll } from '@/lib/client/chain-hooks';
import { cartInfo } from '@/lib/engine/carts';
import { T, useLang } from '@/lib/client/i18n';

/** `initial` is a store cartridge id, or a built-in game id matched to its store cartridge by title. */
export function SponsorForm({ initial }: { initial: string | null }) {
  const chain = useChainClients();
  const { connect } = useWallet();
  const { t } = useLang();
  const load = useCallback(() => chain!.store.carts(), [chain]);
  const { data: carts } = usePoll(chain ? load : null, 60000, [load]);
  const [pick, setPick] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [prize, setPrize] = useState('0.001');
  const [days, setDays] = useState('7');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; id?: number } | null>(null);

  const wanted = initial && /^\d+$/.test(initial) ? Number(initial) : carts?.find((c) => c.name === cartInfo(initial ?? '')?.title)?.id;
  const cart = pick ?? (wanted !== undefined ? String(wanted) : carts?.length ? '0' : '');
  const title = carts?.find((c) => String(c.id) === cart)?.name ?? '';

  const sponsor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chain || cart === '') return;
    setBusy(true); setMsg(null);
    try {
      const w = await connect();
      const id = await chain.store.sponsor(w, Number(cart), (name || `${title} Cup`).slice(0, 40), prize, Number(days));
      setMsg({ ok: true, text: t(`Tournament #${id} is open.`, `锦标赛 #${id} 已开放。`), id });
    } catch (err) { setMsg({ ok: false, text: errText(err) }); }
    setBusy(false);
  };

  return (
    <section className="agent" id="sponsor" aria-labelledby="spH">
      <h2 className="h3" id="spH"><T k="spH">Sponsor a tournament</T></h2>
      <p><T k="spLine">Pick any store cartridge and fund the prize. Entry is free for players, scores are verified on chain and the best score takes the prize.</T></p>
      <form className="form" onSubmit={sponsor}>
        <label className="field"><span className="field-label">{t('Cartridge', '卡带')}</span><select value={cart} onChange={(e) => setPick(e.target.value)} disabled={!carts}>
          {!carts && <option value="">{t('Loading…', '加载中…')}</option>}
          {carts?.map((c) => <option key={c.id} value={c.id}>#{c.id} {c.name}</option>)}
        </select></label>
        <label className="field"><span className="field-label">{t('Tournament name', '锦标赛名称')}</span><input placeholder={title ? `${title} Cup` : ''} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field"><span className="field-label">{t('Prize (OKB)', '奖金（OKB）')}</span><input inputMode="decimal" pattern="\d*(\.\d{0,18})?" value={prize} onChange={(e) => setPrize(e.target.value)} title={t('Prize in OKB', '奖金（OKB）')} /></label>
        <label className="field"><span className="field-label">{t('Duration (days)', '持续天数')}</span><input inputMode="decimal" pattern="\d*(\.\d+)?" value={days} onChange={(e) => setDays(e.target.value)} title={t('Length in days', '持续天数')} /></label>
        <button type="submit" className="btn btn-1 btn-s" disabled={busy || !carts}>{busy ? t('Confirm in wallet…', '请在钱包中确认…') : t('Sponsor', '赞助')}</button>
      </form>
      <p className="fine">{t('Prize in OKB and length in days. Players post a 0.0002 OKB bond with each score claim; challenges run 10 minutes.', '奖金单位 OKB，时长单位天。玩家每次提交分数需押 0.0002 OKB 保证金；挑战期 10 分钟。')}</p>
      {msg && <p className={`fine ${msg.ok ? 'ok' : 'bad'}`} role="status">{msg.text} {msg.id !== undefined && <Link href={`/tournaments/${msg.id}`}>{t('Open it', '查看')}</Link>}</p>}
    </section>
  );
}
