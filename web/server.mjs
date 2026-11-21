// Static server for the console, with /rpc proxied to an X Layer RPC (or a local fork).
import http from 'http';
import fs from 'fs';
import path from 'path';

const PORT = +process.env.PORT || 8080;
const RPC = process.env.RPC_URL || 'https://rpc.xlayer.tech';
const ROOT = path.dirname(new URL(import.meta.url).pathname);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.png': 'image/png' };

http.createServer(async (req, res) => {
  try {
    if (req.url === '/rpc' && req.method === 'POST') {
      const chunks = []; for await (const c of req) chunks.push(c);
      const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: Buffer.concat(chunks) });
      res.writeHead(r.status, { 'content-type': 'application/json' });
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(ROOT, rel.endsWith('/') ? rel + 'index.html' : rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  } catch (e) { res.writeHead(502); res.end(String(e.message)); }
}).listen(PORT, () => console.log(`Tape6502 on :${PORT}, rpc -> ${RPC}`));
