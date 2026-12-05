// Referee: replays every claimed run gate by gate and challenges any score that does not match,
// then plays the bisection and executes the disputed cycle on chain. With FORK_DEMO=1 it also runs a
// demo cheater (POST :8090/cheat) that claims a fake score and defends it, so the referee can catch it.
import fs from 'fs';
import http from 'http';
import { ethers } from 'ethers';
import { Console } from '../src/lib/engine/console.ts';
import { playHeadless, dropHeadless } from '../src/lib/engine/autopilot.ts';
import { Trace } from '../src/lib/engine/prover.ts';

const env = process.env;
const provider = new ethers.JsonRpcProvider(env.RPC || 'http://localhost:8545', undefined, { polling: true, pollingInterval: 1000 });
const chain = JSON.parse(fs.readFileSync('public/assets/chain.json'));
const abi = JSON.parse(fs.readFileSync('public/assets/arcade.abi.json'));
const chip = JSON.parse(fs.readFileSync('netlist/cpu.tape.json'));
const referee = env.REFEREE_KEY ? new ethers.Wallet(env.REFEREE_KEY, provider) : await provider.getSigner(3);
const cheater = !!env.FORK_DEMO;
const cheaters = new Map(); // address -> wallet; a fresh demo wallet per cheat (entries are capped per wallet)
const arcade = new ethers.Contract(chain.arcade, abi, referee);
const me = (await referee.getAddress()).toLowerCase();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const traces = new Map(); // claimId -> { honest, claimed? }
const checked = new Set();
const carts = new Map();
const snakeCart = fs.readFileSync('games/build/snake.bin');

async function cartOf(tid) {
  if (!carts.has(tid)) carts.set(tid, ethers.getBytes(await arcade.cartOf(tid)));
  return carts.get(tid);
}
function decodeEvents(hex) {
  const b = ethers.getBytes(hex), dv = new DataView(b.buffer, b.byteOffset), out = [];
  for (let i = 0; i < b.length; i += 9) out.push([Number(dv.getBigUint64(i)), b[i + 8]]);
  return out;
}

// Public X Layer RPCs serve at most 100 blocks of logs per query, so find a claim's block by its timestamp first.
const claimLogs = new Map();
async function claimLog(id, at) {
  if (claimLogs.has(id)) return claimLogs.get(id);
  const tip = await provider.getBlockNumber();
  let lo = chain.arcadeBlock || 0, hi = tip;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if ((await provider.getBlock(mid)).timestamp < at) lo = mid + 1; else hi = mid;
  }
  const [l] = await arcade.queryFilter(arcade.filters.Claimed(null, id), lo, Math.min(lo + 99, tip));
  if (l) claimLogs.set(id, l);
  return l;
}

async function tick() {
  const n = Number(await arcade.claimCount());
  for (let id = 0; id < n; id++) {
    const c = await arcade.claims(id);
    const status = Number(c.status);
    if (status === 1 && !checked.has(id)) {
      const l = await claimLog(id, Number(c.claimedAt));
      if (!l) continue;
      checked.add(id);
      const entry = await arcade.entries(c.entryId);
      const honest = new Trace(chip, await cartOf(Number(entry.tid)), Number(entry.seed), decodeEvents(l.args.events));
      traces.set(id, { ...(traces.get(id) || {}), honest });
      const truth = honest.at(Number(c.cycles));
      if (truth.hash === c.finalHash) { log(`claim #${id} score ${c.score}: replayed ${c.cycles} cycles, correct`); continue; }
      log(`claim #${id} score ${c.score}: replay gives score ${truth.score}. Challenging.`);
      const t = await arcade.tournament(entry.tid);
      await (await arcade.challenge(id, { value: t.bond })).wait();
    }
    if (status !== 2) continue;
    const tr = traces.get(id);
    const lo = Number(c.lo), hi = Number(c.hi), mid = Math.floor((lo + hi) / 2), turn = Number(c.turn);
    if (c.challenger.toLowerCase() === me && tr?.honest) {
      if (turn === 1) {
        const agree = tr.honest.at(mid).hash === c.midHash;
        await (await arcade.pickSide(id, agree)).wait();
        log(`claim #${id}: cycles ${lo}..${hi}, ${agree ? 'agree' : 'disagree'} at ${mid}`);
      } else if (turn === 2) {
        const w = tr.honest.stepWitness(lo);
        const rc = await (await arcade.proveStep(id, w.machine, w.events, w.leaf, w.proof)).wait();
        log(`claim #${id}: executed cycle ${lo} on chain (gas ${rc.gasUsed})`);
      }
    }
    const cw = cheaters.get(c.player.toLowerCase());
    if (cw && turn === 0 && tr?.claimed) {
      await (await arcade.connect(cw).postMid(id, tr.claimed.at(mid).hash)).wait();
    }
  }
}

async function cheat(tid = chain.tournamentId) {
  const w = ethers.Wallet.createRandom().connect(provider);
  await provider.send('anvil_setBalance', [w.address, '0x16345785d8a0000']);
  cheaters.set(w.address.toLowerCase(), w);
  const a = arcade.connect(w);
  const rc = await (await a.enter(tid)).wait();
  const { entryId, seed } = rc.logs.map((x) => a.interface.parseLog(x)).find((x) => x?.name === 'Entered').args;
  const cart = await cartOf(tid);
  const m = new Console(chip, cart, Number(seed));
  const game = Buffer.from(cart).equals(snakeCart) ? playHeadless(m, { targetScore: 2 }) : dropHeadless(m);
  const fake = game.score + 40;
  const tamper = (c, mem) => { if (c === game.cycles) { mem[0xf8] = fake & 255; mem[0xf9] = fake >> 8; } return mem; };
  const claimed = new Trace(chip, cart, Number(seed), game.events, { tamper });
  const args = claimed.claimArgs(game.cycles);
  const t = await arcade.tournament(tid);
  const rc2 = await (await a.claim(entryId, args.score, args.events, args.machine, args.scoreLeaf, args.proof, { value: t.bond })).wait();
  const id = Number(rc2.logs.map((x) => a.interface.parseLog(x)).find((x) => x?.name === 'Claimed').args.claimId);
  traces.set(id, { claimed });
  log(`demo cheater: really scored ${game.score}, claimed ${fake} as claim #${id}`);
  return { claimId: id, real: game.score, claimed: fake };
}

if (cheater) {
  http.createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/cheat') { res.writeHead(404); return res.end(); }
    try {
      const chunks = []; for await (const c of req) chunks.push(c);
      const tid = Number(JSON.parse(Buffer.concat(chunks).toString() || '{}').tid ?? chain.tournamentId);
      if (!Number.isInteger(tid) || tid < 0 || tid >= Number(await arcade.tournamentCount())) throw new Error('no such tournament');
      // Playing the run takes a while, so answer at once with the claim id the cheater will get.
      const next = Number(await arcade.claimCount());
      res.writeHead(202, { 'content-type': 'application/json' }); res.end(JSON.stringify({ next }));
      cheat(tid).catch((e) => log('demo cheater failed', e.shortMessage || e.message)); }
    catch (e) { res.writeHead(500); res.end(e.message); }
  }).listen(8090, () => log('demo cheater listening on :8090'));
}

log(`watchtower for arcade ${chain.arcade} as ${me}`);
let busy = false;
setInterval(async () => {
  if (busy) return; busy = true;
  try { await tick(); } catch (e) { log('error', e.shortMessage || e.message); } finally { busy = false; }
}, 2000);
