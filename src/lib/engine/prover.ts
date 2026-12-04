// Off-chain side of the score dispute game: machine hashes, memory Merkle proofs and the bisection players.
// Must match contracts/src/Tape6502Arcade.sol exactly.
import { ethers } from 'ethers';
import { Console, type KeyEvent, type Snapshot } from './console.ts';
import { packBits, type Chip } from './tapecpu.ts';

const LEAVES = 2048, DEPTH = 11, SNAP_EVERY = 1 << 16;
const keccak = (u8: Uint8Array): string => ethers.keccak256(u8);

export interface MemoryTree { root: string; proof: (index: number) => string[] }

export function memoryTree(mem: Uint8Array): MemoryTree {
  const levels = [Array.from({ length: LEAVES }, (_, i) => keccak(mem.subarray(i * 32, i * 32 + 32)))];
  while (levels[levels.length - 1].length > 1) {
    const prev = levels[levels.length - 1], next: string[] = [];
    for (let i = 0; i < prev.length; i += 2) next.push(ethers.keccak256(ethers.concat([prev[i], prev[i + 1]])));
    levels.push(next);
  }
  return { root: levels[DEPTH][0], proof: (index: number) => levels.slice(0, DEPTH).map((l, d) => l[(index >> d) ^ 1]) };
}

export const leafOf = (mem: Uint8Array, index: number): string => ethers.hexlify(mem.subarray(index * 32, index * 32 + 32));

export function encodeEvents(events: KeyEvent[]): string {
  const out = new Uint8Array(events.length * 9), dv = new DataView(out.buffer);
  events.forEach(([cycle, key], i) => { dv.setBigUint64(i * 9, BigInt(cycle)); out[i * 9 + 8] = key; });
  return ethers.hexlify(out);
}

/** The machine tuple the arcade contract hashes; st is the packed latch state as hex. */
export interface Machine { st: string; di: number; cycle: number; key: number; presses: number; evIdx: number; memRoot: string }

export function hashMachine(m: Machine): string {
  return ethers.solidityPackedKeccak256(['bytes', 'uint8', 'uint64', 'uint8', 'uint8', 'uint32', 'bytes32'],
    [m.st, m.di, m.cycle, m.key, m.presses, m.evIdx, m.memRoot]);
}

// Deterministic trace of one run. at(c) gives the machine at the boundary before cycle c executes;
// key events stamped with cycle c are applied as part of cycle c (same as the contract).
type Tamper = (cycle: number, mem: Uint8Array) => Uint8Array;

export interface TracePoint { machine: Machine; hash: string; tree: MemoryTree; mem: Uint8Array; score: number }

export class Trace {
  readonly events: KeyEvent[];
  readonly console: Console;
  private readonly snaps: (Snapshot & { evIdx: number })[];
  private readonly tamper?: Tamper;

  constructor(chip: Chip, cart: Uint8Array, seed: number, events: KeyEvent[], { tamper }: { tamper?: Tamper } = {}) {
    this.events = events.slice().sort((a, b) => a[0] - b[0]);
    this.console = new Console(chip, cart, seed);
    this.snaps = [{ ...this.console.snapshot(), evIdx: 0 }];
    this.tamper = tamper; // (cycle, mem) => mem, used only to simulate cheaters
  }
  private runTo(c: number): number {
    const m = this.console;
    const s = this.snaps[Math.min(this.snaps.length - 1, Math.floor(c / SNAP_EVERY))];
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
  at(c: number): TracePoint {
    const evIdx = this.runTo(c), m = this.console;
    const mem = this.tamper ? this.tamper(c, m.mem.slice()) : m.mem;
    const tree = memoryTree(mem);
    const machine: Machine = { st: ethers.hexlify(packBits(m.cpu.st)), di: m.di, cycle: c, key: m.key, presses: m.presses, evIdx, memRoot: tree.root };
    return { machine, hash: hashMachine(machine), tree, mem, score: mem[0xf8] | (mem[0xf9] << 8) };
  }
  // Everything proveStep needs for cycle c.
  stepWitness(c: number) {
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
  // Final machine + score proof for claim().
  claimArgs(cycles: number) {
    const { machine, tree, mem, score } = this.at(cycles);
    return { score, events: encodeEvents(this.events), machine, scoreLeaf: leafOf(mem, 7), proof: tree.proof(7) };
  }
}
