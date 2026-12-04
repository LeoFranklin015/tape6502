import Image from 'next/image';
import Link from 'next/link';
import { T } from '@/lib/client/i18n';
import type { CartInfo } from '@/lib/engine/carts';

export function GameCard({ c }: { c: CartInfo }) {
  return (
    <li>
      <Link className="card" href={`/games/${c.id}`}>
        <Image src={`/assets/thumbs/${c.id}.png`} alt="" width={128} height={128} unoptimized />
        <b>{c.title}</b>
        <span><span><T k={`g_${c.id}`}>{c.genre}</T></span>{c.two && <em><T k="twoP">1–2 players</T></em>}</span>
      </Link>
    </li>
  );
}
