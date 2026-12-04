// End-to-end on a fork of X Layer mainnet with the real taped-out 6502 circuit:
// tournament -> two players -> honest claim + cheating claim -> disputes settled by one on-chain cycle -> payout.
import fs from 'fs';
import { ethers } from 'ethers';
import { Console } from '../src/lib/engine/console.ts';
import { playHeadless } from '../src/lib/engine/autopilot.ts';
import { Trace } from '../src/lib/engine/prover.ts';

const RPC = process.env.RPC || 'http://localhost:8545';
const provider = new ethers.JsonRpcProvider(RPC);
const chain = JSON.parse(fs.readFileSync('public/assets/chain.json'));
const chip = JSON.parse(fs.readFileSync('netlist/cpu.tape.json'));
const cart = new Uint8Array(fs.readFileSync('games/build/snake.bin'));
const art = JSON.parse(fs.readFileSync('contracts/out/Tape6502Arcade.sol/Tape6502Arcade.json'));
const [sponsor, alice, bob, carol] = await Promise.all([0, 1, 2, 3].map((i) => provider.getSigner(i)));
const STATUS = ['None', 'Pending', 'Disputed', 'Valid', 'Invalid'];
const fmt = (w) => ethers.formatEther(w);
let gasProve = 0n;

const factory = new ethers.ContractFactory(art.abi, art.bytecode.object, sponsor);
const arcade = await (await factory.deploy(chain.circuits, chain.circuitId)).waitForDeployment();
console.log('arcade', await arcade.getAddress());

const now = (await provider.getBlock('latest')).timestamp;
const bond = ethers.parseEther('0.001');
await (await arcade.createTournament('NAND Snake Cup #1', cart, now - 10, now + 3600, 600, 300, bond, { value: ethers.parseEther('0.05') })).wait();
console.log('tournament 0 created, prize 0.05 OKB');

async function play(signer, target, cheatBy = 0) {
  const a = arcade.connect(signer);
  const rc = await (await a.enter(0)).wait();
  const ev = rc.logs.map((l) => a.interface.parseLog(l)).find((l) => l?.name === 'Entered');
  const { entryId, seed } = ev.args;
  const m = new Console(chip, cart, Number(seed));
  const game = playHeadless(m, { targetScore: target });
  const honest = new Trace(chip, cart, Number(seed), game.events);
  const tamper = cheatBy ? (c, mem) => { if (c === game.cycles) { const s = (mem[0xf8] | (mem[0xf9] << 8)) + cheatBy; mem[0xf8] = s & 255; mem[0xf9] = s >> 8; } return mem; } : undefined;
  const claimed = cheatBy ? new Trace(chip, cart, Number(seed), game.events, { tamper }) : honest;
  const args = claimed.claimArgs(game.cycles);
  const rc2 = await (await a.claim(entryId, args.score, args.events, args.machine, args.scoreLeaf, args.proof, { value: bond })).wait();
  const claimId = rc2.logs.map((l) => a.interface.parseLog(l)).find((l) => l?.name === 'Claimed').args.claimId;
  console.log(`${cheatBy ? 'bob (cheater)' : 'alice'}: seed 0x${Number(seed).toString(16)}, real score ${game.score}, claimed ${args.score}, ${game.cycles} cycles, claim #${claimId}, gas ${rc2.gasUsed}`);
  return { claimId, honest, claimed };
}

async function dispute(claimId, claimant, claimantTrace, challengerTrace) {
  await (await arcade.connect(carol).challenge(claimId, { value: bond })).wait();
  let rounds = 0;
  for (;;) {
    const c = await arcade.claims(claimId);
    if (STATUS[Number(c.status)] !== 'Disputed') return STATUS[Number(c.status)];
    const lo = Number(c.lo), hi = Number(c.hi), mid = Math.floor((lo + hi) / 2);
    if (Number(c.turn) === 0) {
      await (await arcade.connect(claimant).postMid(claimId, claimantTrace.at(mid).hash)).wait();
      rounds++;
    } else if (Number(c.turn) === 1) {
      await (await arcade.connect(carol).pickSide(claimId, challengerTrace.at(mid).hash === c.midHash)).wait();
    } else {
      const w = challengerTrace.stepWitness(lo);
      const rc = await (await arcade.connect(carol).proveStep(claimId, w.machine, w.events, w.leaf, w.proof)).wait();
      gasProve = rc.gasUsed;
      const ex = rc.logs.map((l) => arcade.interface.parseLog(l)).find((l) => l?.name === 'StepExecuted');
      console.log(`  ${rounds} bisection rounds -> cycle ${lo} executed on chain by the TapeOut circuit (address 0x${w.ab.toString(16)}), claimant right: ${ex.args.claimantRight}, gas ${rc.gasUsed}`);
    }
  }
}

// anti-abuse: entry cap and real-time limit
for (let i = 0; i < 3; i++) await (await arcade.connect(carol).enter(0)).wait();
const expectRevert = async (p, reason) => { try { await p; } catch (e) { if ((e.shortMessage || e.message).includes(reason)) return console.log(`  reverted as expected: ${reason}`); throw e; } throw new Error(`expected revert ${reason}`); };
await expectRevert(arcade.connect(carol).enter(0), 'entry limit');
{
  const ent = Number(await arcade.entryCount()) - 1, seed = Number((await arcade.entries(ent)).seed);
  const args = new Trace(chip, cart, seed, []).claimArgs(1000);
  await provider.send('evm_increaseTime', [300]); await provider.send('evm_mine', []);
  await expectRevert(arcade.connect(carol).claim(ent, args.score, args.events, args.machine, args.scoreLeaf, args.proof, { value: bond }), 'too slow');
}

const a = await play(alice, 4);
const b = await play(bob, 2, 50);

console.log('carol challenges bob:');
const rb = await dispute(b.claimId, bob, b.claimed, b.honest);
console.log('  bob claim ->', rb);
console.log('carol (wrongly) challenges alice:');
const ra = await dispute(a.claimId, alice, a.honest, a.honest);
console.log('  alice claim ->', ra);

await provider.send('evm_increaseTime', [3600 + 700]);
await provider.send('evm_mine', []);
const rc = await (await arcade.finalize(0)).wait();
const fin = rc.logs.map((l) => arcade.interface.parseLog(l)).find((l) => l?.name === 'Finalized');
console.log(`finalized: winner ${fin.args.winner === (await alice.getAddress()) ? 'alice' : fin.args.winner}, payout ${fmt(fin.args.payout)} OKB`);
for (const [n, s] of [['alice', alice], ['bob', bob], ['carol', carol], ['sponsor/owner', sponsor]]) console.log(`  credit ${n}: ${fmt(await arcade.credit(await s.getAddress()))} OKB`);

const ok = rb === 'Invalid' && ra === 'Valid' && fin.args.winner === (await alice.getAddress());
console.log(ok ? 'E2E PASS' : 'E2E FAIL');
process.exit(ok ? 0 : 1);
