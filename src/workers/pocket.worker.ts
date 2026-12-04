// Runs every built-in cartridge on the gate-level CPU for the landing-page handheld.
// Demo mode cycles cartridges with computer players; play mode hands the keys to the visitor.
import { Console } from '../lib/engine/console.ts';
import { makeDemo, demoGap, type DemoPlayer } from '../lib/engine/demo.ts';
import { ORDER } from '../lib/engine/carts.ts';
import type { Chip } from '../lib/engine/tapecpu.ts';

export type PocketCommand = { type: 'play'; cart?: number } | { type: 'select' } | { type: 'demo' } | { type: 'key'; k: number };
export interface PocketFrame { cart: string; demo: boolean; mem: Uint8Array; score: number; over: boolean; cycles: number; nand: number; sig: Uint8Array }

const KHZ = 150, TICK = 33, DEMO_MS = 16000;
const chipP: Promise<Chip> = fetch('/assets/cpu.tape.json').then((r) => r.json());
const roms: Record<string, Uint8Array> = {};
const rom = async (n: string) => (roms[n] ||= new Uint8Array(await (await fetch(`/assets/${n}.bin`)).arrayBuffer()));
const seed = () => (Math.random() * 2 ** 32) >>> 0;

let chip: Chip, demoKey: DemoPlayer, m: Console | null = null;
let idx = 0, demo = true, startedAt = 0, nextKey = 0, total = 0, overAt = 0;

async function load(i: number, asDemo: boolean) {
  idx = (i + ORDER.length) % ORDER.length; demo = asDemo;
  const next = new Console(chip, await rom(ORDER[idx]), seed());
  m = next; startedAt = performance.now(); nextKey = 0; overAt = 0; demoKey = makeDemo(ORDER[idx]);
  if (demo) next.setKey(32);
  return next;
}

onmessage = ({ data }: MessageEvent<PocketCommand>) => {
  if (!chip) return;
  if (data.type === 'play') load(data.cart ?? idx, false).then((c) => c.setKey(32));
  else if (data.type === 'select') load(idx + 1, demo);
  else if (data.type === 'demo') load(idx, true);
  else if (data.type === 'key') m?.queueKey(data.k);
};

chip = await chipP;
const base = 2 + chip.nIn;
await load(0, true);
setInterval(() => {
  if (!m) return;
  const t0 = performance.now();
  for (let done = 0; done < KHZ * TICK && performance.now() - t0 < TICK * 0.6; done += 500) {
    m.pump(); m.run(500); total += 500;
    if (demo && m.cycle >= nextKey) {
      const k = demoKey(m);
      nextKey = m.cycle + demoGap(ORDER[idx]);
      if (k) m.setKey(k.charCodeAt(0));
    }
  }
  if (m.gameOver) overAt ||= performance.now();
  if (demo && (performance.now() - startedAt > DEMO_MS || (overAt && performance.now() - overAt > 2500))) { load(idx + 1, true); return; }
  const sig = m.cpu.r.slice(base);
  const frame: PocketFrame = { cart: ORDER[idx], demo, mem: m.mem.slice(0x200, 0x650), score: m.score, over: m.gameOver, cycles: total, nand: chip.nand, sig };
  (self as unknown as Worker).postMessage(frame, [sig.buffer]);
}, TICK);
