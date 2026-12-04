'use client';
// Cartridge Studio: edit 6502 source, assemble it in the browser and run it on the gate-level console beside it.
// Rendered only in the browser: the source, the MCP link and the local cartridge all live in localStorage.
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Editor, jumpTo } from './Editor';
import { AgentLink } from './AgentLink';
import { PublishForm } from './PublishForm';
import { SponsorForm } from './SponsorForm';
import { build, loadSource, nameOf, STORAGE } from './source';
import { GamePlayer, type PlayerCart } from '@/components/play/GamePlayer';
import { useLog } from '@/components/play/useLog';
import { writeLocalCart } from '@/lib/client/assets';
import { PALETTE } from '@/lib/client/pocket';
import { cartInfo } from '@/lib/engine/carts';
import { LOCAL_HINT } from '@/lib/games';
import { CHIP_FACTS } from '@/lib/site';
import { T, useLang } from '@/lib/client/i18n';
import type { AsmMessage } from '@/lib/engine/asm';

type Status = { kind: 'ok'; text: string } | { kind: 'bad'; errors: AsmMessage[] } | { kind: 'info'; text: string } | null;

type Tab = 'publish' | 'sponsor' | 'agent';
const TABS: [Tab, string, string][] = [['publish', 'Publish to the store', '发布到商店'], ['sponsor', 'Sponsor a tournament', '赞助锦标赛'], ['agent', 'Build with an AI agent', '用 AI 助手制作']];

export default function Studio() {
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => {
    const h = location.hash.slice(1);
    return params.get('sponsor') !== null || h === 'sponsor' ? 'sponsor' : h === 'agent' || h === 'mcp' ? 'agent' : 'publish';
  });
  const router = useRouter();
  const { t } = useLang();
  const { lines, log } = useLog();
  const ta = useRef<HTMLTextAreaElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const [cart, setCart] = useState<PlayerCart | null>(null);
  const viewing = params.get('src');

  const edit = useCallback((v: string) => { setSrc(v); try { localStorage.setItem(STORAGE, v); } catch { /* storage full */ } }, []);

  const assemble = useCallback(async (code: string, boot: boolean): Promise<Uint8Array | null> => {
    const r = await build(code);
    if (!r.ok) { setStatus({ kind: 'bad', errors: r.errors }); return null; }
    setStatus({ kind: 'ok', text: t(`Assembled ${r.bytes.length.toLocaleString()} bytes at $0900 in ${r.ms.toFixed(0)} ms. Running on ${CHIP_FACTS.nand.toLocaleString()} NAND gates.`, `已在 ${r.ms.toFixed(0)} 毫秒内汇编 ${r.bytes.length.toLocaleString()} 字节（$0900）。运行在 ${CHIP_FACTS.nand.toLocaleString()} 个 NAND 门上。`) });
    setCart({ id: 'local', title: nameOf(code), bytes: r.bytes, hint: LOCAL_HINT, boot });
    return r.bytes;
  }, [t]);

  useEffect(() => {
    let live = true;
    const saved = (() => { try { return localStorage.getItem(STORAGE); } catch { return null; } })();
    const first = viewing && cartInfo(viewing) ? loadSource(viewing) : saved ? Promise.resolve(saved) : loadSource('template');
    first.then((code) => {
      if (!live) return;
      setSrc(code);
      if (viewing && cartInfo(viewing)) setStatus({ kind: 'info', text: t(`Showing the source of ${cartInfo(viewing)!.title}. Your own code comes back when you reload the Studio without ?src.`, `正在显示 ${cartInfo(viewing)!.title} 的源代码。不带 ?src 重新打开 Studio 即可恢复你的代码。`) });
      return assemble(code, false);
    }).catch((e: Error) => live && setStatus({ kind: 'info', text: e.message }));
    return () => { live = false; };
  }, [viewing, assemble, t]);

  const run = () => { if (src !== null) void assemble(src, true); };
  const starter = async () => {
    if (src && !confirm(t('Replace your code with the starter template?', '用入门模板替换你的代码？'))) return;
    edit(await loadSource('template')); setStatus(null);
  };
  const open = async (f: File) => {
    if (/\.bin$/i.test(f.name)) {
      writeLocalCart(f.name.replace(/\.bin$/i, ''), new Uint8Array(await f.arrayBuffer()));
      router.push('/games/local');
      return;
    }
    const code = await f.text();
    edit(code); void assemble(code, true);
  };
  const download = async () => {
    if (src === null) return;
    const b = await assemble(src, false);
    if (!b) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([b as BlobPart]));
    a.download = nameOf(src).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.bin';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const toArcade = async () => {
    if (src === null) return;
    const b = await assemble(src, false);
    if (b) { writeLocalCart(nameOf(src), b); router.push('/games/local'); }
  };

  return (
    <div className="studio-g">
      <section className="editor" aria-label="Editor">
        <div className="bar">
          <button type="button" className="btn btn-1 btn-s" title="Ctrl+Enter" onClick={run} disabled={src === null}><T k="run">Run</T></button>
          <label className="btn btn-2 btn-s file"><input type="file" accept=".s,.asm,.inc,.txt,.bin" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void open(f); }} /><span><T k="openFile">Open .s file</T></span></label>
          <button type="button" className="btn btn-2 btn-s" onClick={starter}><T k="starter">Starter template</T></button>
          <button type="button" className="btn btn-2 btn-s" onClick={download} disabled={src === null}><T k="download">Download .bin</T></button>
          <button type="button" className="btn btn-2 btn-s" onClick={toArcade} disabled={src === null}><T k="playArc">Play on the game page</T></button>
        </div>
        <Editor value={src ?? ''} onChange={edit} onRun={run} editorRef={ta} />
        <div className={`asm-status ${status?.kind === 'bad' ? 'bad' : status?.kind === 'ok' ? 'ok' : ''}`} aria-live="polite">
          {status?.kind === 'bad'
            ? status.errors.slice(0, 20).map((e, i) => e.file === 'main.s'
              ? <button type="button" key={i} className="err" onClick={() => ta.current && jumpTo(ta.current, e.line)}>{e.file}:{e.line}: {e.msg}</button>
              : <div key={i}>{e.file}:{e.line}: {e.msg}</div>)
            : status?.text}
        </div>
        <div className="st-tabs">
          <div className="tabs" role="tablist" aria-label="Studio">
            {TABS.map(([k, en, zh]) => <button key={k} type="button" role="tab" aria-selected={tab === k} aria-controls={`st-${k}`} onClick={() => setTab(k)}>{t(en, zh)}</button>)}
          </div>
          <div role="tabpanel" id="st-publish" hidden={tab !== 'publish'}>
            <PublishForm name={src ? nameOf(src) : ''} build={() => (src === null ? Promise.resolve(null) : assemble(src, false))} />
          </div>
          <div role="tabpanel" id="st-sponsor" hidden={tab !== 'sponsor'}>
            <SponsorForm initial={params.get('sponsor')} />
          </div>
          <div role="tabpanel" id="st-agent" hidden={tab !== 'agent'}>
            <AgentLink
              onTry={(name, rom) => { setCart({ id: 'local', title: name, bytes: rom, hint: LOCAL_HINT, boot: true }); setStatus({ kind: 'ok', text: t(`Running "${name}" from your agent.`, `正在运行 AI 助手发来的「${name}」。`) }); }}
              onEdit={(code) => { edit(code); ta.current?.scrollIntoView({ block: 'center' }); void assemble(code, true); }}
            />
          </div>
        </div>
      </section>
      <div className="studio-side">
        {cart ? <GamePlayer cart={cart} log={log} lines={lines} startPrimary={false} /> : <p className="hint"><T k="stLoading">Loading the chip…</T></p>}
        <details className="ref">
          <summary><T k="memMap">Memory map</T></summary>
          <table><tbody>
            <tr><td>$0900</td><td>cartridge loads and starts here</td></tr>
            <tr><td>$0200-$05FF</td><td>32×32 screen, one colour byte (0-15) per pixel</td></tr>
            <tr><td>$0600-$060F</td><td>display chip (write 1 to $0600 for sprite mode; see the <a href="/assets/devkit/SKILL.md">dev kit</a>)</td></tr>
            <tr><td>$F0-$F3</td><td>random seed set by the console or tournament</td></tr>
            <tr><td>$F8/$F9</td><td>score (low/high), what tournaments verify</td></tr>
            <tr><td>$FA</td><td>game over flag (non-zero ends a tournament run)</td></tr>
            <tr><td>$FD</td><td>frame counter (+1 every 4,096 cycles)</td></tr>
            <tr><td>$FE / $FF</td><td>key press counter / last key (&apos;w&apos;,&apos;a&apos;,&apos;s&apos;,&apos;d&apos;,&apos; &apos;)</td></tr>
          </tbody></table>
          <div className="pal">{PALETTE.map((c, i) => <span key={c} style={{ background: c }} title={`colour ${i}`}>{i}</span>)}</div>
        </details>
        <p className="hint"><Link href="/games"><T k="studioGames">Every built-in game&apos;s source opens here from its game page.</T></Link></p>
      </div>
    </div>
  );
}
