'use client';
// One tournament: practise or play the entry run in the console, submit, and watch the leaderboard and disputes.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { GameStation } from '@/components/play/GameStation';
import { HelpTabs } from '@/components/play/HelpTabs';
import { HowItWorksSteps } from './HowItWorksSteps';
import type { PlayerCart } from '@/components/play/GamePlayer';
import { useChainClients } from '@/lib/client/chain-hooks';
import { errText } from '@/lib/client/wallet-context';
import { builtinOf } from '@/lib/client/catalog';
import { HELP, LOCAL_HINT } from '@/lib/games';
import { useLang } from '@/lib/client/i18n';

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
    <>
      <HowItWorksSteps />
      <GameStation base={base} tids={[id]}
        links={base.store !== null && <>
          {base.builtin && <Link className="btn-text" href={`/games/${base.id}`}>{t('Game page', '游戏页面')}</Link>}
          <Link className="btn-text" href={`/store/${base.store}`}>{t('Store cartridge', '商店卡带')}</Link>
        </>}>
        <HelpTabs hint={base.hint} twoPlayer={false} />
      </GameStation>
    </>
  );
}
