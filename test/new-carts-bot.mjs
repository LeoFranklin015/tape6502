// Brick breaker, space shooter, maze chase, paddle duel and tank duel: a simple bot plays each until game over, then Space restarts it.
import fs from 'fs';
import { Console } from '../src/lib/engine/console.ts';
import { assemble } from '../src/lib/engine/asm.ts';
const chip = JSON.parse(fs.readFileSync('netlist/cpu.tape.json'));
const build = (n) => { const r = assemble(fs.readFileSync(`games/${n}.s`, 'utf8'), { include: (f) => fs.readFileSync(`games/${f}`, 'utf8') }); if (r.errors.length) throw new Error(JSON.stringify(r.errors)); return r.bytes; };
const bots = {
  breaker: (m) => { if (m.cycle > 12_000_000) return null; const b = m.mem[0x11], p = m.mem[0x10]; return b < p + 2 ? 'a' : b > p + 3 ? 'd' : null; },
  invaders: (m) => {
    const ship = m.mem[0x14] + 1, fx = m.mem[0x10], alive = m.mem.slice(0x40, 0x54);
    const cols = [0, 1, 2, 3, 4].filter((c) => [0, 1, 2, 3].some((r) => alive[r * 5 + c]));
    if (!cols.length) return null;
    const tx = fx + 5 * cols.reduce((a, c) => Math.abs(fx + 5 * c + 1 - ship) < Math.abs(fx + 5 * a + 1 - ship) ? c : a) + 1;
    return tx < ship ? 'a' : tx > ship ? 'd' : ' ';
  },
  maze: (m, rnd) => {
    const x = m.mem[0x10], y = m.mem[0x11], dir = m.mem[0x12], dx = [0, -1, 0, 1], dy = [-1, 0, 1, 0];
    const open = [0, 1, 2, 3].filter((d) => m.mem[0x3000 + (y + dy[d]) * 32 + x + dx[d]] !== 9);
    const dots = open.filter((d) => m.mem[0x3000 + (y + dy[d]) * 32 + x + dx[d]] >= 12);
    const pick = dots.length ? dots : open.filter((d) => d !== (dir ^ 2));
    return 'wasd'[(pick.length ? pick : open)[(rnd() * (pick.length || open.length)) | 0]];
  },
  volley: (m) => { const c = m.mem[0x10] + 2, b = m.mem[0x13]; return b < c ? 'w' : b > c ? 's' : null; },
  tanks: (m, rnd) => {
    const x = m.mem[0x30], y = m.mem[0x32], ex = m.mem[0x31], ey = m.mem[0x33], d = m.mem[0x34];
    if (rnd() < 0.25) return 'wasd'[(rnd() * 4) | 0];
    if (Math.abs(ey - y) <= 1) { const f = ex > x ? 3 : 1; return d === f ? ' ' : 'wasd'[f]; }
    if (Math.abs(ex - x) <= 1) { const f = ey > y ? 2 : 0; return d === f ? ' ' : 'wasd'[f]; }
    return ey > y ? 's' : 'w';
  },
};
let fail = false;
const only = process.argv.slice(2);
for (const [name, bot] of Object.entries(bots).filter(([n]) => !only.length || only.includes(n))) {
  const m = new Console(chip, build(name), 0x1234abcd);
  let s = 7; const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
  let last = -1;
  m.run(20000);
  while (!m.gameOver && m.cycle < 40_000_000) {
    m.run(name === 'maze' ? 9000 : 3000);
    if (m.gameOver) break;
    if (m.score < last) { fail = true; console.log(name, 'score went down'); }
    last = m.score;
    const k = bot(m, rnd); if (k) m.setKey(k.charCodeAt(0));
  }
  const score = m.score, over = m.gameOver;
  m.setKey(32); m.run(60000);
  const ok = score > 10 && over && !m.gameOver && m.score === 0;
  if (!ok) fail = true;
  console.log(`${name}: score ${score}, game over ${over} at ${m.cycle.toLocaleString()} cycles, restart ok ${!m.gameOver && m.score === 0} ${ok ? 'PASS' : 'FAIL'}`);
}
process.exit(fail ? 1 : 0);
