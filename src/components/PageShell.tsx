import Link from 'next/link';
import type { ReactNode } from 'react';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { T } from '@/lib/client/i18n';

export interface Crumb { href: string; k: string; en: string }

/** Header, breadcrumb, page title and footer shared by every inner page. */
export function PageShell({ title, lead, crumbs = [], children }: { title: ReactNode; lead?: ReactNode; crumbs?: Crumb[]; children: ReactNode }) {
  return (
    <>
      <a className="skip" href="#main"><T k="skip">Skip to content</T></a>
      <SiteHeader />
      <main id="main" className="app">
        <div className="wrap">
          <header className="page-h">
            {crumbs.length > 0 && (
              <nav className="crumb" aria-label="Breadcrumb">
                {crumbs.map((c) => <Link key={c.href} href={c.href}><T k={c.k}>{c.en}</T></Link>)}
              </nav>
            )}
            <h1 className="h2">{title}</h1>
            {lead && <p className="lead">{lead}</p>}
          </header>
          {children}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
