// Tape6502 MCP server (stdio). Lets an AI agent write a cartridge, run it on the gate-level 6502 and prepare it for
// the on-chain store. Bundled to web/assets/devkit/tape6502-mcp.mjs (one file, no install) by tools/build-mcp.mjs.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { createHash } from 'crypto';
import { Console } from '../web/src/console.js';
import { assemble } from '../web/src/asm.js';
import chip from '../netlist/cpu.tape.json' with { type: 'json' };
import INC from '../games/console.inc';
import SKILL from '../web/assets/devkit/SKILL.md';
import STARTER from '../games/template.s';

const VERSION = '1.0.0';
const MAX_CYCLES = 30_000_000;
const PALETTE = ['000000','ffffff','e04848','70e0e0','c040c0','40b040','3030c0','e0e040','d08030','805000','ff7070','505050','808080','9cff8c','7070ff','b0b0b0'];
const KEYS = { up: 'w', left: 'a', down: 's', right: 'd', fire: ' ', space: ' ', p2up: 'i', p2left: 'j', p2down: 'k', p2right: 'l', p2fire: 'o', p2b: 'p' };

function load({ source, file }) {
  if (file) {
    const p = path.resolve(file);
    if (p.endsWith('.bin')) return { bytes: new Uint8Array(fs.readFileSync(p)), errors: [] };
    source = fs.readFileSync(p, 'utf8');
    return assemble(source, { file: path.basename(p), include: (f) => (f === 'console.inc' ? INC : [path.join(path.dirname(p), f)].map((q) => (fs.existsSync(q) ? fs.readFileSync(q, 'utf8') : null))[0]) });
  }
  if (typeof source !== 'string' || !source.trim()) throw new Error('pass `source` (6502 assembly) or `file` (.s or .bin path)');
  return assemble(source, { file: 'main.s', include: (f) => (f === 'console.inc' ? INC : null) });
}
const errText = (errs) => errs.slice(0, 30).map((e) => `${e.file}:${e.line}: ${e.msg}`).join('\n');

function png(mem) {
  const S = 8, W = 32 * S, raw = Buffer.alloc((W * 3 + 1) * W);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const c = PALETTE[mem[0x200 + (y / S | 0) * 32 + (x / S | 0)] & 15], o = y * (W * 3 + 1) + 1 + x * 3;
    raw[o] = parseInt(c.slice(0, 2), 16); raw[o + 1] = parseInt(c.slice(2, 4), 16); raw[o + 2] = parseInt(c.slice(4), 16);
  }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = ~0; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (~c) >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4), tc = Buffer.concat([Buffer.from(t), d]), cr = Buffer.alloc(4); len.writeUInt32BE(d.length); cr.writeUInt32BE(crc(tc)); return Buffer.concat([len, tc, cr]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(W, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]).toString('base64');
}

function run(args) {
  const r = load(args);
  if (r.errors.length) return { isError: true, content: [{ type: 'text', text: `Assembly failed:\n${errText(r.errors)}` }] };
  const cycles = Math.min(Math.max(+args.cycles || 2_000_000, 1000), MAX_CYCLES);
  const seed = args.seed ? parseInt(String(args.seed), 16) >>> 0 : 0x1234abcd;
  const keys = (args.keys || []).map((k) => [+k.cycle, (KEYS[k.key] ?? String(k.key)).charCodeAt(0)]).sort((a, b) => a[0] - b[0]);
  const m = new Console(chip, r.bytes, seed);
  let i = 0, overAt = null;
  while (m.cycle < cycles) {
    while (i < keys.length && keys[i][0] <= m.cycle) m.setKey(keys[i++][1]);
    m.run(Math.max(1, Math.min(i < keys.length ? keys[i][0] : cycles, cycles, m.cycle + 50_000) - m.cycle));
    if (m.gameOver && overAt == null) overAt = m.cycle;
  }
  const hex = (a, b) => Array.from(m.mem.slice(a, b), (v) => v.toString(16).padStart(2, '0')).join(' ');
  const mode = m.mem[0x600];
  const text = [
    `cartridge ${r.bytes.length} bytes · ran ${m.cycle.toLocaleString('en-US')} cycles · seed ${seed.toString(16)}`,
    `score ${m.score} · game over ${m.gameOver}${overAt != null ? ` (first at cycle ${overAt.toLocaleString('en-US')})` : ''} · key presses ${m.presses}`,
    `display chip mode ${mode}${mode ? ` (${['', 'fighter sprites', 'board', 'platform'][mode] || 'unknown'}): $0600-$061F = ${hex(0x600, 0x620)}` : ' (framebuffer; image attached)'}`,
    `zero page $F0-$FF = ${hex(0xf0, 0x100)}`,
  ].join('\n');
  return { content: [{ type: 'text', text }, { type: 'image', data: png(m.mem), mimeType: 'image/png' }] };
}

function u256(n) { return BigInt(n).toString(16).padStart(64, '0'); }
function dyn(buf) { const h = Buffer.from(buf).toString('hex'); return u256(buf.length) + h.padEnd(Math.ceil(h.length / 64) * 64, '0'); }
function publish(args) {
  const r = load(args);
  if (r.errors.length) return { isError: true, content: [{ type: 'text', text: `Assembly failed:\n${errText(r.errors)}` }] };
  const name = String(args.name || 'My cartridge').slice(0, 40);
  const wei = BigInt(Math.round((+args.price_okb || 0) * 1e9)) * 10n ** 9n;
  const supply = Math.max(0, Math.min(+args.supply || 0, 0xffffffff));
  const nameB = Buffer.from(name), nameEnc = dyn(nameB), romEnc = dyn(r.bytes);
  const data = '0x362efd8b' + u256(128) + u256(128 + nameEnc.length / 2) + u256(wei) + u256(supply) + nameEnc + romEnc;
  let out = null;
  if (args.out) { out = path.resolve(args.out); fs.writeFileSync(out, r.bytes); }
  const text = [
    `"${name}" · ${r.bytes.length} bytes · sha256 ${createHash('sha256').update(r.bytes).digest('hex')}`,
    out ? `ROM written to ${out}. Upload it in the Tape6502 arcade (Load .bin / .s, then "Publish the inserted cartridge").` : 'Pass `out` to also write the .bin for uploading in the arcade.',
    `Or send this transaction from the developer's wallet to the Tape6502Cartridges store (address in /assets/chain.json on the site):`,
    `function publish(string name, bytes rom, uint128 price, uint32 supply)  price ${wei} wei · supply ${supply || 'unlimited'}`,
    `data ${data}`,
    'The developer receives 85% of every sale; 15% goes to the platform.',
  ].join('\n');
  return { content: [{ type: 'text', text }] };
}

const TOOLS = [
  { name: 'get_devkit', description: 'The Tape6502 cartridge guide: memory map, input, display chip modes, rules for verifiable scores, and a starter cartridge. Read this before writing a cartridge.', inputSchema: { type: 'object', properties: { starter: { type: 'boolean', description: 'Also return the full starter cartridge source (Gem Dash).' } } }, run: (a) => ({ content: [{ type: 'text', text: SKILL + (a.starter ? `\n\n## Starter cartridge (template.s)\n\`\`\`asm\n${STARTER}\n\`\`\`` : '') }] }) },
  { name: 'assemble', description: 'Assemble 6502 source for the Tape6502 console (ca65-compatible subset; `.include "console.inc"` is built in). Returns the size or the errors with line numbers.', inputSchema: { type: 'object', properties: { source: { type: 'string' }, file: { type: 'string', description: 'Path to a .s file instead of source.' } } }, run: (a) => { const r = load(a); return r.errors.length ? { isError: true, content: [{ type: 'text', text: errText(r.errors) }] } : { content: [{ type: 'text', text: `OK: ${r.bytes.length} bytes at $0900 (limit 62,720).` }] }; } },
  { name: 'run_cartridge', description: 'Run a cartridge on the gate-level 6502 (2,978 NAND gates, the same netlist taped out on X Layer) and return the score, game-over flag, display chip registers and a PNG of the 32x32 screen. Runs are deterministic from (cartridge, seed, keys).', inputSchema: { type: 'object', properties: { source: { type: 'string' }, file: { type: 'string', description: 'Path to a .s or .bin file instead of source.' }, cycles: { type: 'integer', description: 'Cycles to run (default 2,000,000, about 13 s of play; max 30,000,000).' }, seed: { type: 'string', description: 'Seed as hex, default 1234abcd.' }, keys: { type: 'array', description: 'Key presses by cycle. key: up, down, left, right, fire, p2up, p2down, p2left, p2right, p2fire, p2b, or a raw character.', items: { type: 'object', properties: { cycle: { type: 'integer' }, key: { type: 'string' } }, required: ['cycle', 'key'] } } } }, run },
  { name: 'prepare_publish', description: 'Assemble a cartridge for the on-chain store: write the .bin to upload in the arcade, and return the publish() calldata for the developer\'s wallet. Never signs or sends anything.', inputSchema: { type: 'object', properties: { source: { type: 'string' }, file: { type: 'string' }, name: { type: 'string' }, price_okb: { type: 'number', description: 'Price in OKB, 0 for free.' }, supply: { type: 'integer', description: '0 for unlimited.' }, out: { type: 'string', description: 'Where to write the .bin.' } }, required: ['name'] }, run: publish },
];

const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');
function handle(req) {
  const { id, method, params = {} } = req;
  if (id === undefined) return;
  try {
    if (method === 'initialize') return send({ jsonrpc: '2.0', id, result: { protocolVersion: params.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'tape6502', version: VERSION }, instructions: 'Call get_devkit first. Use run_cartridge to test every change on the real gate-level chip.' } });
    if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
    if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: TOOLS.map(({ run: _r, ...t }) => t) } });
    if (method === 'tools/call') {
      const tool = TOOLS.find((t) => t.name === params.name);
      if (!tool) return send({ jsonrpc: '2.0', id, error: { code: -32602, message: `unknown tool ${params.name}` } });
      try { return send({ jsonrpc: '2.0', id, result: tool.run(params.arguments || {}) }); }
      catch (e) { return send({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: String(e.message || e) }] } }); }
    }
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: `method not found: ${method}` } });
  } catch (e) { send({ jsonrpc: '2.0', id, error: { code: -32603, message: String(e.message || e) } }); }
}
let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => {
  buf += d;
  for (let i; (i = buf.indexOf('\n')) >= 0;) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) { try { handle(JSON.parse(line)); } catch { send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }); } } }
});
