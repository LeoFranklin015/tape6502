'use client';
// One tournament: practise or play the entry run in the console, submit, and watch the leaderboard and disputes.
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { GameStation } from '@/components/play/GameStation';
import { HelpTabs } from '@/components/play/HelpTabs';
import { HowItWorksSteps } from './HowItWorksSteps';
import type { PlayerCart } from '@/components/play/GamePlayer';
import type { TournamentInfo } from '@/lib/client/arcade';
import { useChainClients } from '@/lib/client/chain-hooks';
import { errText } from '@/lib/client/wallet-context';
import { builtinOf } from '@/lib/client/catalog';
import { HELP, LOCAL_HINT } from '@/lib/games';
import { useLang } from '@/lib/client/i18n';
import type { TournamentSeed } from '@/lib/server/chainread';

type Base = PlayerCart & { store: number | null; builtin: boolean };

const baseOf = (name: string, store: number | null, bytes?: Uint8Array): Base => {
  const b = builtinOf({ name }), help = b ? HELP[b.id] : undefined;
  return { id: b?.id ?? 'tournament', title: name, bytes, hint: help?.hint ?? LOCAL_HINT, two: help?.two, store, builtin: !!b };
};

const infoOf = (s: TournamentSeed): TournamentInfo => ({ ...s, prize: BigInt(s.prize), bond: BigInt(s.bond) });

/** Placeholder with the final layout, shown until the cartridge has been read from X Layer. */
function Skeleton() {
  return (
    <div className="arcade" aria-busy="true">
      <div className="player"><div className="skel skel-screen" /><div className="skel skel-line" /></div>
      <section className="side">
        <div className="tour-summary"><div className="skel skel-line w60" /><div className="skel skel-big" /><div className="skel skel-line" /><div className="skel skel-btn" /></div>
        <div className="skel skel-line w40" /><div className="skel skel-line" /><div className="skel skel-line" />
      </section>
    </div>
  );
}

export function TournamentDetail({ id, seed }: { id: number; seed: TournamentSeed | null }) {
  const chain = useChainClients();
  const { t } = useLang();
  // Built-in games ship with the site, so a server-read tournament can show its console at once.
  const [base, setBase] = useState<Base | null>(() => (seed?.game && builtinOf({ name: seed.game }) ? baseOf(seed.game, seed.storeCart) : null));
  const [err, setErr] = useState<string | null>(null);
  const tour = useMemo(() => (seed ? { info: infoOf(seed), now: seed.now, game: seed.game ?? seed.name } : undefined), [seed]);

  useEffect(() => {
    if (!chain || base) return;
    let live = true;
    (async () => {
      if (id >= await chain.arcade.count()) return setErr('missing');
      const info = await chain.arcade.tournament(id);
      const [name, bytes] = info.storeCart === null
        ? ['Tournament cartridge', await chain.arcade.cartOf(id)]
        : await Promise.all([chain.store.cart(info.storeCart).then((c) => c.name), chain.store.rom(info.storeCart)]);
      if (live) setBase(baseOf(name, info.storeCart, bytes));
    })().catch((e) => live && setErr(errText(e)));
    return () => { live = false; };
  }, [chain, id, base]);

  if (err === 'missing') return <p className="hint">{t(`Tournament #${id} does not exist.`, `锦标赛 #${id} 不存在。`)} <Link href="/tournaments">{t('All tournaments', '全部锦标赛')}</Link></p>;
  return (
    <>
      <HowItWorksSteps />
      {err && !base && <p className="hint bad">{t('Could not reach X Layer, retrying…', '无法连接 X Layer，正在重试…')}</p>}
      {!base ? <Skeleton /> : (
        <GameStation base={base} tids={[id]} tour={tour}
          links={base.store !== null && <>
            {base.builtin && <Link className="btn-text" href={`/games/${base.id}`}>{t('Game page', '游戏页面')}</Link>}
            <Link className="btn-text" href={`/store/${base.store}`}>{t('Store cartridge', '商店卡带')}</Link>
          </>}>
          <HelpTabs hint={base.hint} twoPlayer={false} />
        </GameStation>
      )}
    </>
  );
}
