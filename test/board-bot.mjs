// Board cartridges: a lookahead bot plays Gate Four against the chip (and later Gate Reversi), checking scoring,
// the end of the run, a 2-player match that is never scored, and the return to the menu.
import fs from 'fs';
import { Console } from '../src/lib/engine/console.ts';
import { assemble } from '../src/lib/engine/asm.ts';
const chip = JSON.parse(fs.readFileSync('netlist/cpu.tape.json'));
const build = (n) => { const r = assemble(fs.readFileSync(`games/${n}.s`, 'utf8'), { include: (f) => fs.readFileSync(`games/${f}`, 'utf8') }); if (r.errors.length) throw new Error(JSON.stringify(r.errors)); return r.bytes; };
const run = (m, n) => { for (let d = 0; d < n; d += 500) { m.pump(); m.run(500); } };
const key = (m, k) => { m.queueKey(k.charCodeAt(0)); run(m, 4000); };
const B = 0x610, CUR = 0x602, TURN = 0x603, STAT = 0x604, TWO = 0x605, TALLY = 0x606;
let fail = false;
const check = (name, ok, msg) => { if (!ok) fail = true; console.log(`${name}: ${msg} ${ok ? 'ok' : 'FAIL'}`); };

// ---- four in a row: negamax over 7 columns
const lines = [];
for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
  const l = [0, 1, 2, 3].map((k) => [r + dr * k, c + dc * k]);
  if (l.every(([y, x]) => y >= 0 && y < 6 && x >= 0 && x < 7)) lines.push(l.map(([y, x]) => y * 8 + x));
}
const won = (b, p) => lines.some((l) => l.every((i) => b[i] === p));
const low = (b, c) => { for (let r = 5; r >= 0; r--) if (!b[r * 8 + c]) return r * 8 + c; return -1; };
const evalB = (b, p) => lines.reduce((s, l) => { const a = l.filter((i) => b[i] === p).length, o = l.filter((i) => b[i] === 3 - p).length; return s + (o ? 0 : a * a) - (a ? 0 : o * o); }, 0);
function nega(b, p, d) {
  let best = -1e9, col = -1;
  for (const c of [3, 2, 4, 1, 5, 0, 6]) {
    const i = low(b, c); if (i < 0) continue;
    b[i] = p; const v = won(b, p) ? 1e6 + d : d ? -nega(b, 3 - p, d - 1)[0] : evalB(b, p); b[i] = 0;
    if (v > best) { best = v; col = c; }
  }
  return col < 0 ? [0, -1] : [best, col];
}
function playFour(m, pick) {
  let guard = 0;
  while (!m.gameOver && guard++ < 4000) {
    run(m, 6000);
    if (m.mem[STAT] !== 0 || (!m.mem[TWO] && m.mem[TURN] !== 1)) continue;
    const b = Array.from(m.mem.slice(B, B + 64)), p = m.mem[TURN], col = pick(b, p);
    const [l, r] = p === 2 ? ['j', 'l'] : ['a', 'd'];
    while (m.mem[CUR] > col) key(m, l);
    while (m.mem[CUR] < col) key(m, r);
    key(m, p === 2 ? 'o' : ' ');
  }
}
{
  const m = new Console(chip, build('four'), 0x5eed1234);
  run(m, 40000);
  check('four', m.mem[STAT] === 4 && m.mem[0x600] === 2, 'boots to the board-mode menu');
  key(m, ' '); run(m, 20000);
  check('four', m.mem[STAT] === 0 && m.mem[TWO] === 0, '1-player game starts');
  playFour(m, (b, p) => nega(b, p, 4)[1]);
  check('four', m.gameOver && m.score > 0 && m.mem[TALLY] > 0, `run ends after the chip wins (games won ${m.mem[TALLY]}, chip ${m.mem[TALLY + 1]}, score ${m.score}, ${m.cycle.toLocaleString()} cycles)`);
  key(m, ' '); run(m, 20000);
  check('four', !m.gameOver && m.score === 0 && m.mem[STAT] === 4, 'Space returns to the menu');
  key(m, 's'); key(m, ' '); run(m, 20000);
  check('four', m.mem[TWO] === 1 && m.mem[STAT] === 0, '2-player game starts');
  let s = 7; const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
  playFour(m, (b, p) => (p === 1 ? nega(b, p, 2)[1] : (() => { let c; do c = (rnd() * 7) | 0; while (low(b, c) < 0); return c; })()));
  check('four', m.gameOver && m.score === 0 && Math.max(m.mem[TALLY], m.mem[TALLY + 1]) === 3, `2-player match ends at 3 wins, unscored (${m.mem[TALLY]}-${m.mem[TALLY + 1]}, score ${m.score})`);
}
// ---- reversi: greedy on square weight, taken from the screen's legal-move marks
const W = [99, -8, 8, 6, 6, 8, -8, 99, -8, -24, -4, -3, -3, -4, -24, -8, 8, -4, 7, 4, 4, 7, -4, 8, 6, -3, 4, 0, 0, 4, -3, 6];
const weight = (i) => W[(i >> 3 < 4 ? i >> 3 : 7 - (i >> 3)) * 8 + (i & 7)] ?? 0;
function playReversi(m, pick) {
  let guard = 0;
  while (!m.gameOver && guard++ < 3000) {
    run(m, 8000);
    const legal = []; for (let i = 0; i < 64; i++) if (m.mem[B + i] === 3) legal.push(i);
    if (m.mem[STAT] !== 0 || !legal.length) continue;
    const p = m.mem[TURN], to = pick(legal, p), up = p === 2 ? 'ijkl' : 'wasd';
    while ((m.mem[CUR] >> 3) > (to >> 3)) key(m, up[0]);
    while ((m.mem[CUR] >> 3) < (to >> 3)) key(m, up[2]);
    while ((m.mem[CUR] & 7) > (to & 7)) key(m, up[1]);
    while ((m.mem[CUR] & 7) < (to & 7)) key(m, up[3]);
    key(m, p === 2 ? 'o' : ' ');
  }
}
{
  const m = new Console(chip, build('reversi'), 0x5eed1234);
  run(m, 40000);
  check('reversi', m.mem[STAT] === 4 && m.mem[0x601] === 1, 'boots to the board-mode menu');
  key(m, ' '); run(m, 60000);
  const marks = Array.from(m.mem.slice(B, B + 64)).filter((v) => v === 3).length;
  check('reversi', m.mem[STAT] === 0 && m.mem[TALLY] === 2 && m.mem[TALLY + 1] === 2 && marks === 4, `1-player game starts with 4 discs and 4 legal moves (${marks})`);
  playReversi(m, (legal) => legal.reduce((a, b) => (weight(b) > weight(a) ? b : a)));
  check('reversi', m.gameOver && m.mem[0x60c] > 0, `run ends after the chip wins (games won ${m.mem[0x60c]}, score ${m.score}, discs ${m.mem[TALLY]}-${m.mem[TALLY + 1]}, ${m.cycle.toLocaleString()} cycles)`);
  key(m, ' '); run(m, 20000);
  check('reversi', !m.gameOver && m.score === 0 && m.mem[STAT] === 4, 'Space returns to the menu');
  key(m, 's'); key(m, ' '); run(m, 60000);
  let s = 9; const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
  playReversi(m, (legal, p) => (p === 1 ? legal.reduce((a, b) => (weight(b) > weight(a) ? b : a)) : legal[(rnd() * legal.length) | 0]));
  check('reversi', m.gameOver && m.score === 0 && Math.max(m.mem[0x60c], m.mem[0x60d]) === 2, `2-player match ends at 2 wins, unscored (${m.mem[0x60c]}-${m.mem[0x60d]}, score ${m.score})`);
}
process.exit(fail ? 1 : 0);
