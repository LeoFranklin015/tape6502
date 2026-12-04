// Run a real game in the browser simulator, then ask the taped-out circuit to compute
// the next clock cycle at several points and compare state + outputs bit for bit.
import fs from 'fs';
import { Console } from '../src/lib/engine/console.ts';
import { checkCycleOnChain } from '../src/lib/engine/chain.ts';

const rpc = process.env.RPC || 'http://localhost:8545';
const chain = { ...JSON.parse(fs.readFileSync('public/assets/chain.json')), rpc };
const chip = JSON.parse(fs.readFileSync('netlist/cpu.tape.json'));
const cart = new Uint8Array(fs.readFileSync('games/build/snake.bin'));
const m = new Console(chip, cart, 0x1234abcd);
const points = [0, 1, 2, 3, 4, 5, 10, 50, 1000, 30000, 200000, 400001];
let fail = 0;
for (const p of points) {
  if (p === 400001) m.setKey(0x77);
  m.run(p - m.cycle);
  const t0 = Date.now();
  const r = await checkCycleOnChain(m, chain);
  if (!r.match) fail++;
  console.log(`cycle ${p}: ${r.match ? 'MATCH' : 'MISMATCH'} ab=0x${r.ab.toString(16).padStart(4, '0')} (${Date.now() - t0} ms)`);
}
process.exit(fail ? 1 : 0);
