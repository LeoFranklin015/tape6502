// The downloadable MCP server: speaks MCP over stdio, runs cartridges on the gate-level chip, and its publish()
// calldata matches ethers' ABI encoding.
import { spawn } from 'child_process';
import fs from 'fs';
import { ethers } from 'ethers';

const srv = spawn('node', ['web/assets/devkit/tape6502-mcp.mjs'], { stdio: ['pipe', 'pipe', 'inherit'] });
let buf = '', id = 0;
const waiting = new Map();
srv.stdout.on('data', (d) => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0;) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); waiting.get(m.id)?.(m); } });
const call = (method, params) => new Promise((res) => { const n = ++id; waiting.set(n, res); srv.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n'); });
const tool = async (name, args) => (await call('tools/call', { name, arguments: args })).result;
let fail = 0;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) fail++; };

const init = await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } });
check(init.result?.serverInfo?.name === 'tape6502', 'initialize');
srv.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
const list = (await call('tools/list', {})).result.tools.map((t) => t.name);
check(['get_devkit', 'assemble', 'run_cartridge', 'prepare_publish'].every((n) => list.includes(n)), `tools/list: ${list.join(', ')}`);

const doc = (await tool('get_devkit', { starter: true })).content[0].text;
check(doc.includes('$F8/$F9') && doc.includes('Gem Dash'), 'get_devkit returns the guide and starter');
const min = doc.split('## Minimal cartridge')[1].split('```asm\n')[1].split('```')[0];

const bad = await tool('assemble', { source: '.include "console.inc"\n lda #\n' });
check(bad.isError && /main\.s:2/.test(bad.content[0].text), 'assemble reports errors with line numbers');
check(/OK: \d+ bytes/.test((await tool('assemble', { source: min })).content[0].text), 'minimal cartridge assembles');

const keys = Array.from({ length: 32 }, (_, i) => ({ cycle: 20_000 + i * 6_000, key: 'right' }));
const r = await tool('run_cartridge', { source: min, cycles: 300_000, keys });
const txt = r.content[0].text;
check(/score 32 · game over true/.test(txt), `minimal cartridge scores 32 and ends: ${txt.split('\n')[1]}`);
check(r.content[1]?.type === 'image' && Buffer.from(r.content[1].data, 'base64').subarray(1, 4).toString() === 'PNG', 'screenshot is a PNG');

const g = await tool('run_cartridge', { file: 'games/template.s', cycles: 400_000, keys: [{ cycle: 100_000, key: 'right' }, { cycle: 120_000, key: 'up' }] });
check(/score \d+ · game over false/.test(g.content[0].text), 'starter cartridge runs from a file');

const out = '/tmp/mcp-test.bin';
const p = await tool('prepare_publish', { source: min, name: 'Dot Run', price_okb: 0.001, supply: 50, out });
const data = p.content[0].text.match(/data (0x[0-9a-f]+)/)[1];
const abi = new ethers.Interface(JSON.parse(fs.readFileSync('web/assets/store.abi.json')));
const want = abi.encodeFunctionData('publish', ['Dot Run', fs.readFileSync(out), ethers.parseEther('0.001'), 50]);
check(data === want, 'publish calldata matches ethers');

srv.kill();
console.log(fail ? `${fail} FAILED` : 'mcp: all passed');
process.exit(fail ? 1 : 0);
