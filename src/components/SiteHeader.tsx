'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { T, useLang } from '@/lib/client/i18n';
import { WalletButton } from './WalletButton';

const NAV = [
  { href: '/games', k: 'navGames', en: 'Games' },
  { href: '/tournaments', k: 'navTour', en: 'Tournaments' },
  { href: '/store', k: 'navStore', en: 'Store' },
  { href: '/studio', k: 'navStudio', en: 'Studio' },
];

export function SiteHeader() {
  const path = usePathname();
  const { lang, setLang } = useLang();
  return (
    <header className="top">
      <div className="wrap top-in">
        <Link className="mark" href="/">Tape6502</Link>
        <nav aria-label="Site">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={path === n.href || path.startsWith(n.href + '/') ? 'page' : undefined}>
              <T k={n.k}>{n.en}</T>
            </Link>
          ))}
        </nav>
        <div className="top-end">
          <div className="lang" role="group" aria-label="Language">
            <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
            <button type="button" aria-pressed={lang === 'zh'} onClick={() => setLang('zh')} lang="zh-CN">中文</button>
          </div>
          <WalletButton />
        </div>
      </div>
    </header>
  );
}
