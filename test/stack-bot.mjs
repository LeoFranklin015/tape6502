// Gate Stack smoke test: a greedy bot plays on the gate-level console; checks rows clear and scores add up.
import fs from 'fs';
import { Console } from '../src/lib/engine/console.ts';
const chip = JSON.parse(fs.readFileSync('netlist/cpu.tape.json'));
const cart = new Uint8Array(fs.readFileSync('games/build/stack.bin'));
const S = [[4,5,6,7,2,6,10,14,8,9,10,11,1,5,9,13],[1,2,5,6,1,2,5,6,1,2,5,6,1,2,5,6],[1,4,5,6,1,5,6,9,4,5,6,9,1,4,5,9],
  [1,2,4,5,1,5,6,10,5,6,8,9,0,4,5,9],[0,1,5,6,2,5,6,9,4,5,9,10,1,4,5,8],[0,4,5,6,1,2,5,9,4,5,6,10,1,5,8,9],[2,4,5,6,1,5,9,10,4,5,6,8,0,1,5,9]];
const cells = (t, r, x, y) => S[t].slice(r * 4, r * 4 + 4).map((b) => [x + (b & 3), y + (b >> 2)]);
const m = new Console(chip, cart, Number(process.argv[2] || 0x1234abcd));
const key = (k) => { m.setKey(k); m.run(9000); };
m.run(60000);
let pieces = 0, expect = 0, maxPieces = Number(process.argv[3] || 40);
while (!m.gameOver && pieces < maxPieces) {
  const [px, py, pr, pt] = [m.mem[0x10], m.mem[0x11], m.mem[0x12], m.mem[0x13]];
  const mine = new Set(cells(pt, pr, px, py).map(([x, y]) => y * 32 + x));
  const filled = (x, y) => x < 11 || x > 20 || y > 30 || (y >= 0 && m.mem[0x200 + y * 32 + x] && !mine.has(y * 32 + x));
  let best = null;
  for (let r = 0; r < 4; r++) for (let x = 7; x <= 21; x++) {
    if (cells(pt, r, x, 0).some(([a, b]) => filled(a, b))) continue;
    let y = 0; while (!cells(pt, r, x, y + 1).some(([a, b]) => filled(a, b))) y++;
    const g = (a, b) => filled(a, b) || cells(pt, r, x, y).some(([c, d]) => c === a && d === b);
    let lines = 0, holes = 0, agg = 0, bump = 0, prev = null;
    for (let b = 0; b <= 30; b++) { let f = true; for (let a = 11; a <= 20; a++) f &&= g(a, b); lines += f; }
    for (let a = 11; a <= 20; a++) { let h = 0, seen = false; for (let b = 0; b <= 30; b++) { if (g(a, b)) { if (!seen) h = 31 - b; seen = true; } else if (seen) holes++; } agg += h; if (prev !== null) bump += Math.abs(h - prev); prev = h; }
    const sc = -0.51 * agg + 0.76 * lines - 0.36 * holes - 0.18 * bump;
    if (!best || sc > best.sc) best = { sc, r, x, lines };
  }
  if (!best) break;
  for (let i = 0; i < best.r; i++) key(0x77);
  for (let i = 0; i < Math.abs(best.x - px); i++) key(best.x < px ? 0x61 : 0x64);
  const before = m.score, linesBefore = m.mem[0x22];
  m.setKey(0x20); for (let t = 0; t < 40 && m.score === before && !m.gameOver; t++) m.run(5000); m.run(5000); pieces++;
  const cleared = m.mem[0x22] - linesBefore, gain = m.score - before;
  expect += 1 + [0, 10, 30, 50, 80][cleared];
  if (gain !== 1 + [0, 10, 30, 50, 80][cleared]) throw new Error(`piece ${pieces}: +${gain} for ${cleared} rows`);
}
const rows = [];
for (let y = 0; y < 32; y++) { let s = ''; for (let x = 8; x < 30; x++) s += ' .r.%G..`..#.@..'[m.mem[0x200 + y * 32 + x] & 15]; rows.push(s); }
console.log(rows.join('\n'));
console.log(`pieces ${pieces}, rows cleared ${m.mem[0x22]}, score ${m.score} (expected ${expect}), game over ${m.gameOver}, ${m.cycle} cycles`);
if (m.mem[0x22] < 4 || m.score !== expect) { console.log('FAIL'); process.exit(1); }
console.log('PASS');
