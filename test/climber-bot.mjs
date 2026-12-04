// Gate Climber: a bot climbs the girders, jumping drums that roll at it, until it runs out of lives.
// Checks jump scoring, at least one rescue, game over and restart.
import fs from 'fs';
import { Console } from '../src/lib/engine/console.ts';
import { assemble } from '../src/lib/engine/asm.ts';
const chip = JSON.parse(fs.readFileSync('netlist/cpu.tape.json'));
const r = assemble(fs.readFileSync('games/climber.s', 'utf8'), { include: (f) => fs.readFileSync(`games/${f}`, 'utf8') });
if (r.errors.length) throw new Error(JSON.stringify(r.errors));
const m = new Console(chip, r.bytes, 0x1234abcd);
const run = (n) => { for (let d = 0; d < n; d += 500) { m.pump(); m.run(500); } };
const LAD = [24, 7, 26, 12], P = (a) => m.mem[0x600 + a];
let maxLevel = 0, jumps = 0, lastScore = 0;
run(40000);
while (!m.gameOver && m.cycle < 80_000_000) {
  run(3000);
  maxLevel = Math.max(maxLevel, P(1));
  if (m.score - lastScore === 10) jumps++;
  lastScore = m.score;
  if (P(0x11) || P(3) === 2 || m.pending.length) continue;
  const x = P(4), f = P(5), st = P(3);
  if (st === 1) { m.queueKey(119); continue; }
  const want = LAD[f], dir = want > x ? 1 : -1;
  let danger = false, near = false;
  for (let k = 0; k < 4; k++) {
    const bx = P(8 + k); if (bx === 0xff || P(0xc + k) !== f || P(0x14 + k)) continue;
    const toward = (f & 1 ? 1 : -1) * (x - bx) > 0, d = Math.abs(bx - x);
    if (toward && d >= 1 && d <= 3) danger = true; if (toward && d === 4) near = true;
  }
  if (danger) { const face = P(0x13) ? -1 : 1; m.queueKey(face === dir || x === want ? 32 : dir > 0 ? 100 : 97); if (face !== dir && x !== want) m.queueKey(32); continue; }
  if (!near) m.queueKey(x === want ? 119 : dir > 0 ? 100 : 97);
}
const over = m.gameOver, score = m.score;
m.queueKey(32); run(60000);
const ok = over && score > 0 && maxLevel > 0 && jumps > 0 && !m.gameOver && m.score === 0;
console.log(`climber: score ${score}, levels cleared ${maxLevel}, drums jumped ${jumps}, game over ${over} at ${m.cycle.toLocaleString()} cycles, restart ok ${!m.gameOver && m.score === 0} ${ok ? 'PASS' : 'FAIL'}`);
process.exit(ok ? 0 : 1);
