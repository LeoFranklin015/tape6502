'use client';
// One gate-level console: screen, d-pad, Start, 2-player switch, live stats, replay check and the on-chain cycle check.
import { Fragment, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Player, type PlayerState, type Run } from '@/lib/client/player';
import { loadCart, loadChip } from '@/lib/client/assets';
import { keypad, TWO_PLAYER, twoPlayer, setTwoPlayer, onTwoPlayer } from '@/lib/engine/input';
import { useLang, T } from '@/lib/client/i18n';
import { CHAIN } from '@/lib/site';
import { formatCount } from '@/lib/format';
import type { Chip } from '@/lib/engine/tapecpu';
import type { LogFn, LogLine } from './useLog';

export interface PlayerCart {
  id: string; title: string; bytes?: Uint8Array; seed?: number; hint: string; two?: string;
  /** Power on immediately instead of showing the attract demo. */
  boot?: boolean;
}

interface Props {
  cart: PlayerCart;
  log: LogFn;
  lines?: LogLine[];
  embed?: boolean;
  /** Shown over the screen until the run starts, e.g. "Tournament run ready". */
  notice?: ReactNode;
  /** Return true to hold the finished run for submission instead of letting Space continue. */
  onGameOver?(run: Run, player: Player): boolean;
  onPlayer?(p: Player | null): void;
  onDropFile?(f: File): void;
  /** Embed only: controls placed before the score in the top bar. */
  top?: ReactNode;
  /** Start is gold only when the page has no more important action (Enter, Buy, Run). */
  startPrimary?: boolean;
  /** Offer the 1/2-player switch (game pages only); elsewhere 2-player cartridges run 1-player. */
  twoToggle?: boolean;
  /** Text links shown beside Verify (game page, Studio, store). */
  links?: ReactNode;
}

export function GamePlayer({ cart, log, lines, embed = false, notice, onGameOver, onPlayer, onDropFile, top, startPrimary = embed, twoToggle = embed, links }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<Player | null>(null);
  const [chip, setChip] = useState<Chip | null>(null);
  const [state, setState] = useState<PlayerState>({ mode: 'demo', over: false });
  const two = useSyncExternalStore(onTwoPlayer, twoPlayer, () => false);
  const [overScore, setOverScore] = useState(0);
  const [drop, setDrop] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);
  const [held, setHeld] = useState(false);
  const scoreEl = useRef<HTMLElement>(null), cyclesEl = useRef<HTMLElement>(null), evalsEl = useRef<HTMLElement>(null), clockEl = useRef<HTMLElement>(null);
  const cb = useRef({ onGameOver, log });
  useEffect(() => { cb.current = { onGameOver, log }; });
  const { t } = useLang();
  const supportsTwo = TWO_PLAYER.has(cart.id);
  useEffect(() => { if (!twoToggle && twoPlayer()) setTwoPlayer(false); }, [twoToggle]);

  useEffect(() => {
    let live = true;
    loadChip().then((c) => live && setChip(c)).catch((e: Error) => log(`Could not load the chip: ${e.message}`, 'bad'));
    return () => { live = false; };
  }, [log]);

  useEffect(() => {
    if (!chip || !canvas.current) return;
    const p: Player = new Player({
      canvas: canvas.current, chip, twoPlayer,
      onState: (st) => { setState(st); if (st.mode === 'playing') setHeld(false); },
      onRelease: () => setHeld(false),
      onStats: (s) => {
        if (scoreEl.current) scoreEl.current.textContent = String(s.score);
        if (cyclesEl.current) cyclesEl.current.textContent = formatCount(s.cycles);
        if (evalsEl.current) evalsEl.current.textContent = formatCount(s.evals);
        if (clockEl.current) clockEl.current.textContent = `${s.khz} kHz`;
      },
      onGameOver: (run): boolean => {
        cb.current.log(`Game over at cycle ${run.cycles.toLocaleString()}, score ${run.score}. Seed 0x${run.seed.toString(16)}, ${run.events.length} inputs.`);
        setOverScore(run.score);
        const hold = cb.current.onGameOver?.(run, p) ?? false;
        setHeld(hold);
        return hold;
      },
    });
    player.current = p;
    onPlayer?.(p);
    const keys = keypad({ send: (k) => p.press(k), cart: () => p.cartId });
    return () => { keys.stop(); p.destroy(); player.current = null; onPlayer?.(null); };
  }, [chip, onPlayer]);

  useEffect(() => {
    const p = player.current;
    if (!p) return;
    let live = true;
    (cart.bytes ? Promise.resolve(cart.bytes) : loadCart(cart.id))
      .then((b) => { if (live) p[cart.boot ? 'boot' : 'load'](cart.bytes && cart.id === 'local' ? 'local' : cart.id, b, cart.seed); })
      .catch((e: Error) => log(`Could not load ${cart.title}: ${e.message}`, 'bad'));
    return () => { live = false; };
  }, [chip, cart, log]);

  const press = (k: string) => player.current?.press(k);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const verify = async () => {
    const p = player.current; if (!p) return;
    const r = p.run();
    log(`Replaying ${r.cycles.toLocaleString()} cycles from seed 0x${r.seed.toString(16)} with ${r.events.length} recorded inputs...`);
    try {
      const v = await p.verify(), ok = v.score === v.run.score;
      log(`Replay finished in ${(v.ms / 1000).toFixed(1)} s: score ${v.score} ${ok ? 'matches' : 'does NOT match'} the live run (${v.run.score}).`, ok ? 'ok' : 'bad');
    } catch (e) { log(`Replay failed: ${(e as Error).message}`, 'bad'); }
  };
  const chainCheck = async () => {
    const p = player.current; if (!p || !CHAIN.circuits) return;
    setBusy(true);
    log(`Sending the chip's current state and inputs to circuit #${CHAIN.circuitId} on X Layer...`);
    try {
      const r = await p.checkOnChain({ rpc: CHAIN.rpc ?? '/rpc', circuits: CHAIN.circuits, circuitId: CHAIN.circuitId ?? 1 });
      log(`X Layer computed cycle ${r.cycle.toLocaleString()}: address bus 0x${r.ab.toString(16).padStart(4, '0')}. ${r.match ? 'Matches the browser exactly' : 'MISMATCH with the browser'} (${r.stateBits} state bits, ${r.outBits} outputs).`, r.match ? 'ok' : 'bad');
    } catch (e) { log(`On-chain check failed: ${(e as Error).message}`, 'bad'); }
    setBusy(false);
  };
  const share = () => {
    const score = player.current?.run().score ?? overScore;
    const url = `${location.origin}/games/${cart.id === 'local' ? '' : cart.id}`;
    const text = `I scored ${score} in ${cart.title} on a 6502 built from ${(chip?.nand ?? 2978).toLocaleString()} NAND gates and taped out on X Layer. Beat me:`;
    open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank', 'noopener');
  };

  const Root = embed ? 'main' : 'section';
  const Box = embed ? Fragment : 'div';
  const attract = state.mode !== 'playing' && !state.over;
  const overlay = state.over
    ? <div>Game over, score <b>{overScore}</b><br />{held ? t('Submit your score in the tournament card', '在锦标赛卡片中提交分数') : t('Press Space or tap Start to play again', '按空格键或开始键再玩一次')}</div>
    : attract ? <span>{notice ?? (embed ? t('Tap to play', '点击游玩') : t('Press Start or Space to play', '按开始键或空格键开始'))}</span> : null;

  return (
    <Root className={embed ? 'emb' : 'player'} aria-label="Console">
      {embed && <div className="emb-top">{top}<span className="emb-score"><b ref={scoreEl}>0</b> <span className="mode">{state.mode === 'demo' ? t('Demo', '演示') : ''}</span></span></div>}
      <Box className="screen-box">
        {!embed && <div className="screen-bar"><span className="live" aria-hidden="true" /><b>{cart.title}</b><span className="mode">{state.mode === 'demo' ? t('Demo', '演示') : state.mode === 'playing' ? t('Playing', '游戏中') : ''}</span></div>}
        <div
          className={`screen-wrap${drop ? ' drop' : ''}`}
          onClick={() => { if (!player.current?.playing) press(' '); }}
          onDragOver={onDropFile && ((e) => { e.preventDefault(); setDrop(true); })}
          onDragLeave={onDropFile && (() => setDrop(false))}
          onDrop={onDropFile && ((e) => { e.preventDefault(); setDrop(false); const f = e.dataTransfer.files[0]; if (f) onDropFile(f); })}
        >
          <canvas
            ref={canvas} width={32} height={32}
            onTouchStart={(e) => { const p = e.touches[0]; touch.current = { x: p.clientX, y: p.clientY }; }}
            onTouchEnd={(e) => {
              const s = touch.current; if (!s) return; touch.current = null;
              const p = e.changedTouches[0], dx = p.clientX - s.x, dy = p.clientY - s.y;
              if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return press(' ');
              press(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'd' : 'a') : (dy > 0 ? 's' : 'w'));
            }}
          />
          {overlay && <div className={`overlay${attract ? ' attract' : ''}`}>{overlay}</div>}
        </div>
      </Box>
      <div className="pad">
        <div className="dpad">
          {([['w', 'Up', '▲'], ['a', 'Left', '◀'], ['d', 'Right', '▶'], ['s', 'Down', '▼']] as const).map(([k, label, glyph]) => (
            <button key={k} data-k={k} type="button" aria-label={label} onPointerDown={() => press(k)}>{glyph}</button>
          ))}
        </div>
        <div className="pad-r">
          <button type="button" className={`btn ${startPrimary ? 'btn-1' : 'btn-2'} start`} onClick={() => press(' ')}><T k="start">Start</T></button>
          {supportsTwo && twoToggle && (
            <div className="seg" role="group" aria-label={t('Players', '玩家人数')}>
              <button type="button" aria-pressed={!two} onClick={() => setTwoPlayer(false)}>{t('1 player', '1 名玩家')}</button>
              <button type="button" aria-pressed={two} onClick={() => setTwoPlayer(true)}>{t('2 players', '2 名玩家')}</button>
            </div>
          )}
          {embed && state.over && <button type="button" className="btn btn-2 btn-s" onClick={share}><T k="share">Share score on X</T></button>}
        </div>
      </div>
      {!embed && <>
        <div className="stats">
          <p className="stats-score"><span><T k="aScore">Score</T></span><b ref={scoreEl}>0</b></p>
          <p className="stats-line"><span ref={cyclesEl}>0</span> <T k="cycles">cycles</T> · <span ref={evalsEl}>0</span> <T k="evalsShort">gate evaluations</T> · <span ref={clockEl}>0 kHz</span></p>
        </div>
        <p className="tlinks">
          {state.over && <button type="button" className="btn-text" onClick={share}><T k="share">Share score on X</T></button>}
          <button type="button" className="btn-text" onClick={() => { setChecked(true); void verify(); }}><T k="verifyRun">Verify this run</T></button>
          {checked && CHAIN.circuits && <button type="button" className="btn-text" onClick={chainCheck} disabled={busy}><T k="chainCheck">Check this cycle on X Layer</T></button>}
          {links}
        </p>
        {lines && <pre className="log" aria-live="polite">{lines.map((l) => <span key={l.id} className={l.level}>{l.msg}{'\n'}</span>)}</pre>}
      </>}
      {embed && <p className="emb-foot">2,978 NAND gates · <span ref={clockEl}>0 kHz</span> · <a href={`/games/${cart.id}`} target="_blank" rel="noopener">Tournaments</a></p>}
    </Root>
  );
}
