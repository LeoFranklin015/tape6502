// Gate-level simulator for a TapeOut netlist, following TapeOut's on-chain semantics:
// signal 0 = 0, signal 1 = 1, signals 2.. = inputs, then one signal per element in order.
// NAND reads earlier signals; LATCH outputs its stored bit and stores its input after the cycle.
// Outputs are the last nOut signals. State and inputs are packed LSB-first.
export function decodeNetlist(hex, nIn) {
  const b = hexToBytes(hex);
  const els = [];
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

export function hexToBytes(hex) {
  const h = hex.startsWith('0x') ? hex.slice(2) : hex;
  const out = new Uint8Array(h.length / 2);
  for (let k = 0; k < out.length; k++) out[k] = parseInt(h.substr(k * 2, 2), 16);
  return out;
}

export const bytesToHex = (u8) => '0x' + Array.from(u8, (x) => x.toString(16).padStart(2, '0')).join('');

export function packBits(bits) {
  const out = new Uint8Array((bits.length + 7) >> 3);
  for (let k = 0; k < bits.length; k++) if (bits[k]) out[k >> 3] |= 1 << (k & 7);
  return out;
}

export function unpackBits(bytes, n) {
  const out = new Uint8Array(n);
  for (let k = 0; k < n; k++) out[k] = (bytes[k >> 3] >> (k & 7)) & 1;
  return out;
}

// V8 does not optimise very large functions, so the netlist is compiled into chunks.
const CHUNK = 400;

export class TapeCPU {
  constructor(net, nOut) {
    this.net = net;
    this.nOut = nOut;
    this.r = new Uint8Array(net.nSignals);
    this.st = new Uint8Array(net.nState);
    this.r[1] = 1;
    const lines = [];
    for (const e of net.els) {
      if (e.op === 0) lines.push(`r[${e.out}]=1^(r[${e.a}]&r[${e.b}]);`);
      else lines.push(`r[${e.out}]=st[${e.stateAt}];`);
    }
    for (const e of net.els) if (e.op === 1) lines.push(`st[${e.stateAt}]=r[${e.d}];`);
    this.fns = [];
    for (let k = 0; k < lines.length; k += CHUNK) this.fns.push(new Function('r', 'st', lines.slice(k, k + CHUNK).join('\n')));
    this.outBase = net.nSignals - nOut;
  }
  step() {
    const r = this.r, st = this.st, f = this.fns;
    for (let k = 0; k < f.length; k++) f[k](r, st);
  }
  setInputBits(bits) { for (let k = 0; k < bits.length; k++) this.r[2 + k] = bits[k]; }
  inputBits() { return this.r.slice(2, 2 + this.net.nIn); }
  outputBits() { return this.r.slice(this.outBase, this.outBase + this.nOut); }
  stateBits() { return this.st.slice(); }
  setStateBits(bits) { this.st.set(bits); }
}
