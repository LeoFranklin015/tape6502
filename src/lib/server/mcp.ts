// Tape6502 remote MCP server (Streamable HTTP, JSON responses). Each developer gets a link tied to their wallet:
// /mcp/u/<key>. An AI agent can write a cartridge, run it on the gate-level 6502 and send it to the developer's
// Studio, where their own wallet signs the store listing. The agent never holds a key.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { ethers } from 'ethers';
import { Console, type KeyEvent } from '../engine/console.ts';
import { assemble, type AsmMessage, type AsmResult } from '../engine/asm.ts';
import type { Chip } from '../engine/tapecpu.ts';

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const VERSION = '1.1.0', MAX_CYCLES = 10_000_000, MAX_DRAFTS = 20, MAX_BODY = 512 * 1024;
const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const PALETTE = ['000000', 'ffffff', 'e04848', '70e0e0', 'c040c0', '40b040', '3030c0', 'e0e040', 'd08030', '805000', 'ff7070', '505050', '808080', '9cff8c', '7070ff', 'b0b0b0'];
const KEYS: Record<string, string> = { up: 'w', left: 'a', down: 's', right: 'd', fire: ' ', space: ' ', p2up: 'i', p2left: 'j', p2down: 'k', p2right: 'l', p2fire: 'o', p2b: 'p' };

export const linkMessage = (address: string, time: string | number): string => `Tape6502 Studio: create my MCP link\nWallet: ${address}\nTime: ${time}`;

interface Draft { id: string; name: string; price: string; supply: number; size: number; sha256: string; rom: string; source: string; created: number }
interface State { keys: Record<string, string>; drafts: Record<string, Draft[]>; secret?: string }

// Loaded on first use so `next build` never reads the netlist or touches the state file.
let env: { chip: Chip; INC: string; SKILL: string; STARTER: string; STATE: string; state: State; SECRET: string } | null = null;
function boot() {
  if (env) return env;
  const STATE = process.env.MCP_STATE || path.join(ROOT, '.mcp-state.json');
  let state: State = { keys: {}, drafts: {} };
  try { state = JSON.parse(fs.readFileSync(STATE, 'utf8')) as State; } catch { /* first run */ }
  state.keys ??= {};
  state.drafts ??= {};
  env = {
    chip: JSON.parse(read('netlist/cpu.tape.json')) as Chip,
    INC: read('games/console.inc'), SKILL: read('public/assets/devkit/SKILL.md'), STARTER: read('games/template.s'),
    STATE, state, SECRET: '',
  };
  // Links are derived, not stored: <wallet address><HMAC tag>, so they survive restarts on a host with no disk.
  env.SECRET = process.env.MCP_SECRET || state.secret || (state.secret = randomBytes(32).toString('hex'), save(), state.secret);
  return env;
}
const save = () => { const e = env!; fs.writeFileSync(e.STATE, JSON.stringify(e.state)); };

const tag = (address: string) => createHmac('sha256', boot().SECRET).update(address.toLowerCase()).digest('hex').slice(0, 24);
const keyOf = (address: string) => address.slice(2).toLowerCase() + tag(address);
function addressOf(key: string | undefined): string | null {
  if (!key) return null;
  if (/^[0-9a-f]{64}$/.test(key)) {
    const address = '0x' + key.slice(0, 40);
    return timingSafeEqual(Buffer.from(key.slice(40)), Buffer.from(tag(address))) ? ethers.getAddress(address) : null;
  }
  return (/^[0-9a-f]{40}$/.test(key) && boot().state.keys[key]) || null; // links issued before derivation
}

// Drafts go to Upstash Redis when configured (UPSTASH_REDIS_REST_URL/TOKEN), else the local state file.
async function redis(...cmd: string[]): Promise<string | null> {
  const r = await fetch(process.env.UPSTASH_REDIS_REST_URL!, {
    method: 'POST', headers: { authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify(cmd),
  });
  const j = (await r.json()) as { result?: string | null; error?: string };
  if (j.error) throw new Error(`draft store: ${j.error}`);
  return j.result ?? null;
}
const useRedis = () => !!process.env.UPSTASH_REDIS_REST_URL;
const getDrafts = async (address: string): Promise<Draft[]> =>
  useRedis() ? (JSON.parse((await redis('GET', `tape6502:drafts:${address}`)) || '[]') as Draft[]) : boot().state.drafts[address] || [];
const setDrafts = async (address: string, list: Draft[]) => {
  if (useRedis()) await redis('SET', `tape6502:drafts:${address}`, JSON.stringify(list));
  else { boot().state.drafts[address] = list; save(); }
};

function load(source: unknown): AsmResult {
  if (typeof source !== 'string' || !source.trim()) throw new Error('pass `source`: the cartridge as 6502 assembly');
  const { INC } = boot();
  return assemble(source, { file: 'main.s', include: (f) => (f === 'console.inc' ? INC : null) });
}
const errText = (errs: AsmMessage[]) => 'Assembly failed:\n' + errs.slice(0, 30).map((e) => `${e.file}:${e.line}: ${e.msg}`).join('\n');

type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };
interface ToolResult { content: Content[]; isError?: boolean }
const text = (t: string, isError?: boolean): ToolResult => ({ ...(isError && { isError: true }), content: [{ type: 'text', text: t }] });

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function png(mem: Uint8Array): string {
  const S = 8, W = 32 * S, raw = Buffer.alloc((W * 3 + 1) * W);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const c = PALETTE[mem[0x200 + ((y / S) | 0) * 32 + ((x / S) | 0)] & 15], o = y * (W * 3 + 1) + 1 + x * 3;
    raw[o] = parseInt(c.slice(0, 2), 16); raw[o + 1] = parseInt(c.slice(2, 4), 16); raw[o + 2] = parseInt(c.slice(4), 16);
  }
  const crc = (b: Buffer) => { let c = ~0; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const chunk = (t: string, d: Buffer) => {
    const len = Buffer.alloc(4), tc = Buffer.concat([Buffer.from(t), d]), cr = Buffer.alloc(4);
    len.writeUInt32BE(d.length); cr.writeUInt32BE(crc(tc));
    return Buffer.concat([len, tc, cr]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(W, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]).toString('base64');
}

type Args = Record<string, unknown>;
interface Ctx { address: string; base: string }

function run(a: Args): ToolResult {
  const r = load(a.source);
  if (r.errors.length) return text(errText(r.errors), true);
  const cycles = Math.min(Math.max(Number(a.cycles) || 2_000_000, 1000), MAX_CYCLES);
  const seed = a.seed ? parseInt(String(a.seed), 16) >>> 0 : 0x1234abcd;
  const keys: KeyEvent[] = ((a.keys as { cycle: number; key: string }[] | undefined) || [])
    .map((k): KeyEvent => [Number(k.cycle), (KEYS[k.key] ?? String(k.key)).charCodeAt(0)]).sort((x, y) => x[0] - y[0]);
  const m = new Console(boot().chip, r.bytes, seed);
  let i = 0, overAt: number | null = null;
  while (m.cycle < cycles) {
    while (i < keys.length && keys[i][0] <= m.cycle) m.setKey(keys[i++][1]);
    m.run(Math.max(1, Math.min(i < keys.length ? keys[i][0] : cycles, cycles, m.cycle + 50_000) - m.cycle));
    if (m.gameOver && overAt == null) overAt = m.cycle;
  }
  const hex = (x: number, y: number) => Array.from(m.mem.slice(x, y), (v) => v.toString(16).padStart(2, '0')).join(' ');
  const mode = m.mem[0x600];
  return { content: [{ type: 'text', text: [
    `cartridge ${r.bytes.length} bytes · ran ${m.cycle.toLocaleString('en-US')} cycles · seed ${seed.toString(16)}`,
    `score ${m.score} · game over ${m.gameOver}${overAt != null ? ` (first at cycle ${overAt.toLocaleString('en-US')})` : ''} · key presses ${m.presses}`,
    `display chip mode ${mode}${mode ? ` (${['', 'fighter sprites', 'board', 'platform'][mode] || 'unknown'}): $0600-$061F = ${hex(0x600, 0x620)}` : ' (framebuffer; image attached)'}`,
    `zero page $F0-$FF = ${hex(0xf0, 0x100)}`,
  ].join('\n') }, { type: 'image', data: png(m.mem), mimeType: 'image/png' }] };
}

async function publish(a: Args, { address, base }: Ctx): Promise<ToolResult> {
  const r = load(a.source);
  if (r.errors.length) return text(errText(r.errors), true);
  const name = String(a.name || '').trim().slice(0, 40);
  if (!name) return text('pass `name`, the title shown in the store', true);
  const price = Math.max(0, Number(a.price_okb) || 0), supply = Math.max(0, Math.min(Math.floor(Number(a.supply) || 0), 0xffffffff));
  const list = await getDrafts(address);
  if (list.length >= MAX_DRAFTS) list.shift();
  const rom = Buffer.from(r.bytes);
  list.push({ id: randomBytes(4).toString('hex'), name, price: String(price), supply, size: rom.length, sha256: createHash('sha256').update(rom).digest('hex'), rom: rom.toString('hex'), source: a.source as string, created: Date.now() });
  await setDrafts(address, list);
  return text([
    `Sent "${name}" (${rom.length} bytes, ${price ? `${price} OKB` : 'free'}, ${supply ? `${supply} copies` : 'unlimited copies'}) to the Studio of ${address.slice(0, 6)}…${address.slice(-4)}.`,
    `It is not on sale yet. The developer opens ${base}/studio, checks it under "Waiting for your signature" and presses Publish; their wallet signs the listing.`,
    'The developer receives 85% of every sale; 15% goes to the platform.',
  ].join('\n'));
}

const STR = { type: 'string' };
interface Tool { name: string; description: string; inputSchema: object; run: (a: Args, ctx: Ctx) => ToolResult | Promise<ToolResult> }
const TOOLS: Tool[] = [
  { name: 'get_devkit', description: 'The Tape6502 cartridge guide: memory map, input, display chip modes, rules for verifiable scores, and a starter cartridge. Read this before writing a cartridge.', inputSchema: { type: 'object', properties: { starter: { type: 'boolean', description: 'Also return the full starter cartridge source (Gem Dash).' } } }, run: (a) => text(boot().SKILL + (a.starter ? `\n\n## Starter cartridge (template.s)\n\`\`\`asm\n${boot().STARTER}\n\`\`\`` : '')) },
  { name: 'assemble', description: 'Assemble 6502 source for the Tape6502 console (ca65-compatible subset; `.include "console.inc"` is built in). Returns the size or the errors with line numbers.', inputSchema: { type: 'object', properties: { source: STR }, required: ['source'] }, run: (a) => { const r = load(a.source); return r.errors.length ? text(errText(r.errors), true) : text(`OK: ${r.bytes.length} bytes at $0900 (limit 62,720).`); } },
  { name: 'run_cartridge', description: 'Run a cartridge on the gate-level 6502 (2,978 NAND gates, the same netlist taped out on X Layer) and return the score, game-over flag, display chip registers and a PNG of the 32x32 screen. Runs are deterministic from (cartridge, seed, keys).', inputSchema: { type: 'object', properties: { source: STR, cycles: { type: 'integer', description: `Cycles to run (default 2,000,000, about 13 s of play; max ${MAX_CYCLES.toLocaleString('en-US')}).` }, seed: { type: 'string', description: 'Seed as hex, default 1234abcd.' }, keys: { type: 'array', description: 'Key presses by cycle. key: up, down, left, right, fire, p2up, p2down, p2left, p2right, p2fire, p2b, or a raw character.', items: { type: 'object', properties: { cycle: { type: 'integer' }, key: STR }, required: ['cycle', 'key'] } } }, required: ['source'] }, run },
  { name: 'publish_cartridge', description: "Send a finished cartridge to the developer's Tape6502 Studio for listing in the on-chain store. Nothing is listed until the developer reviews it and signs with their own wallet. Test it with run_cartridge first.", inputSchema: { type: 'object', properties: { source: STR, name: { type: 'string', description: 'Store title, up to 40 characters.' }, price_okb: { type: 'number', description: 'Price in OKB, 0 for free.' }, supply: { type: 'integer', description: 'Number of copies, 0 for unlimited.' } }, required: ['source', 'name'] }, run: publish },
];

interface RpcMsg { id?: string | number | null; method?: string; params?: { protocolVersion?: string; name?: string; arguments?: Args } }
const errMsg = (e: unknown) => String((e as Error)?.message ?? e);

async function rpc(msg: RpcMsg | null, ctx: Ctx) {
  const { id, method, params = {} } = msg || {};
  if (id === undefined || id === null) return null;
  const ok = (result: unknown) => ({ jsonrpc: '2.0', id, result }), err = (code: number, message: string) => ({ jsonrpc: '2.0', id, error: { code, message } });
  try {
    if (method === 'initialize') return ok({ protocolVersion: PROTOCOLS.includes(params.protocolVersion ?? '') ? params.protocolVersion : PROTOCOLS[0], capabilities: { tools: {} }, serverInfo: { name: 'tape6502', title: 'Tape6502', version: VERSION }, instructions: 'Call get_devkit first. Test every change with run_cartridge on the real gate-level chip. When the game is done, publish_cartridge sends it to the developer, who signs the store listing with their wallet.' });
    if (method === 'ping') return ok({});
    if (method === 'tools/list') return ok({ tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    if (method === 'tools/call') {
      const tool = TOOLS.find((t) => t.name === params.name);
      if (!tool) return err(-32602, `unknown tool ${params.name}`);
      try { return ok(await tool.run(params.arguments || {}, ctx)); } catch (e) { return ok(text(errMsg(e), true)); }
    }
    return err(-32601, `method not found: ${method}`);
  } catch (e) { return err(-32603, errMsg(e)); }
}

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS', 'access-control-allow-headers': 'content-type, accept, authorization, mcp-session-id, mcp-protocol-version', 'access-control-expose-headers': 'mcp-session-id' };
const json = (status: number, body?: unknown) => new Response(body === undefined ? '' : JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });
const empty = (status: number, headers: Record<string, string> = {}) => new Response(null, { status, headers: { ...CORS, ...headers } });

class HttpError extends Error { constructor(readonly status: number, message: string) { super(message); } }

/** Read a JSON body, refusing anything over MAX_BODY without buffering it. */
export async function readJson(req: Request, limit = MAX_BODY): Promise<unknown> {
  if (Number(req.headers.get('content-length') || 0) > limit) throw new HttpError(413, 'request too large');
  const chunks: Uint8Array[] = [];
  let n = 0;
  if (req.body) for await (const c of req.body as unknown as AsyncIterable<Uint8Array>) {
    n += c.length;
    if (n > limit) throw new HttpError(413, 'request too large');
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString() || 'null');
}

const publicDraft = (d: Draft) => { const { source: _source, ...rest } = d; void _source; return rest; };

/** Base URL for links we hand out: the host the request came in on. */
export function baseUrl(req: Request): string {
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || new URL(req.url).host;
  const proto = req.headers.get('x-forwarded-proto')?.split(',')[0] || new URL(req.url).protocol.replace(':', '');
  return `${proto}://${host}`;
}

/** Handles /mcp/<segments...>. */
export async function mcp(req: Request, p: string[]): Promise<Response> {
  const base = baseUrl(req);
  try {
    if (req.method === 'OPTIONS') return empty(204);
    if (p[0] === 'link' && p.length === 1 && req.method === 'POST') {
      const { address, time, signature } = ((await readJson(req)) || {}) as { address?: string; time?: string | number; signature?: string };
      if (!address || !ethers.isAddress(address) || Math.abs(Date.now() - Number(time)) > 10 * 60_000) return json(400, { error: 'stale or malformed request' });
      if (!signature || ethers.verifyMessage(linkMessage(address, time!), signature).toLowerCase() !== address.toLowerCase()) return json(403, { error: 'signature does not match the wallet' });
      const who = ethers.getAddress(address), key = keyOf(who);
      return json(200, { key, address: who, url: `${base}/mcp/u/${key}` });
    }
    const address = addressOf(p[1]);
    if (p[0] === 'u' && p.length === 2) {
      if (!address) return json(404, { error: 'unknown MCP link; create one in the Tape6502 Studio' });
      if (req.method === 'GET') return empty(405, { allow: 'POST' });
      if (req.method === 'DELETE') return json(200, {});
      if (req.method !== 'POST') return json(405, {});
      let msg: unknown;
      try { msg = await readJson(req); } catch (e) { if (e instanceof HttpError) throw e; return json(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }); }
      const ctx = { address, base };
      const out = Array.isArray(msg) ? (await Promise.all((msg as RpcMsg[]).map((m) => rpc(m, ctx)))).filter(Boolean) : await rpc(msg as RpcMsg, ctx);
      if (!out || (Array.isArray(out) && !out.length)) return empty(202);
      return json(200, out);
    }
    if (p[0] === 'drafts' && address) {
      const list = await getDrafts(address);
      if (req.method === 'GET' && p.length === 2) return json(200, { address, drafts: list.map(publicDraft) });
      if (req.method === 'GET' && p.length === 3) { const d = list.find((x) => x.id === p[2]); return json(d ? 200 : 404, d || {}); }
      if (req.method === 'DELETE' && p.length === 3) { await setDrafts(address, list.filter((x) => x.id !== p[2])); return json(200, {}); }
    }
    return json(404, { error: 'not found' });
  } catch (e) { return json(e instanceof HttpError ? e.status : 500, { error: errMsg(e) }); }
}
