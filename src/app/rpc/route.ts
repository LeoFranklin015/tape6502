import { readJson } from '@/lib/server/http';
import { relay } from '@/lib/server/rpc';

export async function POST(req: Request) {
  let msg: unknown;
  try { msg = await readJson(req); } catch { return Response.json({ error: 'bad request' }, { status: 400 }); }
  try { return await relay(msg); } catch { return Response.json({ error: 'upstream RPC failed' }, { status: 502 }); }
}
