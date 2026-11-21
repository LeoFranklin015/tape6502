// Runs every built-in cartridge on the gate-level CPU for the landing-page handheld.
// Demo mode cycles cartridges with computer players; play mode hands the keys to the visitor.
import { Console } from './console.js';
import { makeDemo, FAST } from './demo.js';
import { ORDER } from './carts.js';

const CARTS = ORDER;
const KHZ = 150, TICK = 33, DEMO_MS = 16000;
const chip = await fetch('../assets/cpu.tape.json').then((r) => r.json());
const roms = {};
const rom = async (n) => (roms[n] ||= new Uint8Array(await (await fetch(`../assets/${n}.bin`)).arrayBuffer()));
const seed = () => (Math.random() * 2 ** 32) >>> 0;
const base = 2 + chip.nIn;
let demoKey = null;
let idx = 0, m = null, demo = true, startedAt = 0, nextKey = 0, total = 0, overAt = 0;

async function load(i, asDemo) {
  idx = (i + CARTS.length) % CARTS.length; demo = asDemo;
  m = new Console(chip, await rom(CARTS[idx]), seed());
  startedAt = performance.now(); nextKey = 0; overAt = 0; demoKey = makeDemo(CARTS[idx]);
  if (demo) m.setKey(32);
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
      const k = demoKey(m);
      nextKey = m.cycle + (FAST.has(CARTS[idx]) ? 2048 : 2400 + ((Math.random() * 6000) | 0));
      if (k) m.setKey(k.charCodeAt(0));
    }
  }
  if (m.gameOver) overAt ||= performance.now();
  if (demo && (performance.now() - startedAt > DEMO_MS || (overAt && performance.now() - overAt > 2500))) { load(idx + 1, true); return; }
  const sig = m.cpu.r.slice(base);
  postMessage({ cart: CARTS[idx], demo, mem: m.mem.slice(0x200, 0x650), score: m.score, over: m.gameOver, cycles: total, nand: chip.nand, sig }, [sig.buffer]);
}, TICK);
