// BLIF (abc -g NAND) -> TapeOut netlist. Signals: 0=const0, 1=const1, 2..=inputs, then elements in order.
import fs from 'fs';
export function blif2tape(text, { dropInputs = ['clk'] } = {}) {
  const lines = text.replace(/\\\n/g, ' ').split('\n').map(l => l.replace(/#.*/, '').trim()).filter(Boolean);
  let inputs = [], outputs = [], defs = new Map(), latches = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].split(/\s+/);
    if (t[0] === '.inputs') inputs.push(...t.slice(1));
    else if (t[0] === '.outputs') outputs.push(...t.slice(1));
    else if (t[0] === '.latch') { if (t.length > 5 && t[5] === '1') throw new Error('init 1 latch ' + t[2]); latches.push({ d: t[1], q: t[2] }); }
    else if (t[0] === '.names') {
      const ins = t.slice(1, -1), out = t[t.length - 1], rows = [];
      while (i + 1 < lines.length && !lines[i + 1].startsWith('.')) rows.push(lines[++i]);
      const k = rows.join('|');
      let d;
      if (ins.length === 0) d = { op: 'C', v: k === '1' ? 1 : 0 };
      else if (ins.length === 1 && k === '1 1') d = { op: 'BUF', a: ins[0] };
      else if (ins.length === 1 && k === '0 1') d = { op: 'NOT', a: ins[0] };
      else if (ins.length === 2 && (k === '0- 1|-0 1' || k === '-0 1|0- 1')) d = { op: 'NAND', a: ins[0], b: ins[1] };
      else throw new Error(`unsupported .names ${out}: ${k}`);
      defs.set(out, d);
    } else if (['.model', '.end'].includes(t[0])) { } else throw new Error('unsupported ' + t[0]);
  }
  inputs = inputs.filter(n => !dropInputs.includes(n));
  const sig = new Map(); inputs.forEach((n, i) => sig.set(n, 2 + i));
  const els = []; let next = 2 + inputs.length;
  const latchIdx = new Map();
  for (const l of latches) { latchIdx.set(l.q, els.length); els.push({ op: 'LATCH', d: null, dn: l.d }); sig.set(l.q, next++); }
  const visiting = new Set();
  const resolve = n => {
    if (sig.has(n)) return sig.get(n);
    const d = defs.get(n); if (!d) throw new Error('undefined signal ' + n);
    if (visiting.has(n)) throw new Error('comb loop at ' + n); visiting.add(n);
    let s;
    if (d.op === 'C') s = d.v;
    else if (d.op === 'BUF') s = resolve(d.a);
    else if (d.op === 'NOT') { const a = resolve(d.a); els.push({ op: 'NAND', a, b: a }); s = next++; }
    else { const a = resolve(d.a), b = resolve(d.b); els.push({ op: 'NAND', a, b }); s = next++; }
    visiting.delete(n); sig.set(n, s); return s;
  };
  // iterative-safe: raise stack via ordering by resolving outputs and latch inputs
  for (const o of outputs) resolve(o);
  for (const l of latches) els[latchIdx.get(l.q)].d = resolve(l.d);
  // output buffers: outputs must be the last nOut signals (TapeOut UI adds 2 NAND per output)
  const inv = outputs.map(o => { const s = sig.get(o); els.push({ op: 'NAND', a: s, b: s }); return next++; });
  for (const n1 of inv) { els.push({ op: 'NAND', a: n1, b: n1 }); next++; }
  const bytes = [];
  const u24 = v => bytes.push(v >> 16 & 255, v >> 8 & 255, v & 255);
  for (const e of els) { if (e.op === 'NAND') { bytes.push(0); u24(e.a); u24(e.b); } else { bytes.push(1); u24(e.d); } }
  return { inputs, outputs, nIn: inputs.length, nOut: outputs.length, elements: els, netlist: Uint8Array.from(bytes),
    nand: els.filter(e => e.op === 'NAND').length, latch: latches.length };
}
if (process.argv[1].endsWith('blif2tape.mjs')) {
  const r = blif2tape(fs.readFileSync(process.argv[2], 'utf8'));
  fs.writeFileSync(process.argv[3], JSON.stringify({ inputs: r.inputs, outputs: r.outputs, nIn: r.nIn, nOut: r.nOut, nand: r.nand, latch: r.latch,
    netlist: '0x' + Buffer.from(r.netlist).toString('hex') }));
  console.log(`nIn=${r.nIn} nOut=${r.nOut} NAND=${r.nand} LATCH=${r.latch} bytes=${r.netlist.length}`);
}
