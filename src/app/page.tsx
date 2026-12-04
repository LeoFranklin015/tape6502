import fs from 'node:fs';
import path from 'node:path';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { GameCard } from '@/components/GameCard';
import { PocketHero, Speed } from '@/components/landing/PocketHero';
import { Bisection } from '@/components/landing/Bisection';
import { T } from '@/lib/client/i18n';
import { CARTS } from '@/lib/engine/carts';
import { CHAIN, SITE_URL, TAPEOUT_TX, addressUrl, txUrl } from '@/lib/site';
import { JsonLd } from '@/components/JsonLd';
import '@/styles/pocket.css';

function templateListing(): string {
  const lines = fs.readFileSync(path.join(process.cwd(), 'public/assets/games/template.s'), 'utf8').split('\n');
  const i = Math.max(0, lines.findIndex((l) => l.startsWith('reset:')));
  return lines.slice(i, i + 16).join('\n');
}

export default function Home() {
  return (
    <>
      <a className="skip" href="#main"><T k="skip">Skip to content</T></a>
      <JsonLd data={{
        '@type': 'WebApplication', name: 'Tape6502', url: SITE_URL, image: `${SITE_URL}/assets/card.png`, applicationCategory: 'GameApplication', operatingSystem: 'Any (web browser)',
        description: 'A 6502 CPU built from 2,978 TapeOut NAND gates and taped out on X Layer. Play original games in the browser, enter free on-chain tournaments, and every disputed score is settled by the chip on chain.',
        isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
        hasPart: CARTS.map((c) => ({ '@type': 'VideoGame', name: c.title, genre: c.genre, url: `${SITE_URL}/games/${c.id}` })),
      }} />
      <SiteHeader />
      <main id="main">
        <PocketHero />

        <section id="games"><div className="wrap">
          <h2><T k="navGames">Games</T></h2>
          <p className="lead"><T k="gamesLine">13 original cartridges. Five are two-player.</T></p>
          <ul className="carts">{CARTS.map((c) => <GameCard key={c.id} c={c} />)}</ul>
          <p className="more"><Link className="btn btn-2" href="/games"><T k="allGames">All games</T></Link></p>
        </div></section>

        <section id="cpu"><div className="wrap">
          <h2><T k="navCpu">The CPU</T></h2>
          <p className="lead"><T k="cpuLine">The NES-era 6502, rebuilt from TapeOut NAND gates.</T></p>
          <div className="cpu">
            <figure className="diagram" aria-label="Block diagram of the Tape6502 CPU">
              <div className="mod mod-core">
                <p className="mod-h"><span><T k="coreMod">cpu module</T></span><span className="num">2,650 <T k="gates">gates</T> · 131 <T k="latches">latches</T></span></p>
                <div className="blocks">
                  <div className="blk"><b><T k="regs">Registers</T></b><span><T k="regsSub">A · X · Y · S · P · PC</T></span></div>
                  <div className="blk"><b><T k="dec">Decoder</T></b><span><T k="decSub">opcode → micro-ops</T></span></div>
                  <div className="blk"><b><T k="ctl">Control</T></b><span><T k="ctlSub">cycle state machine</T></span></div>
                </div>
              </div>
              <div className="mod mod-alu">
                <p className="mod-h"><span><T k="aluMod">ALU module</T></span><span className="num">340 <T k="gates">gates</T> · 13 <T k="latches">latches</T></span></p>
                <div className="blocks"><div className="blk"><b><T k="alu">ALU</T></b><span><T k="aluSub">add · logic · shift · BCD</T></span></div></div>
              </div>
              <div className="bus"><span><T k="abus">address bus, 16-bit</T></span><span><T k="dbus">data bus, 8-bit</T></span></div>
              <div className="memory"><T k="mem">Memory and cartridge, 64 KB</T></div>
              <figcaption><T k="modNote">From hierarchical synthesis (2,990). The flat netlist on chain has 2,978.</T></figcaption>
            </figure>
            <dl className="facts">
              <div><dt><T k="fNand">NAND gates</T></dt><dd>2,978</dd></div>
              <div><dt><T k="fLatch">Latches</T></dt><dd>143</dd></div>
              <div><dt><T k="fNet">TapeOut netlist</T></dt><dd>21.4 KB</dd></div>
              <div><dt><T k="fTest">Klaus Dormann 6502 functional test</T></dt><dd><T k="fPass">Passed, 96M cycles</T></dd></div>
              <div><dt><T k="fSpeed">Speed in this browser</T></dt><dd><Speed /> kHz</dd></div>
            </dl>
          </div>
        </div></section>

        <section id="tournaments"><div className="wrap">
          <h2><T k="navTour">Tournaments</T></h2>
          <p className="lead"><T k="tourLine">A disputed run is halved until one cycle is left. X Layer runs that cycle on the circuit.</T></p>
          <div className="run">
            <p className="run-h"><T k="recTitle">Recorded demo of a dispute · bars in log scale</T></p>
            <dl className="run-facts">
              <div><dt><T k="claimed">Claimed score</T></dt><dd>52</dd></div>
              <div><dt><T k="real">Score in the chip&apos;s replay</T></dt><dd>2</dd></div>
              <div><dt><T k="length">Run length</T></dt><dd>630,785 <T k="cycles">cycles</T></dd></div>
            </dl>
            <Bisection />
          </div>
          <p className="honest"><T k="honest">It proves the game was played by its rules. It cannot prove a human was holding the controls.</T></p>
          <p className="more"><Link className="btn btn-2" href="/tournaments"><T k="openTour">Open tournaments</T></Link></p>
        </div></section>

        <section id="build"><div className="wrap">
          <h2><T k="navBuild">Make a cartridge</T></h2>
          <p className="lead"><T k="buildLine">Write 6502 in the browser, run it on the chip, sell it on chain.</T></p>
          <div className="build">
            <div className="listing"><p className="listing-bar"><span>template.s</span><span>Gem Dash</span></p><pre aria-label="Start of the Gem Dash source code">{templateListing()}</pre></div>
            <div className="build-side">
              <div className="split" role="img" aria-label="85% of each sale to the developer, 15% to the platform">
                <div className="split-bar"><i style={{ width: '85%' }} /><i style={{ width: '15%' }} /></div>
                <div className="split-key"><p><b>85%</b> <span><T k="you">to the developer</T></span></p><p><b>15%</b> <span><T k="platform">to the platform</T></span></p></div>
              </div>
              <dl className="facts"><div><dt><T k="size">Cartridge size limit</T></dt><dd><T k="sizeV">61 KB</T></dd></div></dl>
              <div className="ctas"><Link className="btn btn-1" href="/studio"><T k="studio">Open the Studio</T></Link><Link className="btn btn-2" href="/store"><T k="store">Browse the store</T></Link></div>
            </div>
          </div>
        </div></section>

        <section id="status"><div className="wrap">
          <h2><T k="status">Status</T></h2>
          <div className="status">
            <div><h3><T k="liveH">Live on X Layer mainnet</T></h3><ul>
              <li><T k="l1">The 6502 taped out as TapeOut circuit #1</T></li>
              <li><T k="l2">13 cartridges published in the on-chain store</T></li>
              <li><T k="l3">Tournament #0 open, with bonded claims and one-cycle disputes</T></li>
              <li><T k="l4">Studio, the AI connector and the embed player for X posts</T></li>
            </ul></div>
            <div><h3><T k="onChain">On chain</T></h3><ul>
              <li><T k="procAddr">Processor contract</T> · <a className="mono" href={addressUrl(CHAIN.circuits!)}>{CHAIN.circuits!.slice(0, 10)}…</a> · <T k="aCid">Circuit ID</T> {CHAIN.circuitId}</li>
              <li><T k="aTour">Tournaments</T> · <a className="mono" href={addressUrl(CHAIN.arcade!)}>{CHAIN.arcade!.slice(0, 10)}…</a></li>
              <li><T k="aStore">Cartridge store</T> · <a className="mono" href={addressUrl(CHAIN.store!)}>{CHAIN.store!.slice(0, 10)}…</a></li>
              <li><T k="tapeTx">Tape-out transaction</T> · <a className="mono" href={txUrl(TAPEOUT_TX)}>{TAPEOUT_TX.slice(0, 10)}…</a></li>
            </ul></div>
          </div>
        </div></section>
      </main>
      <SiteFooter />
    </>
  );
}
