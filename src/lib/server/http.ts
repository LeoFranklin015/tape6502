// Request helpers shared by the route handlers.
export class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export const MAX_BODY = 512 * 1024;

/** Reads a JSON body, refusing anything over `limit` bytes even when content-length lies. */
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
