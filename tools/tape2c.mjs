// Decode TapeOut netlist bytes exactly as the TapeOut UI does (XR/aN) and emit a C step function.
import fs from 'fs';
const j = JSON.parse(fs.readFileSync(process.argv[2]));
const b = Buffer.from(j.netlist.slice(2), 'hex'); const nIn = j.nIn, nOut = j.nOut;
let p = 0, i = 2 + nIn; const els = []; const u24 = () => { const v = b[p] << 16 | b[p + 1] << 8 | b[p + 2]; p += 3; return v; };
while (p < b.length) { const op = b[p++];
  if (op === 0) { const a = u24(), c = u24(); if (a >= i || c >= i) throw new Error('future ref'); els.push({ op, a, b: c, out: i++ }); }
  else if (op === 1) els.push({ op, d: u24(), out: i++ }); else throw new Error('op ' + op); }
const nSig = i; let nState = 0; const L = [];
let c = `#include <stdint.h>\n#define NSIG ${nSig}\n#define NSTATE ${els.filter(e => e.op === 1).length}\n#define NIN ${nIn}\n#define NOUT ${nOut}\n`;
c += `static inline void tape_step(uint8_t *r, uint8_t *st){\n r[0]=0;r[1]=1;\n`;
for (const e of els) { if (e.op === 0) c += ` r[${e.out}]=!(r[${e.a}]&r[${e.b}]);\n`; else { c += ` r[${e.out}]=st[${nState}];\n`; L.push([nState++, e.d]); } }
for (const [s, d] of L) c += ` st[${s}]=r[${d}];\n`;
c += `}\n`;
fs.writeFileSync(process.argv[3], c); console.log('signals', nSig, 'state', nState);
