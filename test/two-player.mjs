// 2-player modes: player 2's keys take over the chip's side, presses from both players in the same instant both land,
// the match ends normally, and 2-player matches never score.
import fs from 'fs';
import { Console } from '../src/lib/engine/console.ts';
import { assemble } from '../src/lib/engine/asm.ts';
const chip = JSON.parse(fs.readFileSync('netlist/cpu.tape.json'));
const build = (n) => { const r = assemble(fs.readFileSync(`games/${n}.s`, 'utf8'), { include: (f) => fs.readFileSync(`games/${f}`, 'utf8') }); if (r.errors.length) throw new Error(JSON.stringify(r.errors)); return r.bytes; };
const run = (m, n) => { for (let d = 0; d < n; d += 500) { m.pump(); m.run(500); } };
const press = (m, ...ks) => ks.forEach((k) => m.queueKey(k.charCodeAt(0)));
let fail = false;
const check = (name, ok, msg) => { if (!ok) fail = true; console.log(`${name}: ${msg} ${ok ? 'ok' : 'FAIL'}`); };

const cases = {
  volley: { two: 0x30, p1: 0x10, p2: 0x11, up: ['w', 'i'], bot: (m) => { const c = m.mem[0x10] + 2, b = m.mem[0x13]; return b < c ? 'w' : b > c ? 's' : null; } },
  tanks: { two: 0x50, p1: 0x32, p2: 0x33, up: ['w', 'i'], bot: (m, rnd) => {
    const x = m.mem[0x30], y = m.mem[0x32], ex = m.mem[0x31], ey = m.mem[0x33], d = m.mem[0x34];
    if (rnd() < 0.25) return 'wasd'[(rnd() * 4) | 0];
    if (Math.abs(ey - y) <= 1) { const f = ex > x ? 3 : 1; return d === f ? ' ' : 'wasd'[f]; }
    if (Math.abs(ex - x) <= 1) { const f = ey > y ? 2 : 0; return d === f ? ' ' : 'wasd'[f]; }
    return ey > y ? 's' : 'w';
  }, bot2: (m, rnd) => {
    const x = m.mem[0x31], y = m.mem[0x33], ex = m.mem[0x30], ey = m.mem[0x32], d = m.mem[0x35];
    if (rnd() < 0.3) return 'ijkl'[(rnd() * 4) | 0];
    if (Math.abs(ey - y) <= 1) { const f = ex > x ? 3 : 1; return d === f ? 'o' : 'ijkl'[f]; }
    if (Math.abs(ex - x) <= 1) { const f = ey > y ? 2 : 0; return d === f ? 'o' : 'ijkl'[f]; }
    return ey > y ? 'k' : 'i';
  } },
  fight: { two: 0x46, p1: 0x10, p2: 0x11, up: ['a', 'l'], bot: (m) => { const d = m.mem[0x11] - m.mem[0x10]; return d > 8 ? 'd' : d === 8 ? 's' : ' '; } },
};
for (const [name, c] of Object.entries(cases)) {
  const m = new Console(chip, build(name), 0x2b2b2b2b);
  run(m, 20000); press(m, ' '); run(m, name === 'fight' ? 400000 : 300000);
  const a1 = m.mem[c.p1], a2 = m.mem[c.p2];
  press(m, ...c.up); run(m, 40000);
  check(name, m.mem[c.two] === 1, 'player 2 joins on a player 2 key');
  check(name, m.mem[c.p1] !== a1 && m.mem[c.p2] !== a2, `both presses in the same instant land (p1 ${a1}->${m.mem[c.p1]}, p2 ${a2}->${m.mem[c.p2]})`);
  let s = 3; const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
  while (!m.gameOver && m.cycle < 60_000_000) { run(m, 3000); const k = c.bot(m, rnd); if (k) press(m, k); if (c.bot2) { const k2 = c.bot2(m, rnd); if (k2) press(m, k2); } }
  check(name, m.gameOver && m.score === 0, `match ends unscored (over ${m.gameOver}, score ${m.score}, ${m.cycle.toLocaleString()} cycles)`);
  press(m, 'o'); run(m, 60000);
  check(name, !m.gameOver, 'player 2 can restart');
}
process.exit(fail ? 1 : 0);
