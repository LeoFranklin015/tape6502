import Link from 'next/link';
import { T } from '@/lib/client/i18n';

export function SiteFooter() {
  return (
    <footer className="foot">
      <div className="wrap foot-in">
        <span className="mark">Tape6502</span>
        <span><T k="built">Built on TapeOut and X Layer</T></span>
        <nav aria-label="Footer">
          <Link href="/games"><T k="navGames">Games</T></Link>
          <Link href="/tournaments"><T k="navTour">Tournaments</T></Link>
          <Link href="/store"><T k="navStore">Store</T></Link>
          <Link href="/studio"><T k="fStudio">Studio</T></Link>
          <Link href="/embed/fight"><T k="fEmbed">Embed player for X posts</T></Link>
        </nav>
      </div>
    </footer>
  );
}
