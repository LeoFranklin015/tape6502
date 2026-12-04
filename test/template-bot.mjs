// Dev-kit template (Gem Dash) smoke test: a bot walks to gems, the score counts them, the timer ends the game, Space restarts.
import fs from 'fs';
import { Console } from '../src/lib/engine/console.ts';
import { assemble } from '../src/lib/engine/asm.ts';
const chip = JSON.parse(fs.readFileSync('netlist/cpu.tape.json'));
const r = assemble(fs.readFileSync('games/template.s', 'utf8'), { include: (f) => fs.readFileSync(`games/${f}`, 'utf8') });
if (r.errors.length) throw new Error(JSON.stringify(r.errors));
const m = new Console(chip, r.bytes, 0x1234abcd);
const key = (k) => { m.setKey(k.charCodeAt(0)); m.run(6000); };
m.run(50000);
let gems = 0;
while (gems < 5) {
  const [px, py, gx, gy] = [m.mem[0x10], m.mem[0x11], m.mem[0x12], m.mem[0x13]];
  if (px === gx && py === gy) throw new Error('standing on a gem that was not collected');
  const before = m.score;
  key(px < gx ? 'd' : px > gx ? 'a' : py < gy ? 's' : 'w');
  if (m.score === before + 1) gems++;
  else if (m.score !== before) throw new Error(`score jumped ${before} -> ${m.score}`);
  if (m.gameOver) throw new Error('timer ran out too early');
}
const at = m.cycle;
while (!m.gameOver && m.cycle < at + 6_000_000) m.run(20000);
console.log(`5 gems, score ${m.score}, game over ${m.gameOver} after ${m.cycle.toLocaleString()} cycles`);
key(' ');
m.run(20000);
const ok = m.gameOver === false && m.score === 0 && gems === 5;
console.log(`restart: score ${m.score}, game over ${m.gameOver}`);
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
