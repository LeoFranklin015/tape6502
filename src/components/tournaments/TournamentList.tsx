'use client';
import Image from 'next/image';
import Link from 'next/link';
import { ethers } from 'ethers';
import { useTournaments } from './useTournaments';
import { timeLeft } from '@/components/play/TournamentPanel';
import { thumbOf } from '@/lib/client/catalog';
import { useLang } from '@/lib/client/i18n';

export function TournamentList() {
  const { data, error } = useTournaments();
  const { t } = useLang();
  if (!data) return <p className="hint">{error ? t('Could not reach X Layer, retrying…', '无法连接 X Layer，正在重试…') : t('Loading tournaments from X Layer…', '正在从 X Layer 读取锦标赛…')}</p>;
  if (!data.rows.length) return <p className="hint">{t('No tournaments yet.', '还没有锦标赛。')} <Link href="/studio#sponsor">{t('Sponsor the first one', '赞助第一场')}</Link></p>;
  return (
    <ul className="slist tlist">
      {data.rows.map((r) => {
        const thumb = thumbOf(r.game), open = !r.finalized && r.end > data.now;
        return (
          <li key={r.id}>
            <Link className="sc" href={`/tournaments/${r.id}`}>
              {thumb ? <Image src={thumb} alt="" width={88} height={88} unoptimized /> : <span className="sc-blank" aria-hidden="true">#{r.id}</span>}
              <span className="sc-main">
                <b>{r.name}</b>
                <span className="hint"><span className="mono">#{r.id}</span> · {r.game} · {r.players} {t(r.players === 1 ? 'player' : 'players', '名玩家')}{r.top !== null ? ` · ${t('top score', '最高分')} ${r.top}` : ''}</span>
              </span>
              <span className="sc-end">
                <b className="mono">{ethers.formatEther(r.prize)} OKB</b>
                <span className={open ? 'hint open' : 'hint'}>{open ? `${t('Open', '进行中')} · ${timeLeft(r, data.now)}` : r.finalized ? t('Finished', '已结束') : t('Closed', '已截止')}</span>
              </span>
              <span className="sc-go" aria-hidden="true">{t('View', '查看')} →</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
