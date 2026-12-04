// Static server for the console, with /rpc proxied to an X Layer RPC (or a local fork).
import http from 'http';
import fs from 'fs';
import path from 'path';
import { mcpRoute } from '../tools/mcp-http.mjs';

const PORT = +process.env.PORT || 8080;
const RPC = process.env.RPC_URL || 'https://rpc.xlayer.tech';
const STATIC_ONLY = !!process.env.STATIC_ONLY; // public game-only mode: no RPC proxy, no chain features
const FORK = !!process.env.FORK_DEMO && !STATIC_ONLY; // enables /faucet and /demo/cheat for local fork demos
const ROOT = path.dirname(new URL(import.meta.url).pathname);
const RPC_OK = (m) => /^(eth|net|web3)_/.test(m) && !/^eth_(sendTransaction|sign|signTransaction|signTypedData.*|accounts)$/.test(m);
const TYPES = { '.md': 'text/markdown; charset=utf-8', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.png': 'image/png' };

http.createServer(async (req, res) => {
  try {
    const base = `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host}`;
    if (await mcpRoute(req, res, base)) return;
    if (STATIC_ONLY && (req.method !== 'GET' || req.url.startsWith('/assets/chain.json') || req.url.startsWith('/assets/arcade.abi.json'))) {
      res.writeHead(req.method === 'GET' ? 200 : 404, { 'content-type': 'application/json' }); return res.end('{}');
    }
    if (req.url === '/rpc' && req.method === 'POST') {
      const chunks = []; for await (const c of req) chunks.push(c);
      const msg = JSON.parse(Buffer.concat(chunks).toString() || 'null');
      if (![msg].flat().every((m) => m && RPC_OK(m.method))) { res.writeHead(403, { 'content-type': 'application/json' }); return res.end('{"error":"method not allowed"}'); }
      // The public X Layer node rejects batches, so a batch is sent as single calls.
      const call = async (m) => (await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(m) })).json();
      const out = Array.isArray(msg) ? await Promise.all(msg.map(call)) : await call(msg);
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(out));
    }
    if (FORK && req.method === 'POST' && (req.url === '/faucet' || req.url === '/demo/cheat')) {
      const chunks = []; for await (const c of req) chunks.push(c);
      if (req.url === '/faucet') {
        const { address } = JSON.parse(Buffer.concat(chunks).toString());
        if (!/^0x[0-9a-fA-F]{40}$/.test(address)) { res.writeHead(400); return res.end('bad address'); }
        await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'anvil_setBalance', params: [address, '0x16345785d8a0000'] }) });
        res.writeHead(200); return res.end('ok');
      }
      const r = await fetch('http://localhost:8090/cheat', { method: 'POST', body: Buffer.concat(chunks) });
      res.writeHead(r.status, { 'content-type': 'application/json' }); return res.end(await r.text());
    }
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(ROOT, rel.endsWith('/') ? rel + 'index.html' : rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    if (file.endsWith('.html')) return res.end(fs.readFileSync(file, 'utf8').replaceAll('%PUBLIC_URL%', process.env.PUBLIC_URL || `http://${req.headers.host}`));
    fs.createReadStream(file).pipe(res);
  } catch (e) { res.writeHead(502); res.end(String(e.message)); }
}).listen(PORT, () => console.log(`Tape6502 on :${PORT}, rpc -> ${RPC}`));
