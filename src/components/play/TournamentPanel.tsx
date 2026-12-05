'use client';
// A tournament on X Layer: prize, time left, entry with an on-chain seed, score claims and the live leaderboard,
// including bisection disputes. Answers dispute steps for the connected wallet's claims while the page is open.
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ethers } from 'ethers';
import { Prover, short, type Arcade, type ClaimRow, type Entry, type TournamentInfo } from '@/lib/client/arcade';
import { usePoll } from '@/lib/client/chain-hooks';
import { useWallet, errText } from '@/lib/client/wallet-context';
import { loadChip } from '@/lib/client/assets';
import { isFork } from '@/lib/engine/chain';
import { CHAIN } from '@/lib/site';
import { T, useLang } from '@/lib/client/i18n';
import type { Run } from '@/lib/client/player';
import type { LogFn } from './useLog';

export const timeLeft = (t: TournamentInfo, now: number): string => {
  const left = t.end - now;
  return t.finalized ? 'finished' : left > 0 ? `${Math.floor(left / 86400) ? `${Math.floor(left / 86400)}d ` : ''}${Math.floor((left % 86400) / 3600)}h ${Math.floor((left % 3600) / 60)}m` : 'closed';
};

interface Props {
  /** null until the contract ABIs have loaded; the card then shows the server's values. */
  arcade: Arcade | null;
  tid: number;
  /** Display name of the tournament's game. */
  game: string;
  log: LogFn;
  /** A finished run held for submission, from the console. */
  run: Run | null;
  /** The chain picked a seed: load this cartridge and seed into the console. */
  onEntry(entry: Entry): void;
  /** The held run was claimed or abandoned; the console may continue. */
  onDone(): void;
  link?: boolean;
  /** Values read by the server, shown until the first poll answers. */
  initial?: { t: TournamentInfo; now: number };
}

interface Snapshot { t: TournamentInfo; rows: ClaimRow[]; now: number; tries: { left: number; max: number } | null; credit: bigint }

export function TournamentPanel({ arcade, tid, game, log, run, onEntry, onDone, link, initial }: Props) {
  const { wallet, connect } = useWallet();
  const { t: tr } = useLang();
  const [entry, setEntry] = useState<Entry | null>(null);
  const [busy, setBusy] = useState<'' | 'enter' | 'submit' | 'cheat' | 'finalize' | 'withdraw'>('');
  const prover = useRef<Prover | null>(null);
  const defending = useRef(false);
  const watch = useRef<{ id: number; st: number } | null>(null);
  const address = wallet?.address;

  const load = useCallback(async (): Promise<Snapshot> => {
    const a = arcade!;
    const [t, now] = await Promise.all([a.tournament(tid), a.now()]);
    const [rows, tries, credit] = await Promise.all([
      a.claims(t, now), address ? a.triesLeft(tid, address) : Promise.resolve(null), address ? a.credit(address) : Promise.resolve(0n),
    ]);
    return { t, rows, now, tries, credit };
  }, [arcade, tid, address]);
  const { data, error, refresh } = usePoll(arcade ? load : null, 3000, [load]);

  useEffect(() => () => prover.current?.terminate(), []);
  const getProver = () => (prover.current ??= new Prover());

  useEffect(() => {
    if (!data || !wallet || !arcade) return;
    for (const c of data.rows) {
      if (c.st === 2 && c.turn === 0 && c.player.toLowerCase() === wallet.address.toLowerCase() && !defending.current) {
        defending.current = true;
        arcade.defend(wallet, getProver(), c).catch((e) => log(`Dispute answer failed: ${errText(e)}`, 'bad')).finally(() => { defending.current = false; });
      }
      const w = watch.current;
      if (w && w.id === c.id && w.st === 0) { w.st = -1; log(`The cheater claimed ${c.score} (claim #${c.id}). The referee replays it and disputes it if it is wrong.`, 'bad'); }
      if (w && w.id === c.id && c.st >= 3 && w.st !== c.st) {
        w.st = c.st;
        log(`Referee settled claim #${c.id}: ${c.st === 4 ? 'rejected. The disputed cycle was executed by the TapeOut circuit and the cheater lost the bond' : 'verified'}.`, c.st === 4 ? 'ok' : '');
      }
    }
  }, [data, wallet, arcade, log]);

  const enter = async () => {
    if (!arcade) return;
    setBusy('enter');
    try {
      const w = await connect();
      log('Entering the tournament. The chain picks your random seed...');
      const e = await arcade.enter(w, tid);
      setEntry(e);
      log(`Entry #${e.id}, seed 0x${e.seed.toString(16)} from block ${e.block}. Your run counts from now: press Space.`, 'ok');
      onEntry(e);
      refresh();
    } catch (e) { log(`Enter failed: ${errText(e)}`, 'bad'); }
    setBusy('');
  };

  const submit = async () => {
    if (!entry || !run || !data || !arcade) return;
    setBusy('submit');
    try {
      const w = await connect();
      log(`Replaying your ${run.cycles.toLocaleString()} cycles to build the claim...`);
      const r = await arcade.claim(w, getProver(), data.t, await loadChip(), entry, run);
      log(`Score ${r.score} claimed on X Layer as claim #${r.claimId}. Anyone can challenge it for ${data.t.challengeWindow / 60} min.`, 'ok');
      setEntry(null); onDone(); refresh();
    } catch (e) { log(`Submit failed: ${errText(e)}`, 'bad'); }
    setBusy('');
  };

  const cheat = async () => {
    setBusy('cheat');
    log('A cheater bot is playing a real game and will claim a fake score...');
    try {
      const res = await fetch('/demo/cheat', { method: 'POST', body: JSON.stringify({ tid }) });
      if (!res.ok) throw new Error(await res.text() || `HTTP ${res.status}`);
      const r = await res.json() as { next: number };
      watch.current = { id: r.next, st: 0 };
    } catch (e) { log(`Cheater failed: ${errText(e)}`, 'bad'); }
    setBusy('');
  };

  const finalize = async () => {
    if (!arcade) return;
    setBusy('finalize');
    try {
      await arcade.finalize(await connect(), tid);
      log('Tournament finalized: pending scores are verified, bonds returned and the prize credited to the winner.', 'ok');
      refresh();
    } catch (e) { log(`Finalize failed: ${errText(e)}`, 'bad'); }
    setBusy('');
  };

  const withdraw = async () => {
    if (!arcade) return;
    setBusy('withdraw');
    try {
      await arcade.withdraw(await connect());
      log(`Withdrew ${ethers.formatEther(data?.credit ?? 0n)} OKB to your wallet.`, 'ok');
      refresh();
    } catch (e) { log(`Withdraw failed: ${errText(e)}`, 'bad'); }
    setBusy('');
  };

  const t = data?.t ?? initial?.t;
  const now = data?.now ?? initial?.now ?? 0;
  const open = !!t && !t.finalized && t.end > now;
  const settle = !!data && !data.t.finalized && now >= data.t.end + data.t.challengeWindow;
  const disputed = !!data?.rows.some((r) => r.st === 2);
  const me = address?.toLowerCase();
  const scored = data?.rows.filter((r) => r.st !== 4).length ?? 0;
  return (
    <>
      <div className="tour-summary">
        {link && <p className="tour-name"><Link href={`/tournaments/${tid}`}>{t?.name ?? `#${tid}`}</Link><span className="hint"> · {game}</span></p>}
        <div className="tour-main">
          <div><p className="label"><T k="aPrize">Prize</T></p><p className="value mono">{t ? `${ethers.formatEther(t.prize)} OKB` : '–'}</p></div>
          <div><p className="label"><T k="aEnds">Ends in</T></p><p className={`value mono${open ? ' live' : ''}`}>{t && now ? timeLeft(t, now) : '–'}</p></div>
        </div>
        <dl className="tour-meta">
          <div><dt>{tr('Scores', '分数')}</dt><dd className="mono">{data ? scored : '–'}</dd></div>
          <div><dt>{tr('Bond', '保证金')}</dt><dd className="mono">{t ? `${ethers.formatEther(t.bond)} OKB` : '–'}</dd></div>
          <div><dt>{tr('Challenge window', '挑战期')}</dt><dd className="mono">{t ? `${Math.round(t.challengeWindow / 60)} min` : '–'}</dd></div>
        </dl>
        <div className="actions">
          {!entry && <button type="button" id="enter" className="btn btn-1" onClick={enter} disabled={!open || busy !== '' || (data?.tries?.left ?? 1) <= 0}>{busy === 'enter' ? tr('Entering…', '正在报名…') : open || !t ? tr('Enter tournament (free)', '报名锦标赛（免费）') : tr('Tournament closed', '锦标赛已结束')}</button>}
          {entry && run && <button type="button" className="btn btn-1" onClick={submit} disabled={busy !== ''}>{busy === 'submit' ? tr('Submitting…', '正在提交…') : tr(`Submit score ${run.score}`, `提交分数 ${run.score}`)}</button>}
          {entry && !run && <p className="hint">{tr(`Entry #${entry.id} is live: play the run in the console.`, `报名 #${entry.id} 已生效：请在控制台中完成本局。`)}</p>}
          {settle && <button type="button" className="btn btn-2 btn-s" onClick={finalize} disabled={busy !== '' || disputed} title={disputed ? tr('A dispute is still open', '仍有争议未结束') : undefined}>{busy === 'finalize' ? tr('Finalizing…', '正在结算…') : tr('Finalize and pay out', '结算并发放奖金')}</button>}
          {!!data?.credit && <button type="button" className="btn btn-2 btn-s" onClick={withdraw} disabled={busy !== ''}>{busy === 'withdraw' ? tr('Withdrawing…', '正在提取…') : tr(`Withdraw ${ethers.formatEther(data.credit)} OKB`, `提取 ${ethers.formatEther(data.credit)} OKB`)}</button>}
          {open && isFork(CHAIN) && <button type="button" className="btn btn-2 btn-s" onClick={cheat} disabled={busy !== ''}>{tr('Send a cheater', '派出作弊者')}</button>}
        </div>
        <p className="hint">
          {wallet ? `${wallet.kind}: ${short(wallet.address)}${data?.tries ? ` · ${data.tries.left} of ${data.tries.max} entries left` : ''}` : tr('Entry is free; you pay only gas. Scores need OKX Wallet or another wallet on X Layer.', '报名免费，只需支付 gas。提交分数需要 OKX 钱包或其他 X Layer 钱包。')}
          {error && <span className="bad"> · {tr('Chain read failed, retrying', '链上读取失败，正在重试')}</span>}
        </p>
      </div>
      <div className="lb">
        <h2 className="h4">{tr('Leaderboard', '排行榜')}</h2>
        {!data ? <div aria-busy="true"><div className="skel skel-line" /><div className="skel skel-line" /><div className="skel skel-line w60" /></div>
          : !data.rows.length ? <div className="empty-state"><p>{tr('No scores yet.', '还没有分数。')}</p><p className="hint">{tr('Be the first to enter and submit a score.', '成为第一个报名并提交分数的人。')}</p></div>
          : <table className="board">
            <thead><tr><td>#</td><td>{tr('Player', '玩家')}</td><td>{tr('Score', '分数')}</td><td>{tr('Status', '状态')}</td></tr></thead>
            <tbody>
              {data.rows.map((r, i) => (
                <tr key={r.id} className={r.st === 4 ? 'rej' : ''}>
                  <td className="mono">{r.st === 4 ? '–' : i + 1}</td>
                  <td className="mono" title={r.player}>{short(r.player)}{me && r.player.toLowerCase() === me ? tr(' (you)', '（你）') : ''}</td>
                  <td className="mono">{r.score}</td>
                  <td>{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>}
      </div>
    </>
  );
}
