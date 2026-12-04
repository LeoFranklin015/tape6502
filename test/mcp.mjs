// The hosted MCP server: a wallet signature creates a personal link, the MCP tools run cartridges on the
// gate-level chip, and publish_cartridge only queues a draft that the wallet owner must sign in the Studio.
import { spawn } from 'child_process';
import http from 'http';
import fs from 'fs';
import { ethers } from 'ethers';
import { assemble } from '../src/lib/engine/asm.ts';

const PORT = 8097, base = `http://localhost:${PORT}`, STATE = '/tmp/tape6502-mcp-test.json';
fs.rmSync(STATE, { force: true });
// A stand-in for Upstash's REST API (POST a command array), so drafts outlive the server and its disk.
const kv = new Map();
const redis = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const [cmd, key, val] = JSON.parse(Buffer.concat(chunks).toString());
  if (req.headers.authorization !== 'Bearer test-token') return res.end(JSON.stringify({ error: 'unauthorized' }));
  if (cmd === 'SET') kv.set(key, val);
  res.end(JSON.stringify({ result: cmd === 'GET' ? kv.get(key) ?? null : 'OK' }));
}).listen(8098);
const env = { ...process.env, PORT, MCP_STATE: STATE, RPC_URL: 'http://127.0.0.1:9', MCP_SECRET: 'test-secret', UPSTASH_REDIS_REST_URL: 'http://127.0.0.1:8098', UPSTASH_REDIS_REST_TOKEN: 'test-token' };
// Runs against the production build (`npm run build` first), the same `next start` Render runs.
const start = async () => {
  const s = spawn('node_modules/.bin/next', ['start', '-p', String(PORT)], { env, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let k = 0; k < 100; k++) { try { await fetch(base + '/rpc', { method: 'OPTIONS' }); return s; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  throw new Error('next start did not come up');
};
let srv = await start();
let fail = 0, id = 0;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail++; };
const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify(body) });

const w = ethers.Wallet.createRandom(), time = Date.now();
const msg = `Tape6502 Studio: create my MCP link\nWallet: ${w.address}\nTime: ${time}`;
check((await post('/mcp/link', { address: w.address, time, signature: await ethers.Wallet.createRandom().signMessage(msg) })).status === 403, 'link refuses a signature from another wallet');
const link = await (await post('/mcp/link', { address: w.address, time, signature: await w.signMessage(msg) })).json();
check(link.url === `${base}/mcp/u/${link.key}` && link.address === w.address, 'wallet signature creates a personal MCP link');
const again = await (await post('/mcp/link', { address: w.address, time, signature: await w.signMessage(msg) })).json();
check(again.key === link.key, 'the same wallet gets the same link');
const path = new URL(link.url).pathname;
const call = async (method, params) => (await (await post(path, { jsonrpc: '2.0', id: ++id, method, params })).json());
const tool = async (name, args) => (await call('tools/call', { name, arguments: args })).result;

check((await post('/mcp/u/' + link.key.slice(0, 40) + '0'.repeat(24), { jsonrpc: '2.0', id: 1, method: 'ping' })).status === 404, 'a link with a forged tag is 404');
check((await post('/mcp/u/' + '0'.repeat(40), { jsonrpc: '2.0', id: 1, method: 'ping' })).status === 404, 'unknown link is 404');
check((await fetch(link.url)).status === 405, 'GET (no SSE stream) is 405');
const init = await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } });
check(init.result?.serverInfo?.name === 'tape6502' && init.result.protocolVersion === '2025-06-18', 'initialize');
check((await post(path, { jsonrpc: '2.0', method: 'notifications/initialized' })).status === 202, 'notification is 202');
const list = (await call('tools/list', {})).result.tools.map((t) => t.name);
check(['get_devkit', 'assemble', 'run_cartridge', 'publish_cartridge'].every((n) => list.includes(n)), `tools/list: ${list.join(', ')}`);

const doc = (await tool('get_devkit', { starter: true })).content[0].text;
check(doc.includes('$F8/$F9') && doc.includes('Gem Dash'), 'get_devkit returns the guide and starter');
const min = doc.split('## Minimal cartridge')[1].split('```asm\n')[1].split('```')[0];
const bad = await tool('assemble', { source: '.include "console.inc"\n lda #\n' });
check(bad.isError && /main\.s:2/.test(bad.content[0].text), 'assemble reports errors with line numbers');
check(/OK: \d+ bytes/.test((await tool('assemble', { source: min })).content[0].text), 'minimal cartridge assembles');

const keys = Array.from({ length: 32 }, (_, i) => ({ cycle: 20_000 + i * 6_000, key: 'right' }));
const r = await tool('run_cartridge', { source: min, cycles: 300_000, keys });
check(/score 32 · game over true/.test(r.content[0].text), `minimal cartridge scores 32 and ends: ${r.content[0].text.split('\n')[1]}`);
check(r.content[1]?.type === 'image' && Buffer.from(r.content[1].data, 'base64').subarray(1, 4).toString() === 'PNG', 'screenshot is a PNG');

const p = await tool('publish_cartridge', { source: min, name: 'Dot Run', price_okb: 0.001, supply: 50 });
check(!p.isError && /not on sale yet/.test(p.content[0].text), 'publish_cartridge queues a draft and says it is not on sale');
const { drafts } = await (await fetch(`${base}/mcp/drafts/${link.key}`)).json();
const want = Buffer.from(assemble(min, { include: (f) => (f === 'console.inc' ? fs.readFileSync('games/console.inc', 'utf8') : null) }).bytes).toString('hex');
check(drafts.length === 1 && drafts[0].name === 'Dot Run' && drafts[0].price === '0.001' && drafts[0].supply === 50 && drafts[0].rom === want && !('source' in drafts[0]), 'draft holds the exact ROM, price and supply');
srv.kill(); fs.rmSync(STATE, { force: true }); srv = await start();
check((await call('ping', {})).result && (await (await fetch(`${base}/mcp/drafts/${link.key}`)).json()).drafts.length === 1, 'link and draft survive a restart with the disk wiped');
const one = await (await fetch(`${base}/mcp/drafts/${link.key}/${drafts[0].id}`)).json();
check(one.source === min, 'draft keeps the source for editing in the Studio');
await fetch(`${base}/mcp/drafts/${link.key}/${drafts[0].id}`, { method: 'DELETE' });
check((await (await fetch(`${base}/mcp/drafts/${link.key}`)).json()).drafts.length === 0, 'discarding removes the draft');

check((await post('/rpc', { jsonrpc: '2.0', id: 1, method: 'anvil_setBalance', params: [w.address, '0x1'] })).status === 403, 'public /rpc refuses anvil_ methods');
check((await post('/rpc', [{ jsonrpc: '2.0', id: 1, method: 'eth_chainId' }, { jsonrpc: '2.0', id: 2, method: 'eth_sendTransaction', params: [{}] }])).status === 403, 'public /rpc refuses eth_sendTransaction, also in a batch');
check((await post('/rpc', { jsonrpc: '2.0', id: 1, method: 'eth_chainId' })).status !== 403, 'public /rpc passes eth_ reads');

srv.kill(); redis.close(); fs.rmSync(STATE, { force: true });
console.log(fail ? `${fail} FAILED` : 'mcp: all passed');
process.exit(fail ? 1 : 0);
