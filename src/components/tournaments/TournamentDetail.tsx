'use client';
// One tournament: practise or play the entry run in the console, submit, and watch the leaderboard and disputes.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { GameStation } from '@/components/play/GameStation';
import { Controls } from '@/components/play/Controls';
import type { PlayerCart } from '@/components/play/GamePlayer';
import { useChainClients } from '@/lib/client/chain-hooks';
import { errText } from '@/lib/client/wallet-context';
import { builtinOf } from '@/lib/client/catalog';
import { HELP, LOCAL_HINT } from '@/lib/games';
import { T, useLang } from '@/lib/client/i18n';

export function TournamentDetail({ id }: { id: number }) {
  const chain = useChainClients();
  const { t } = useLang();
  const [base, setBase] = useState<(PlayerCart & { store: number | null; builtin: boolean }) | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!chain) return;
    let live = true;
    (async () => {
      if (id >= await chain.arcade.count()) return setErr('missing');
      const info = await chain.arcade.tournament(id);
      const [name, bytes] = info.storeCart === null
        ? ['Tournament cartridge', await chain.arcade.cartOf(id)]
        : await Promise.all([chain.store.cart(info.storeCart).then((c) => c.name), chain.store.rom(info.storeCart)]);
      const b = builtinOf({ name });
      const help = b ? HELP[b.id] : undefined;
      if (live) setBase({ id: b?.id ?? 'tournament', title: name, bytes, hint: help?.hint ?? LOCAL_HINT, two: help?.two, store: info.storeCart, builtin: !!b });
    })().catch((e) => live && setErr(errText(e)));
    return () => { live = false; };
  }, [chain, id]);

  if (err === 'missing') return <p className="hint">{t(`Tournament #${id} does not exist.`, `锦标赛 #${id} 不存在。`)} <Link href="/tournaments">{t('All tournaments', '全部锦标赛')}</Link></p>;
  if (!base) return <p className={err ? 'hint bad' : 'hint'}>{err ?? t('Loading the tournament from X Layer…', '正在从 X Layer 读取锦标赛…')}</p>;
  return (
    <GameStation base={base} tids={[id]}>
      <div>
        <h2 className="h3"><T k="howWorks">How it works</T></h2>
        <ol className="steps">
          <li><T k="tStep1">Enter for free. The chain picks your random seed, so nobody can practise the exact run.</T></li>
          <li><T k="tStep2">Play in the console. Every input is recorded by CPU cycle.</T></li>
          <li><T k="tStep3">Submit your score with a bond. Anyone can challenge it during the window.</T></li>
          <li><T k="tStep4">A challenge bisects the run to one disputed cycle, which the TapeOut circuit executes on X Layer. The loser forfeits the bond.</T></li>
        </ol>
      </div>
      {base.hint && <div><h2 className="h3"><T k="howTo">How to play</T></h2><p>{base.hint}</p></div>}
      <Controls two={false} />
      {base.store !== null && <p className="links">
        {base.builtin && <Link className="btn btn-2 btn-s" href={`/games/${base.id}`}>{t('Game page', '游戏页面')}</Link>}
        <Link className="btn btn-2 btn-s" href={`/store/${base.store}`}>{t('Store cartridge', '商店卡带')}</Link>
      </p>}
    </GameStation>
  );
}
