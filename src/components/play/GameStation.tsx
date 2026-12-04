'use client';
// A game page's working area: the console on the left; how to play, the game's tournaments and leaderboards on the right.
import Link from 'next/link';
import { useCallback, useState, type ReactNode } from 'react';
import { GamePlayer, type PlayerCart } from './GamePlayer';
import { TournamentPanel, timeLeft } from './TournamentPanel';
import { ethers } from 'ethers';
import { useLog } from './useLog';
import { useChainClients, usePoll } from '@/lib/client/chain-hooks';
import { cartFromFile } from '@/lib/client/assets';
import { LOCAL_HINT } from '@/lib/games';
import { TITLES } from '@/lib/engine/carts';
import { T, useLang } from '@/lib/client/i18n';
import type { Entry } from '@/lib/client/arcade';
import type { Player, Run } from '@/lib/client/player';

interface Props {
  base: PlayerCart;
  /** Which tournaments to show: fixed ids, those on one store cartridge, or 'auto' for every one running this game. */
  tids: number[] | { store: number } | 'auto';
  /** Extra side content (controls, facts). */
  children?: ReactNode;
  allowFiles?: boolean;
  /** Text links under the console (game page, Studio, store). */
  links?: ReactNode;
}

export function GameStation({ base, tids, children, allowFiles, links }: Props) {
  const { lines, log } = useLog();
  const { t } = useLang();
  const chain = useChainClients();
  const [cart, setCart] = useState<PlayerCart>(base);
  const [player, setPlayer] = useState<Player | null>(null);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [run, setRun] = useState<Run | null>(null);

  const listTournaments = useCallback(async () => {
    if (!chain) return [];
    const [all, carts, now] = await Promise.all([chain.arcade.tournaments(), chain.store.carts(), chain.arcade.now()]);
    const names = new Map(carts.map((c) => [c.id, c.name]));
    return all
      .map((x) => ({ ...x, now, game: x.storeCart === null ? 'uploaded cartridge' : names.get(x.storeCart) ?? `store cartridge #${x.storeCart}` }))
      .filter((x) => (tids === 'auto' ? x.game === base.title : Array.isArray(tids) ? tids.includes(x.id) : x.storeCart === tids.store));
  }, [chain, tids, base.title]);
  const { data: tours } = usePoll(chain ? listTournaments : null, 15000, [listTournaments]);
  const sponsorHref = Array.isArray(tids) ? '/studio#sponsor' : `/studio?sponsor=${typeof tids === 'object' ? tids.store : base.id}#sponsor`;
  const shown = tours?.find((x) => !x.finalized) ?? tours?.[0];

  const onEntry = useCallback((e: Entry) => {
    setEntry(e); setRun(null);
    setCart((c) => ({ ...c, bytes: e.cart, seed: e.seed, id: c.id === 'local' ? 'tournament' : c.id }));
  }, []);
  const onDone = useCallback(() => { setEntry(null); setRun(null); player?.release(); }, [player]);
  const onGameOver = useCallback((r: Run) => { if (!entry) return false; setRun(r); return true; }, [entry]);
  const onDropFile = useCallback(async (f: File) => {
    if (entry) return log('Finish your tournament run first.', 'bad');
    try {
      const bytes = await cartFromFile(f);
      setCart({ id: 'local', title: f.name.replace(/\.[^.]+$/, ''), bytes, hint: LOCAL_HINT });
      log(`Inserted ${f.name} (${bytes.length.toLocaleString()} bytes) at $0900. Press Space to boot it.`, 'ok');
    } catch (e) { log((e as Error).message, 'bad'); }
  }, [entry, log]);

  const single = Array.isArray(tids) && tids.length === 1;
  const cue = !single && shown && (
    <Link className="tour-cue" href={`/tournaments/${shown.id}`}>
      <span className="label">{shown.finalized || shown.end <= shown.now ? t('Tournament', '锦标赛') : t('Open tournament', '进行中的锦标赛')}</span>
      <b>{shown.name}</b>
      <span className="hint"><span className="mono">{ethers.formatEther(shown.prize)} OKB</span> · {timeLeft(shown, shown.now)}</span>
      <span className="go">{t('View and enter', '查看并报名')} →</span>
    </Link>
  );

  return (
    <div className="arcade">
      <GamePlayer cart={cart} log={log} lines={lines} onPlayer={setPlayer} onGameOver={onGameOver}
        startPrimary={tids === 'auto' || (Array.isArray(tids) && !tids.length)} hideTwo={single} links={links}
        notice={entry && !run ? t('Tournament run ready: press Space or tap Start', '锦标赛对局已就绪：按空格键或开始键') : undefined}
        onDropFile={allowFiles ? onDropFile : undefined} />
      <section className="side">
        {single && (chain && shown
          ? <TournamentPanel key={shown.id} arcade={chain.arcade} tid={shown.id} game={shown.game} log={log} run={run} onEntry={onEntry} onDone={onDone} />
          : <p className="hint">{t('Loading the tournament from X Layer…', '正在从 X Layer 读取锦标赛…')}</p>)}
        {children}
        {allowFiles && (
          <div className="dev">
            <label className="btn btn-2 btn-s file"><input type="file" accept=".bin,.s,.asm,application/octet-stream" onChange={(e) => { const f = e.target.files?.[0]; if (f) onDropFile(f); e.target.value = ''; }} /><span><T k="loadBin">Load a .bin or .s file</T></span></label>
            <Link href="/studio" className="btn-text"><T k="studio">Open Studio</T></Link>
          </div>
        )}
        {!single && !allowFiles && (cue || (chain && tours && (
          <p className="hint">{t(`No tournament runs ${TITLES[base.id] ?? 'this game'} yet.`, '这款游戏暂时没有锦标赛。')} <Link href={sponsorHref}>{t('Sponsor one', '赞助一场')}</Link></p>
        )))}
      </section>
    </div>
  );
}
