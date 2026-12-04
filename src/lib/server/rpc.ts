// Read-only relay to the X Layer node, so visitors without a wallet can still read tournaments and the store.
export const RPC_URL = () => process.env.RPC_URL || 'https://rpc.xlayer.tech';
export const RPC_OK = (m: unknown): boolean =>
  typeof m === 'string' && /^(eth|net|web3)_/.test(m) && !/^eth_(sendTransaction|sign|signTransaction|signTypedData.*|accounts)$/.test(m);

interface RpcCall { jsonrpc?: string; id?: unknown; method?: string; params?: unknown }

export async function relay(msg: unknown): Promise<Response> {
  const calls = [msg].flat() as (RpcCall | null)[];
  if (!calls.length || !calls.every((m) => m && RPC_OK(m.method))) return Response.json({ error: 'method not allowed' }, { status: 403 });
  // The public X Layer node rejects batches, so a batch is sent as single calls.
  const call = async (m: RpcCall) => (await fetch(RPC_URL(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(m) })).json();
  return Response.json(Array.isArray(msg) ? await Promise.all((msg as RpcCall[]).map(call)) : await call(msg as RpcCall));
}
