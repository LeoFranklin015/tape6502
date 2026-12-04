// Cartridge thumbnails for the landing page: run each framebuffer game with its demo player and save the screen as an LCD-style PNG.
import fs from 'fs';
import zlib from 'zlib';
import { Console } from '../src/lib/engine/console.ts';
const chip = JSON.parse(fs.readFileSync('netlist/cpu.tape.json'));
const PAL = ['#07041f','#ffffff','#e04848','#70e0e0','#c040c0','#40b040','#3030c0','#e0e040','#d08030','#805000','#ff7070','#505050','#808080','#9cff8c','#7070ff','#b0b0b0'].map((h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16)));
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const png = (w, h, px) => { const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(x, y).forEach((v, i) => { raw[y * (w * 3 + 1) + 1 + x * 3 + i] = v; }); const ih = Buffer.alloc(13); ih.writeUInt32BE(w); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); };
const shots = { breaker: [3_000_000, (m) => { const b = m.mem[0x11], p = m.mem[0x10]; return b < p + 2 ? 'a' : b > p + 3 ? 'd' : null; }],
  invaders: [1_400_000, (m) => (m.cycle >> 15) % 3 ? ' ' : (m.cycle >> 18) % 2 ? 'a' : 'd'],
  maze: [1_500_000, (m) => { const x = m.mem[0x10], y = m.mem[0x11], dx = [0, -1, 0, 1], dy = [-1, 0, 1, 0], at = (d) => m.mem[0x3000 + (y + dy[d]) * 32 + x + dx[d]]; const o = [0, 1, 2, 3].filter((d) => at(d) >= 12); return o.length ? 'wasd'[o[0]] : 'wasd'[[0, 1, 2, 3].filter((d) => at(d) !== 9)[(m.cycle >> 13) % 2] ?? 0]; }] };
shots.volley = [1_200_000, (m) => { const c = m.mem[0x10] + 2, b = m.mem[0x13]; return b < c ? 'w' : b > c ? 's' : null; }];
shots.tanks = [900_000, (m) => { const y = m.mem[0x32], ey = m.mem[0x33]; return Math.abs(ey - y) > 1 ? (ey > y ? 's' : 'w') : m.mem[0x34] === 3 ? ' ' : 'd'; }];
const only = process.argv.slice(2);
for (const [name, [cycles, bot]] of Object.entries(shots).filter(([n]) => !only.length || only.includes(n))) {
  const m = new Console(chip, new Uint8Array(fs.readFileSync(`public/assets/${name}.bin`)), 0x5eed1234);
  m.setKey(32);
  while (m.cycle < cycles) { m.run(4000); const k = bot(m); if (k) m.setKey(k.charCodeAt(0)); }
  fs.writeFileSync(`public/assets/thumbs/${name}.png`, png(128, 128, (x, y) => (x & 3) === 3 || (y & 3) === 3 ? [7, 4, 31] : PAL[m.mem[0x200 + (y >> 2) * 32 + (x >> 2)] & 15]));
  console.log(name, 'score', m.score, 'over', m.gameOver);
}
