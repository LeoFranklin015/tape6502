// NAND Fighter smoke test: a scripted player walks in and punches/kicks; checks damage, round wins, score and knockout.
import fs from 'fs';
import { Console } from '../src/lib/engine/console.ts';
const chip = JSON.parse(fs.readFileSync('netlist/cpu.tape.json'));
const m = new Console(chip, new Uint8Array(fs.readFileSync('games/build/fight.bin')), Number(process.argv[2] || 0x1234abcd));
const z = (a) => m.mem[a];
let rounds = 0, lastLvl = 0, minCpuHp = 12, minHp = 12, i = 0;
m.run(200000);
while (!m.gameOver && m.cycle < 40_000_000) {
  const dist = z(0x11) - z(0x10);
  const k = dist > 8 ? 'd' : dist === 8 ? 's' : i % 3 === 2 ? 'a' : ' ';
  m.setKey(k.charCodeAt(0)); m.run(9000 + (i++ % 4) * 3000);
  minCpuHp = Math.min(minCpuHp, z(0x19)); minHp = Math.min(minHp, z(0x18));
  if (z(0x28) !== lastLvl) { rounds++; lastLvl = z(0x28); console.log(`round ${rounds} won at cycle ${m.cycle}, score ${m.score}, player hp ${z(0x18)}`); }
}
console.log(`game over ${m.gameOver} after ${rounds} round wins, score ${m.score}, lowest cpu hp ${minCpuHp}, lowest player hp ${minHp}, ${m.cycle} cycles`);
if (!(minCpuHp < 12 && minHp < 12 && rounds >= 1 && m.score >= 10 && m.gameOver)) { console.log('FAIL'); process.exit(1); }
console.log('PASS');
