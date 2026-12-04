// Local fork demo only (FORK_DEMO=1 against anvil): a faucet for burner wallets and a hook into the cheater bot.
import { RPC_URL } from './rpc';

export const forkEnabled = () => !!process.env.FORK_DEMO;
const notFound = () => new Response('not found', { status: 404 });

export async function faucet(req: Request): Promise<Response> {
  if (!forkEnabled()) return notFound();
  const { address } = (await req.json().catch(() => ({}))) as { address?: string };
  if (!address || !/^0x[0-9a-fA-F]{40}$/.test(address)) return new Response('bad address', { status: 400 });
  await fetch(RPC_URL(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'anvil_setBalance', params: [address, '0x16345785d8a0000'] }) });
  return new Response('ok');
}

export async function cheat(req: Request): Promise<Response> {
  if (!forkEnabled()) return notFound();
  const r = await fetch('http://localhost:8090/cheat', { method: 'POST', body: await req.arrayBuffer() });
  return new Response(await r.text(), { status: r.status, headers: { 'content-type': 'application/json' } });
}
