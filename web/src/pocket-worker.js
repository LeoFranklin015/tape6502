// Runs every built-in cartridge on the gate-level CPU for the landing-page handheld.
// Demo mode cycles cartridges with computer players; play mode hands the keys to the visitor.
import { Console } from './console.js';
import { fighterKey } from './attract.js';
import { autopilotKey } from './autopilot.js';

export const CARTS = ['fight', 'volley', 'tanks', 'climber', 'four', 'reversi', 'breaker', 'invaders', 'maze', 'stack', 'snake', 'rain', 'template'];
const FAST = new Set(['snake', 'breaker', 'invaders', 'maze', 'volley', 'tanks', 'climber', 'four', 'reversi']);
const KHZ = 150, TICK = 33, DEMO_MS = 16000;
const chip = await fetch('../assets/cpu.tape.json').then((r) => r.json());
const roms = {};
const rom = async (n) => (roms[n] ||= new Uint8Array(await (await fetch(`../assets/${n}.bin`)).arrayBuffer()));
const seed = () => (Math.random() * 2 ** 32) >>> 0;
const base = 2 + chip.nIn;
let this4 = 0, aim = null;
let idx = 0, m = null, demo = true, startedAt = 0, nextKey = 0, dir = 'd', total = 0, overAt = 0;

async function load(i, asDemo) {
  idx = (i + CARTS.length) % CARTS.length; demo = asDemo;
  m = new Console(chip, await rom(CARTS[idx]), seed());
  startedAt = performance.now(); nextKey = 0; overAt = 0; dir = 'd';
  if (demo) m.setKey(32);
}

function demoKey() {
  const name = CARTS[idx];
  if (name === 'fight') return fighterKey(m.mem);
  if (name === 'snake') { const k = autopilotKey(m.mem, dir); if (k) dir = k; return k; }
  if (name === 'breaker') { const b = m.mem[0x11], p = m.mem[0x10]; return b < p + 2 ? 'a' : b > p + 3 ? 'd' : null; }
  if (name === 'invaders') { const s = m.mem[0x14] + 1, t = m.mem[0x10] + 1 + 5 * ((m.cycle >> 16) % 5); return t < s ? 'a' : t > s ? 'd' : ' '; }
  if (name === 'maze') {
    const x = m.mem[0x10], y = m.mem[0x11], dx = [0, -1, 0, 1], dy = [-1, 0, 1, 0], at = (d) => m.mem[0x3000 + (y + dy[d]) * 32 + x + dx[d]];
    const open = [0, 1, 2, 3].filter((d) => at(d) !== 6), dots = open.filter((d) => at(d) >= 12), pick = dots.length ? dots : open;
    return 'wasd'[pick[(Math.random() * pick.length) | 0]];
  }
  if (name === 'volley') { const c = m.mem[0x10] + 2, b = m.mem[0x13]; return Math.random() < 0.2 ? null : b < c ? 'w' : b > c ? 's' : null; }
  if (name === 'tanks') {
    const x = m.mem[0x30], y = m.mem[0x32], ex = m.mem[0x31], ey = m.mem[0x33], d = m.mem[0x34];
    if (Math.random() < 0.25) return 'wasd'[(Math.random() * 4) | 0];
    if (Math.abs(ey - y) <= 1) { const f = ex > x ? 3 : 1; return d === f ? ' ' : 'wasd'[f]; }
    if (Math.abs(ex - x) <= 1) { const f = ey > y ? 2 : 0; return d === f ? ' ' : 'wasd'[f]; }
    return ey > y ? 's' : 'w';
  }
  if (name === 'climber') {
    const P = (a) => m.mem[0x600 + a], x = P(4), f = P(5), want = [24, 7, 26, 12][f] ?? 15, dir = want > x ? 1 : -1;
    if (P(0x11) || P(3) === 2) return null;
    if (P(3) === 1) return 'w';
    for (let k = 0; k < 4; k++) {
      const bx = P(8 + k), d = Math.abs(bx - x);
      if (bx !== 0xff && P(0xc + k) === f && !P(0x14 + k) && (f & 1 ? 1 : -1) * (x - bx) > 0 && d <= 4) return d <= 3 ? ' ' : null;
    }
    return x === want ? 'w' : dir > 0 ? 'd' : 'a';
  }
  if (name === 'four' || name === 'reversi') {
    const P = (a) => m.mem[0x600 + a];
    if (P(4) === 4) return ' ';
    if (P(4) || P(3) !== 1) return null;
    if (name === 'four') { if (!this4) this4 = (Math.random() * 7) | 0; const c = this4 - 1; if (P(2) !== c) return P(2) > c ? 'a' : 'd'; this4 = 0; return ' '; }
    const legal = []; for (let i = 0; i < 64; i++) if (m.mem[0x610 + i] === 3) legal.push(i);
    if (!legal.length) return null;
    const to = (aim ??= legal[(Math.random() * legal.length) | 0]), cur = P(2);
    if (m.mem[0x610 + to] !== 3) { aim = null; return null; }
    if (cur >> 3 !== to >> 3) return cur >> 3 > to >> 3 ? 'w' : 's';
    if ((cur & 7) !== (to & 7)) return (cur & 7) > (to & 7) ? 'a' : 'd';
    aim = null; return ' ';
  }
  const r = Math.random();
  if (name === 'stack') return r < 0.35 ? 'a' : r < 0.7 ? 'd' : r < 0.9 ? 'w' : ' ';
  if (name === 'rain') return r < 0.5 ? 'a' : 'd';
  return 'wasd'[(r * 4) | 0];
}

onmessage = ({ data }) => {
  if (data.type === 'play') load(data.cart ?? idx, false).then(() => m.setKey(32));
  else if (data.type === 'select') load(idx + 1, demo);
  else if (data.type === 'demo') load(idx, true);
  else if (data.type === 'key' && m) m.queueKey(data.k);
};

await load(0, true);
setInterval(() => {
  if (!m) return;
  const t0 = performance.now();
  for (let done = 0; done < KHZ * TICK && performance.now() - t0 < TICK * 0.6; done += 500) {
    m.pump(); m.run(500); total += 500;
    if (demo && m.cycle >= nextKey) {
      const k = demoKey();
      nextKey = m.cycle + (FAST.has(CARTS[idx]) ? 2048 : 2400 + ((Math.random() * 6000) | 0));
      if (k) m.setKey(k.charCodeAt(0));
    }
  }
  if (m.gameOver) overAt ||= performance.now();
  if (demo && (performance.now() - startedAt > DEMO_MS || (overAt && performance.now() - overAt > 2500))) { load(idx + 1, true); return; }
  const sig = m.cpu.r.slice(base);
  postMessage({ cart: CARTS[idx], demo, mem: m.mem.slice(0x200, 0x650), score: m.score, over: m.gameOver, cycles: total, nand: chip.nand, sig }, [sig.buffer]);
}, TICK);
