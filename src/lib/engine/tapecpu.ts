// Gate-level simulator for a TapeOut netlist, following TapeOut's on-chain semantics:
// signal 0 = 0, signal 1 = 1, signals 2.. = inputs, then one signal per element in order.
// NAND reads earlier signals; LATCH outputs its stored bit and stores its input after the cycle.
// Outputs are the last nOut signals. State and inputs are packed LSB-first.
export type Element =
  | { op: 0; a: number; b: number; out: number }
  | { op: 1; d: number; out: number; stateAt: number };

export interface Netlist {
  els: Element[];
  nIn: number;
  nSignals: number;
  nState: number;
}

/** The netlist file shipped in public/assets/cpu.tape.json. */
export interface Chip {
  netlist: string;
  nIn: number;
  nOut: number;
  nand: number;
  latch: number;
}

export function decodeNetlist(hex: string, nIn: number): Netlist {
  const b = hexToBytes(hex);
  const els: Element[] = [];
  let p = 0, i = 2 + nIn, nState = 0;
  const u24 = () => { const v = (b[p] << 16) | (b[p + 1] << 8) | b[p + 2]; p += 3; return v; };
  while (p < b.length) {
    const op = b[p++];
    if (op === 0) {
      const a = u24(), c = u24();
      if (a >= i || c >= i) throw new Error(`NAND@${i} references a future signal`);
      els.push({ op, a, b: c, out: i++ });
    } else if (op === 1) {
      els.push({ op, d: u24(), out: i++, stateAt: nState++ });
    } else throw new Error(`unsupported opcode ${op} at byte ${p - 1}`);
  }
  return { els, nIn, nSignals: i, nState };
}

export function hexToBytes(hex: string): Uint8Array {
  const h = hex.startsWith('0x') ? hex.slice(2) : hex;
  const out = new Uint8Array(h.length / 2);
  for (let k = 0; k < out.length; k++) out[k] = parseInt(h.substr(k * 2, 2), 16);
  return out;
}

export const bytesToHex = (u8: Uint8Array): string => '0x' + Array.from(u8, (x) => x.toString(16).padStart(2, '0')).join('');

export function packBits(bits: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array((bits.length + 7) >> 3);
  for (let k = 0; k < bits.length; k++) if (bits[k]) out[k >> 3] |= 1 << (k & 7);
  return out;
}

export function unpackBits(bytes: Uint8Array, n: number): Uint8Array {
  const out = new Uint8Array(n);
  for (let k = 0; k < n; k++) out[k] = (bytes[k >> 3] >> (k & 7)) & 1;
  return out;
}

type StepFn = (r: Uint8Array, st: Uint8Array) => void;

// V8 does not optimise very large functions, so the netlist is compiled into chunks.
const CHUNK = 400;

export class TapeCPU {
  readonly net: Netlist;
  readonly nOut: number;
  readonly r: Uint8Array;
  readonly st: Uint8Array;
  readonly outBase: number;
  private readonly fns: StepFn[] = [];

  constructor(net: Netlist, nOut: number) {
    this.net = net;
    this.nOut = nOut;
    this.r = new Uint8Array(net.nSignals);
    this.st = new Uint8Array(net.nState);
    this.r[1] = 1;
    const lines: string[] = [];
    for (const e of net.els) lines.push(e.op === 0 ? `r[${e.out}]=1^(r[${e.a}]&r[${e.b}]);` : `r[${e.out}]=st[${e.stateAt}];`);
    for (const e of net.els) if (e.op === 1) lines.push(`st[${e.stateAt}]=r[${e.d}];`);
    for (let k = 0; k < lines.length; k += CHUNK) this.fns.push(new Function('r', 'st', lines.slice(k, k + CHUNK).join('\n')) as StepFn);
    this.outBase = net.nSignals - nOut;
  }
  step(): void {
    const r = this.r, st = this.st, f = this.fns;
    for (let k = 0; k < f.length; k++) f[k](r, st);
  }
  setInputBits(bits: ArrayLike<number>): void { for (let k = 0; k < bits.length; k++) this.r[2 + k] = bits[k]; }
  inputBits(): Uint8Array { return this.r.slice(2, 2 + this.net.nIn); }
  outputBits(): Uint8Array { return this.r.slice(this.outBase, this.outBase + this.nOut); }
  stateBits(): Uint8Array { return this.st.slice(); }
  setStateBits(bits: ArrayLike<number>): void { this.st.set(bits); }
}
