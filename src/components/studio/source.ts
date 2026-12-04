// Editor source helpers: include files fetched from the public game sources, the cartridge name and the build.
import { assemble, type AsmMessage } from '@/lib/engine/asm';

const cache = new Map<string, Promise<string | null>>();
const fetchInc = (name: string) => {
  if (!/^[\w.-]+$/.test(name)) return Promise.resolve(null);
  if (!cache.has(name)) cache.set(name, fetch(`/assets/games/${name}`).then((r) => (r.ok ? r.text() : null), () => null));
  return cache.get(name)!;
};
const INCLUDE = /^\s*\.include\s+"([^"]+)"/gm;

/** Fetches every file the source includes, recursively, so the synchronous assembler can resolve them. */
async function includes(src: string, out = new Map<string, string>()): Promise<Map<string, string>> {
  for (const [, name] of src.matchAll(INCLUDE)) {
    if (out.has(name)) continue;
    const text = await fetchInc(name);
    if (text === null) continue;
    out.set(name, text);
    await includes(text, out);
  }
  return out;
}

export type Build = { ok: true; bytes: Uint8Array; ms: number } | { ok: false; errors: AsmMessage[] };

export async function build(src: string): Promise<Build> {
  const inc = await includes(src);
  const t0 = performance.now();
  const r = assemble(src, { file: 'main.s', include: (n) => inc.get(n) ?? null });
  return r.errors.length ? { ok: false, errors: r.errors } : { ok: true, bytes: r.bytes, ms: performance.now() - t0 };
}

/** The first comment line names the cartridge: "; Gem Dash: ..." gives "Gem Dash". */
export const nameOf = (src: string): string => src.match(/^;\s*([^:\n]{1,40})/m)?.[1].trim() || 'My cartridge';
export const loadSource = (id: string): Promise<string> =>
  fetch(`/assets/games/${encodeURIComponent(id)}.s`).then((r) => { if (!r.ok) throw new Error(`no source for ${id}`); return r.text(); });
export const STORAGE = 'tape6502.studio';
