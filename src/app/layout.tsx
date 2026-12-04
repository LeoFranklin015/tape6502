import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { LangProvider } from '@/lib/client/i18n';
import { WalletProvider } from '@/lib/client/wallet-context';
import { SITE_URL } from '@/lib/site';
import '@/styles/fonts.css';
import '@/styles/site.css';
import '@/styles/app.css';

const ICON = "data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 16%22%3E%3Crect x=%224%22 y=%221%22 width=%228%22 height=%2214%22 rx=%222%22 fill=%22%23e6dfcb%22/%3E%3Crect x=%225%22 y=%222.5%22 width=%226%22 height=%225%22 fill=%22%231b1720%22/%3E%3Ccircle cx=%2210%22 cy=%2211%22 r=%221.2%22 fill=%22%23b8733a%22/%3E%3C/svg%3E";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Tape6502 Pocket | The handheld with a NAND-gate CPU', template: '%s | Tape6502' },
  description: 'A 6502 CPU built from 2,978 TapeOut NAND gates and taped out on X Layer. Play original games, enter free tournaments, and every score can be proven by the chip on chain.',
  icons: { icon: ICON },
  alternates: { types: { 'text/plain': '/llms.txt' } },
  openGraph: {
    title: 'Tape6502: the chain is the referee',
    description: 'A NAND-gate 6502 taped out on X Layer. Cheat-proof game tournaments where the chip settles every dispute.',
    images: ['/assets/card.png'],
  },
  twitter: { card: 'summary_large_image', title: 'Tape6502: play on a NAND-gate 6502', description: 'A 6502 built from 2,978 NAND gates, taped out on X Layer. Play right here.', images: ['/assets/card.png'] },
};

export const viewport: Viewport = { themeColor: '#121114', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <LangProvider><WalletProvider>{children}</WalletProvider></LangProvider>
      </body>
    </html>
  );
}
