// Cross-check: the browser simulator (src/lib/engine) and the native C runner must produce identical games.
import fs from 'fs';
import { execFileSync } from 'child_process';
import { Console } from '../src/lib/engine/console.ts';

const chip = JSON.parse(fs.readFileSync('netlist/cpu.tape.json'));
const cartFile = `games/build/${process.env.CART || 'snake'}.bin`;
const cart = new Uint8Array(fs.readFileSync(cartFile));
const cases = [
  { seed: 0x1234abcd, cycles: 1400000, events: [[400000, 0x77]] },
  { seed: 0x0badf00d, cycles: 2600000, events: [[0, 0x20], [400000, 0x77], [1500000, 0x20], [1900000, 0x73]] },
  { seed: 0xdeadbeef, cycles: 900000, events: [[150000, 0x73], [300000, 0x61], [500000, 0x77], [700000, 0x64]] },
];
let fail = 0;
for (const c of cases) {
  const m = new Console(chip, cart, c.seed);
  let i = 0;
  while (m.cycle < c.cycles) {
    while (i < c.events.length && c.events[i][0] <= m.cycle) m.setKey(c.events[i++][1]);
    const next = i < c.events.length ? Math.min(c.events[i][0], c.cycles) : c.cycles;
    m.run(next - m.cycle);
  }
  const pal = ' .r.%G..`..#.@..';
  let screen = '';
  for (let y = 0; y < 32; y++) { for (let x = 0; x < 32; x++) screen += pal[m.mem[0x200 + y * 32 + x] & 15]; screen += '\n'; }
  screen += Array.from(m.mem.slice(0x600, 0x610), (v) => v.toString(16).padStart(2, '0')).join('') + '\n';
  screen += `score=${m.score} gameover=${m.gameOver ? 1 : 0}\n`;
  const native = execFileSync('build/run_cart', [cartFile, c.seed.toString(16), String(c.cycles), ...c.events.map(([cy, k]) => `${cy}:${k.toString(16)}`)]).toString();
  const ok = native === screen;
  if (!ok) fail++;
  console.log(`seed ${c.seed.toString(16)}: ${ok ? 'MATCH' : 'MISMATCH'} (${screen.trim().split('\n').pop()})`);
}
process.exit(fail ? 1 : 0);
