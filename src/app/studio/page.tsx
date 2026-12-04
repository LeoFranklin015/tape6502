import type { Metadata } from 'next';
import { PageShell } from '@/components/PageShell';
import { StudioClient } from '@/components/studio/StudioClient';
import { T } from '@/lib/client/i18n';

export const metadata: Metadata = {
  title: 'Studio',
  description: 'Write a cartridge in 6502 assembly, run it on the gate-level chip in your browser, build it with an AI agent over MCP, and publish it on X Layer.',
  alternates: { canonical: '/studio' },
};

export default function StudioPage() {
  return (
    <PageShell title={<T k="navStudio">Studio</T>} lead={<T k="stLine">Write a cartridge in 6502 assembly, then run it on the gate-level chip in this page.</T>}>
      <StudioClient />
    </PageShell>
  );
}
