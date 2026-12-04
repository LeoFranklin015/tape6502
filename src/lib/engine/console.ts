// Tape6502 console: the gate-level 6502 plus 64 KB RAM and the host memory map.
// Every run is deterministic given (cartridge, seed, key events by cycle), so any score can be replayed.
import { TapeCPU, decodeNetlist, type Chip } from './tapecpu.ts';

export const MAP = { SEED: 0xf0, SCORELO: 0xf8, SCOREHI: 0xf9, GAMEOVR: 0xfa, FRAME: 0xfd, KEY: 0xff, PRESSES: 0xfe, SCREEN: 0x0200, CART: 0x0900 } as const;
export const RESET_CYCLES = 4;
export const FRAME_SHIFT = 12;
export const KEY_GAP = 2500;

/** A key press: [cycle, character code]. */
export type KeyEvent = [number, number];

export interface Snapshot { st: Uint8Array; mem: Uint8Array; cycle: number; di: number; key: number; presses: number }

// inputs: reset, DI[0..7], IRQ, NMI, RDY.  outputs: AB[0..15], DO[0..7], WE
export class Console {
  readonly chip: Chip;
  readonly cpu: TapeCPU;
  readonly cart: Uint8Array;
  seed = 0;
  mem = new Uint8Array(65536);
  cycle = 0;
  di = 0;
  key = 0;
  presses = 0;
  events: KeyEvent[] = [];
  private pending: number[] = [];
  private lastKeyAt = -KEY_GAP;

  constructor(chip: Chip, cart: Uint8Array, seed: number) {
    this.chip = chip;
    this.cpu = new TapeCPU(decodeNetlist(chip.netlist, chip.nIn), chip.nOut);
    this.cart = cart;
    this.reset(seed);
  }
  reset(seed: number): void {
    this.seed = seed >>> 0;
    this.mem = new Uint8Array(65536);
    this.mem.set(this.cart, MAP.CART);
    this.mem[0xfffc] = MAP.CART & 0xff;
    this.mem[0xfffd] = MAP.CART >> 8;
    for (let k = 0; k < 4; k++) this.mem[MAP.SEED + k] = (this.seed >>> (8 * k)) & 0xff;
    this.cpu.st.fill(0);
    this.cycle = 0;
    this.di = 0;
    this.key = 0;
    this.presses = 0;
    this.events = [];
    this.pending = [];
    this.lastKeyAt = -KEY_GAP;
  }
  setKey(k: number): void {
    this.key = k;
    this.presses = (this.presses + 1) & 0xff;
    this.events.push([this.cycle, k]);
    this.lastKeyAt = this.cycle;
  }
  // Live play: presses are queued and applied at least KEY_GAP cycles apart so the cartridge sees every one,
  // even when two players press in the same instant. Replays use the recorded cycles, so this changes nothing on chain.
  queueKey(k: number): void { if (this.pending.length < 8) this.pending.push(k); }
  pump(): void { if (this.pending.length && this.cycle - this.lastKeyAt >= KEY_GAP) this.setKey(this.pending.shift()!); }
  snapshot(): Snapshot {
    return { st: this.cpu.st.slice(), mem: this.mem.slice(), cycle: this.cycle, di: this.di, key: this.key, presses: this.presses };
  }
  restore(s: Snapshot): void {
    this.cpu.st.set(s.st); this.mem.set(s.mem);
    this.cycle = s.cycle; this.di = s.di; this.key = s.key; this.presses = s.presses;
  }
  /** Address the CPU will access on the next cycle, without changing state. */
  peekAddress(): number {
    const st = this.cpu.st.slice();
    this.applyInputs();
    this.cpu.step();
    this.cpu.st.set(st);
    const r = this.cpu.r, o = this.cpu.outBase;
    let ab = 0;
    for (let k = 0; k < 16; k++) ab |= r[o + k] << k;
    return ab;
  }
  get score(): number { return this.mem[MAP.SCORELO] | (this.mem[MAP.SCOREHI] << 8); }
  get gameOver(): boolean { return this.mem[MAP.GAMEOVR] !== 0; }
  applyInputs(): number {
    const r = this.cpu.r, reset = this.cycle < RESET_CYCLES ? 1 : 0, di = this.di;
    r[2] = reset;
    for (let k = 0; k < 8; k++) r[3 + k] = (di >> k) & 1;
    r[11] = 0; r[12] = 0; r[13] = 1;
    return reset;
  }
  run(n: number): void {
    const r = this.cpu.r, o = this.cpu.outBase, mem = this.mem;
    for (let c = 0; c < n; c++) {
      const reset = this.applyInputs();
      this.cpu.step();
      let ab = 0, dout = 0;
      for (let k = 0; k < 16; k++) ab |= r[o + k] << k;
      for (let k = 0; k < 8; k++) dout |= r[o + 16 + k] << k;
      const we = r[o + 24];
      const rd = ab === MAP.FRAME ? (this.cycle >>> FRAME_SHIFT) & 0xff : ab === MAP.KEY ? this.key : ab === MAP.PRESSES ? this.presses : mem[ab];
      if (we && !reset) mem[ab] = dout;
      this.di = rd;
      this.cycle++;
    }
  }
}

export interface RunResult { score: number; gameOver: boolean; cycles: number }

/** Re-run a recorded game from scratch with no rendering. */
export function replay(chip: Chip, cart: Uint8Array, seed: number, events: KeyEvent[], cycles: number): RunResult {
  const c = new Console(chip, cart, seed);
  let i = 0;
  while (c.cycle < cycles) {
    while (i < events.length && events[i][0] <= c.cycle) c.setKey(events[i++][1]);
    const next = i < events.length ? Math.min(events[i][0], cycles) : cycles;
    c.run(Math.max(1, next - c.cycle));
  }
  return { score: c.score, gameOver: c.gameOver, cycles: c.cycle };
}
