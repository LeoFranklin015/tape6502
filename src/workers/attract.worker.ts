// Runs NAND Fighter on the gate-level CPU in the background and streams the display registers and gate states.
import { Console } from '../lib/engine/console.ts';
import { fighterKey } from '../lib/engine/attract.ts';
import type { Chip } from '../lib/engine/tapecpu.ts';

export interface AttractFrame { vdp: Uint8Array; score: number; over: boolean; cycles: number; nand: number; sig: Uint8Array }

const KHZ = 150, TICK = 33;
const [chip, cart] = await Promise.all([
  fetch('/assets/cpu.tape.json').then((r) => r.json() as Promise<Chip>),
  fetch('/assets/fight.bin').then((r) => r.arrayBuffer()).then((b) => new Uint8Array(b)),
]);
const seed = () => (Math.random() * 2 ** 32) >>> 0;
let m = new Console(chip, cart, seed()), overAt = 0, nextKey = 0, total = 0;
const base = 2 + chip.nIn;
m.setKey(32);
setInterval(() => {
  const t0 = performance.now();
  for (let done = 0; done < KHZ * TICK && performance.now() - t0 < TICK * 0.6; done += 600) {
    m.run(600); total += 600;
    if (m.cycle >= nextKey) { nextKey = m.cycle + 2400 + ((Math.random() * 6000) | 0); m.setKey(fighterKey(m.mem).charCodeAt(0)); }
  }
  if (m.gameOver) { overAt ||= total; if (total - overAt > KHZ * 2500) { m = new Console(chip, cart, seed()); m.setKey(32); overAt = 0; nextKey = 0; } }
  const sig = m.cpu.r.slice(base);
  const frame: AttractFrame = { vdp: m.mem.slice(0x600, 0x610), score: m.score, over: m.gameOver, cycles: total, nand: chip.nand, sig };
  (self as unknown as Worker).postMessage(frame, [sig.buffer]);
}, TICK);
