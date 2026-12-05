'use client';
// The hero: the 3D Pocket running every cartridge on the gate-level CPU, with live counters beside it.
import { useEffect, useRef, useState } from 'react';
import { mountPocket, fmt, type Pocket, type PocketFrame } from '@/lib/client/pocket';
import { T, useLang } from '@/lib/client/i18n';
import { TITLES } from '@/lib/engine/carts';
import { useSpeed } from './speed';
import { HELP } from '@/lib/games';

export function PocketHero() {
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLElement | null>(null);
  const pocket = useRef<Pocket | null>(null);
  const [frame, setFrame] = useState<Pick<PocketFrame, 'cart' | 'cycles' | 'nand'>>({ cart: 'fight', cycles: 0, nand: 2978 });
  const [landing, setLanding] = useState(true);
  const [flipped, setFlipped] = useState(false);
  const [playing, setPlaying] = useState(false);
  const { t } = useLang();
  const report = useSpeed((s) => s.report);
  const flippedRef = useRef(false);
  const landingRef = useRef(true);

  useEffect(() => {
    const el = root.current!;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    pocket.current = mountPocket(el, { onMode: setPlaying, onFrame: (d) => { setFrame({ cart: d.cart, cycles: d.cycles, nand: d.nand }); report(d.cycles); } });
    const b = el.querySelector<HTMLElement>('.pk-body')!;
    body.current = b;
    const landed = () => { landingRef.current = false; setLanding(false); };
    b.addEventListener('animationend', landed, { once: true });
    if (still) landed();
    const tilt = (e: PointerEvent) => {
      if (landingRef.current || flippedRef.current) return;
      const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
      b.style.setProperty('--ry', `${-20 + x * 16}deg`);
      b.style.setProperty('--rx', `${7 - y * 10}deg`);
    };
    const fine = matchMedia('(pointer: fine)').matches && !still;
    if (fine) addEventListener('pointermove', tilt);
    return () => { if (fine) removeEventListener('pointermove', tilt); b.removeEventListener('animationend', landed); pocket.current?.destroy(); pocket.current = null; };
  }, [report]);

  const flip = (to = !flippedRef.current) => { flippedRef.current = to; setFlipped(to); body.current?.style.removeProperty('--ry'); };
  const stage = useRef<HTMLDivElement>(null);
  const [touch, setTouch] = useState(false);
  const playHere = () => {
    flip(false);
    const p = pocket.current; if (!p) return;
    setTouch(!matchMedia('(hover:hover) and (pointer:fine)').matches);
    p.play(p.cart);
    root.current?.querySelector<HTMLElement>('[data-screen]')?.focus({ preventScroll: true });
    const r = stage.current?.getBoundingClientRect();
    if (r && (r.top < 0 || r.bottom > innerHeight)) stage.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  return (
    <section className="hero">
      <div className="wrap hero-in">
        <div className="hero-copy">
          <h1>Tape6502 Pocket</h1>
          <p className="lead"><T k="heroLine">A handheld whose CPU is 2,978 NAND gates. X Layer settles every score.</T></p>
          <div className="ctas">
            <button type="button" className="btn btn-1" onClick={playHere}>{playing ? t('Restart the game', '重新开始') : t('Play it now', '立即游玩')}</button>
            <a className="btn btn-2" href="#tournaments"><T k="watch">Watch a dispute</T></a>
          </div>
        </div>
        <div className="stage" ref={stage}>
          <div className={`pk${landing ? ' is-landing' : ''}${flipped ? ' is-flipped' : ''}${playing ? ' is-playing' : ''}`}>
            <div className="pk-shadow" />
            <div ref={root} className="pk-root" />
          </div>
          {playing && (
            <div className="play-help" role="status">
              <p className="play-help-h"><span className="live" aria-hidden="true" />{t('You are playing', '正在游玩')} <b>{TITLES[frame.cart] ?? ''}</b></p>
              <p>{touch ? t('Use the d-pad and the A and B buttons on the Pocket.', '使用掌机上的方向键和 A、B 键。') : (HELP[frame.cart]?.hint ?? t('Arrow keys or WASD to move, Space for action.', '方向键或 WASD 移动，空格键操作。'))}</p>
              {!touch && <p className="play-help-s">{t('Press Esc to go back to the demo.', '按 Esc 返回演示。')}</p>}
            </div>
          )}
          <button type="button" className="btn btn-2 btn-s flip" onClick={() => flip()}>
            {flipped ? t('Turn it back to the screen', '翻回屏幕一面') : t('Turn it over to see the gates switch', '翻到背面，看逻辑门翻转')}
          </button>
        </div>
        <div className="meter" aria-live="off">
          <p className="meter-now"><span className="live" aria-hidden="true" /><T k="running">Running in this tab:</T> <b>{TITLES[frame.cart] ?? ''}</b></p>
          <dl>
            <div><dt><T k="cycles">cycles</T></dt><dd>{frame.cycles.toLocaleString('en-US')}</dd></div>
            <div><dt><T k="evals">gate evaluations</T></dt><dd>{fmt(frame.cycles * frame.nand)}</dd></div>
            <div><dt><T k="speed">kHz in this tab</T></dt><dd><Speed /></dd></div>
          </dl>
        </div>
      </div>
    </section>
  );
}

export function Speed() {
  const khz = useSpeed((s) => s.khz);
  return <>{khz ?? '–'}</>;
}
