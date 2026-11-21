// Off-chain side of the score dispute game: machine hashes, memory Merkle proofs and the bisection players.
// Must match contracts/src/Tape6502Arcade.sol exactly.
import { ethers } from '../vendor/ethers.min.js';
import { Console } from './console.js';
import { packBits } from './tapecpu.js';

const LEAVES = 2048, DEPTH = 11, SNAP_EVERY = 1 << 16;
const keccak = (u8) => ethers.keccak256(u8);

export function memoryTree(mem) {
  const levels = [Array.from({ length: LEAVES }, (_, i) => keccak(mem.subarray(i * 32, i * 32 + 32)))];
  while (levels[levels.length - 1].length > 1) {
    const prev = levels[levels.length - 1], next = [];
    for (let i = 0; i < prev.length; i += 2) next.push(ethers.keccak256(ethers.concat([prev[i], prev[i + 1]])));
    levels.push(next);
  }
  return { root: levels[DEPTH][0], proof: (index) => levels.slice(0, DEPTH).map((l, d) => l[(index >> d) ^ 1]) };
}

export const leafOf = (mem, index) => ethers.hexlify(mem.subarray(index * 32, index * 32 + 32));

export function encodeEvents(events) {
  const out = new Uint8Array(events.length * 9), dv = new DataView(out.buffer);
  events.forEach(([cycle, key], i) => { dv.setBigUint64(i * 9, BigInt(cycle)); out[i * 9 + 8] = key; });
  return ethers.hexlify(out);
}

export function hashMachine(m) {
  return ethers.solidityPackedKeccak256(['bytes', 'uint8', 'uint64', 'uint8', 'uint8', 'uint32', 'bytes32'],
    [m.st, m.di, m.cycle, m.key, m.presses, m.evIdx, m.memRoot]);
}

/// Deterministic trace of one run. at(c) gives the machine at the boundary before cycle c executes;
/// key events stamped with cycle c are applied as part of cycle c (same as the contract).
export class Trace {
  constructor(chip, cart, seed, events, { tamper } = {}) {
    this.events = events.slice().sort((a, b) => a[0] - b[0]);
    this.console = new Console(chip, cart, seed);
    this.snaps = [{ ...this.console.snapshot(), evIdx: 0 }];
    this.tamper = tamper; // (cycle, mem) => mem, used only to simulate cheaters
  }
  _runTo(c) {
    const m = this.console;
    let s = this.snaps[Math.min(this.snaps.length - 1, Math.floor(c / SNAP_EVERY))];
    m.restore(s);
    let ev = s.evIdx;
    while (m.cycle < c) {
      while (ev < this.events.length && this.events[ev][0] <= m.cycle) m.setKey(this.events[ev++][1]);
      const nextEv = ev < this.events.length ? this.events[ev][0] : Infinity;
      const nextSnap = (Math.floor(m.cycle / SNAP_EVERY) + 1) * SNAP_EVERY;
      m.run(Math.max(1, Math.min(c, nextEv, nextSnap) - m.cycle));
      if (m.cycle % SNAP_EVERY === 0 && m.cycle / SNAP_EVERY === this.snaps.length) this.snaps.push({ ...m.snapshot(), evIdx: ev });
    }
    m.events.length = 0;
    return ev;
  }
  at(c) {
    const evIdx = this._runTo(c), m = this.console;
    const mem = this.tamper ? this.tamper(c, m.mem.slice()) : m.mem;
    const tree = memoryTree(mem);
    const machine = { st: ethers.hexlify(packBits(m.cpu.st)), di: m.di, cycle: c, key: m.key, presses: m.presses, evIdx, memRoot: tree.root };
    return { machine, hash: hashMachine(machine), tree, mem, score: mem[0xf8] | (mem[0xf9] << 8) };
  }
  /// Everything proveStep needs for cycle c.
  stepWitness(c) {
    const { machine, tree } = this.at(c);
    const m = this.console;
    let ev = machine.evIdx;
    const saved = m.snapshot();
    while (ev < this.events.length && this.events[ev][0] <= c) m.setKey(this.events[ev++][1]);
    const ab = m.peekAddress();
    m.restore(saved);
    const index = ab >> 5;
    return { machine, events: encodeEvents(this.events), leaf: leafOf(m.mem, index), proof: tree.proof(index), ab };
  }
  /// Final machine + score proof for claim().
  claimArgs(cycles) {
    const { machine, tree, mem, score } = this.at(cycles);
    return { score, events: encodeEvents(this.events), machine, scoreLeaf: leafOf(mem, 7), proof: tree.proof(7) };
  }
}
