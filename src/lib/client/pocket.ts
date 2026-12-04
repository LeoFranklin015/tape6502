// The Tape6502 Pocket: a CSS 3D handheld whose screen and back window are fed live by the gate-level CPU.
import { drawVDP, VDP } from '../engine/vdp.ts';
import { decodeNetlist, type Chip } from '../engine/tapecpu.ts';
import { keypad } from '../engine/input.ts';
import { TITLES, ORDER } from '../engine/carts.ts';
import type { PocketCommand, PocketFrame } from '../../workers/pocket.worker.ts';

export type { PocketFrame };
export const PALETTE = ['#000000', '#ffffff', '#e04848', '#70e0e0', '#c040c0', '#40b040', '#3030c0', '#e0e040', '#d08030', '#805000', '#ff7070', '#505050', '#808080', '#9cff8c', '#7070ff', '#b0b0b0'];
export const RGB = PALETTE.map((h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16)));
export const fmt = (n: number): string => (n >= 1e9 ? (n / 1e9).toFixed(2) + ' B' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' M' : n.toLocaleString('en-US'));

const shell = `
  <div class="pk-body">${Array.from({ length: 13 }, (_, i) => `<i class="pk-layer" style="--i:${i}"></i>`).join('')}
    <div class="pk-face pk-front">
      <div class="pk-bezel">
        <div class="pk-bar"><span class="pk-led" aria-hidden="true"></span><span class="pk-title" data-title>NAND Fighter</span><span class="pk-mode" data-mode>Demo</span></div>
        <button class="pk-screen" data-screen aria-label="Play on the handheld"><canvas width="256" height="256"></canvas><span class="pk-hint" data-hint>Press Start to play</span></button>
        <div class="pk-brand">TAPE6502 <b>POCKET</b></div>
      </div>
      <div class="pk-controls">
        <div class="pk-dpad" role="group" aria-label="Direction pad">
          <button data-k="w" class="u" aria-label="Up"></button><button data-k="a" class="l" aria-label="Left"></button>
          <button data-k="d" class="r" aria-label="Right"></button><button data-k="s" class="d" aria-label="Down"></button><i></i>
        </div>
        <div class="pk-ab"><button data-k=" " class="a" aria-label="A, punch or drop">A</button><button data-k="s" class="b" aria-label="B, kick">B</button></div>
        <div class="pk-ss"><button data-act="select">Select</button><button data-act="start">Start</button></div>
        <div class="pk-grille" aria-hidden="true">${'<i></i>'.repeat(6)}</div>
      </div>
    </div>
    <div class="pk-face pk-back"><div class="pk-window"><canvas data-die></canvas></div><div class="pk-label">2,978 NAND · 143 LATCH<br>TAPED OUT ON X LAYER</div></div>
  </div>`;

export interface Pocket { play(name: string): void; readonly cart: string; destroy(): void }

export function mountPocket(root: HTMLElement, { onFrame, onMode }: { onFrame?: (f: PocketFrame) => void; onMode?: (playing: boolean) => void } = {}): Pocket {
  if (!root.querySelector('.pk-body')) root.insertAdjacentHTML('beforeend', shell);
  const q = <E extends Element = HTMLElement>(s: string) => root.querySelector(s) as E;
  const g = q<HTMLCanvasElement>('[data-screen] canvas').getContext('2d')!;
  const small = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }), sg = small.getContext('2d')!, img = sg.createImageData(32, 32);
  const die = q<HTMLCanvasElement>('[data-die]'), dg = die.getContext('2d')!;
  const mem = new Uint8Array(65536);
  const heat = new Float32Array(4096), prev = new Uint8Array(4096);
  let ops: Uint8Array | null = null, side = 0, playing = false, cart = 'fight', live = false, dead = false;
  fetch('/assets/cpu.tape.json').then((r) => r.json() as Promise<Chip>).then((c) => {
    if (dead) return;
    ops = Uint8Array.from(decodeNetlist(c.netlist, c.nIn).els, (e) => e.op); side = Math.ceil(Math.sqrt(ops.length)); die.width = die.height = side * 4;
  });

  const poster = new Image();
  poster.onload = () => { if (!live) { g.imageSmoothingEnabled = false; g.drawImage(poster, 0, 0, 256, 256); } };
  poster.src = '/assets/thumbs/fight.png';
  const w = new Worker(new URL('../../workers/pocket.worker.ts', import.meta.url), { type: 'module' });
  const send = (msg: PocketCommand) => w.postMessage(msg);
  const setMode = (p: boolean) => { playing = p; root.classList.toggle('is-playing', p); onMode?.(p); q('[data-mode]').textContent = p ? 'Live' : 'Demo'; q('[data-hint]').hidden = p; };
  const start = () => { send({ type: 'play' }); setMode(true); };
  const press = (k: string) => { if (!playing) return start(); send({ type: 'key', k: k.charCodeAt(0) }); };

  w.onmessage = ({ data }: MessageEvent<PocketFrame>) => {
    live = true;
    mem.set(data.mem, 0x200);
    if (data.cart !== cart) { cart = data.cart; q('[data-title]').textContent = TITLES[cart]; }
    if (mem[VDP.MODE] >= 1 && mem[VDP.MODE] <= 3) { g.imageSmoothingEnabled = true; drawVDP(g, mem, data.score, data.over); }
    else {
      for (let k = 0; k < 1024; k++) { img.data.set(RGB[mem[0x200 + k] & 15], k * 4); img.data[k * 4 + 3] = 255; }
      sg.putImageData(img, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, 256, 256);
    }
    if (ops && root.dataset.back !== 'hidden') {
      const s = data.sig;
      dg.fillStyle = '#0d0b10'; dg.fillRect(0, 0, die.width, die.width);
      for (let i = 0; i < ops.length; i++) {
        heat[i] = Math.max(s[i] !== prev[i] ? 1 : 0, heat[i] * 0.84); prev[i] = s[i];
        dg.fillStyle = ops[i] === 1 ? (s[i] ? '#2fb3a6' : 'rgba(47,179,166,.3)') : heat[i] > 0.04 ? `rgba(201,162,39,${0.3 + 0.7 * heat[i]})` : 'rgba(184,115,58,.28)';
        dg.fillRect((i % side) * 4, ((i / side) | 0) * 4, 3, 3);
      }
    }
    onFrame?.(data);
  };

  let rep = 0;
  const stop = () => { clearTimeout(rep); clearInterval(rep); rep = 0; root.querySelectorAll('.on').forEach((x) => x.classList.remove('on')); };
  const down = (e: PointerEvent) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button[data-k]'); if (!b) return;
    e.preventDefault(); stop(); b.classList.add('on');
    const k = b.dataset.k!, was = playing; press(k);
    if (was && k !== ' ') rep = window.setTimeout(() => { rep = window.setInterval(() => press(k), 70); }, 260);
  };
  const click = (e: MouseEvent) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button'); if (!b) return;
    if (b.dataset.k) { if (e.detail === 0) press(b.dataset.k); }
    else if (b.dataset.act === 'start' || b.dataset.screen !== undefined) { if (playing) press(' '); else start(); }
    else if (b.dataset.act === 'select') { send({ type: 'select' }); if (playing) setTimeout(() => send({ type: 'key', k: 32 }), 60); }
  };
  const esc = (e: KeyboardEvent) => { if (playing && e.key === 'Escape') { send({ type: 'demo' }); setMode(false); } };
  root.addEventListener('pointerdown', down);
  const ups = ['pointerup', 'pointercancel', 'pointerleave'] as const;
  for (const ev of ups) root.addEventListener(ev, stop);
  root.addEventListener('click', click);
  addEventListener('keydown', esc);
  const keys = keypad({ send: (k) => send({ type: 'key', k: k.charCodeAt(0) }), allow: () => playing, cart: () => cart });
  return {
    play: (name) => { send({ type: 'play', cart: ORDER.indexOf(name) }); setMode(true); },
    get cart() { return cart; },
    destroy: () => {
      dead = true; stop(); w.terminate(); keys.stop();
      root.removeEventListener('pointerdown', down); root.removeEventListener('click', click); removeEventListener('keydown', esc);
      for (const ev of ups) root.removeEventListener(ev, stop);
      root.replaceChildren();
    },
  };
}
