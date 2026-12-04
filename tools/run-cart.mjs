// Run a cartridge headless on the gate-level 6502 and print the screen, display-chip registers and score.
// node tools/run-cart.mjs <game.s|game.bin> [--cycles 2000000] [--seed 1234abcd] [--keys 400000:d,500000:w,...]
// .s files are assembled with the same assembler as the in-browser editor (src/lib/engine/asm.ts); no cc65 needed.
import fs from 'fs';
import path from 'path';
import { Console } from '../src/lib/engine/console.ts';
import { assemble } from '../src/lib/engine/asm.ts';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && !/^\d/.test(a) && (a.endsWith('.s') || a.endsWith('.bin')));
if (!file) { console.error('usage: node tools/run-cart.mjs <game.s|game.bin> [--cycles N] [--seed HEX] [--keys cycle:key,...]'); process.exit(2); }
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
let cart;
if (file.endsWith('.s')) {
  const dir = path.dirname(file), root = new URL('../games/', import.meta.url).pathname;
  const r = assemble(fs.readFileSync(file, 'utf8'), { file: path.basename(file), include: (f) => [path.join(dir, f), path.join(root, f)].map((p) => fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null).find((x) => x != null) });
  if (r.errors.length) { for (const e of r.errors) console.error(`${e.file}:${e.line}: ${e.msg}`); process.exit(1); }
  cart = r.bytes;
  if (opt('out')) fs.writeFileSync(opt('out'), cart);
} else cart = new Uint8Array(fs.readFileSync(file));
const keys = (opt('keys', '') || '').split(',').filter(Boolean).map((s) => { const [c, k] = s.split(':'); return [+c, k === 'space' ? 32 : k.charCodeAt(0)]; }).sort((a, b) => a[0] - b[0]);
const total = +opt('cycles', 2_000_000);
const chip = JSON.parse(fs.readFileSync(new URL('../netlist/cpu.tape.json', import.meta.url)));
const m = new Console(chip, cart, parseInt(opt('seed', '1234abcd'), 16));
let i = 0;
while (m.cycle < total) {
  while (i < keys.length && keys[i][0] <= m.cycle) m.setKey(keys[i++][1]);
  m.run(Math.min(i < keys.length ? keys[i][0] : total, total) - m.cycle || 1);
}
const pal = ' .r#%G=*o~R:+@-^';
for (let y = 0; y < 32; y++) { let s = ''; for (let x = 0; x < 32; x++) s += pal[m.mem[0x200 + y * 32 + x] & 15]; console.log(s.replace(/\s+$/, '') || '.'); }
if (m.mem[0x600] >= 1 && m.mem[0x600] <= 3) console.log('display chip:', Array.from(m.mem.slice(0x600, 0x610), (v) => v.toString(16).padStart(2, '0')).join(' '));
console.log(`cartridge ${cart.length} bytes · ${m.cycle.toLocaleString()} cycles · score ${m.score} · game over ${m.gameOver}`);
