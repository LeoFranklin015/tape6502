// The in-browser assembler (src/lib/engine/asm.ts) must produce the same bytes as ca65/ld65 for every cartridge.
import fs from 'fs';
import { assemble } from '../src/lib/engine/asm.ts';

let fail = 0;
for (const name of ['snake', 'rain', 'stack', 'fight', 'template', 'breaker', 'invaders', 'maze', 'volley', 'tanks', 'four', 'reversi', 'climber']) {
  const r = assemble(fs.readFileSync(`games/${name}.s`, 'utf8'), { file: `${name}.s`, include: (f) => fs.readFileSync(`games/${f}`, 'utf8') });
  const ref = fs.readFileSync(`games/build/${name}.bin`);
  const same = !r.errors.length && Buffer.from(r.bytes).equals(ref);
  let diff = '';
  if (!same && !r.errors.length) { const i = ref.findIndex((b, k) => b !== r.bytes[k]); diff = ` first difference at $${(0x900 + i).toString(16)} (ca65 ${ref[i]?.toString(16)}, ours ${r.bytes[i]?.toString(16)}), sizes ${ref.length}/${r.bytes.length}`; }
  if (!same) fail++;
  console.log(`${name}: ${same ? 'MATCH' : 'MISMATCH'} ${r.bytes.length} bytes${r.errors.length ? ' errors: ' + JSON.stringify(r.errors.slice(0, 3)) : ''}${diff}`);
}
const bad = assemble('lda #300\n bne nowhere\n foo bar\n', {});
const want = ['does not fit', 'unknown symbol', 'unknown instruction'];
const ok = want.every((w) => bad.errors.some((e) => e.msg.includes(w)));
console.log(`error reporting: ${ok ? 'OK' : 'BAD'} ${JSON.stringify(bad.errors)}`);
process.exit(fail || !ok ? 1 : 0);
