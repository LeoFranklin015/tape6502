// Browser-side loaders for the chip, cartridges and ABIs, cached for the life of the page.
import type { ethers } from 'ethers';
import { assemble } from '../engine/asm.ts';
import type { Chip } from '../engine/tapecpu.ts';
import { MAX_CART } from '../games.ts';

const cache = new Map<string, Promise<unknown>>();
const once = <T>(key: string, load: () => Promise<T>): Promise<T> => {
  if (!cache.has(key)) cache.set(key, load().catch((e) => { cache.delete(key); throw e; }));
  return cache.get(key) as Promise<T>;
};
const ok = (r: Response) => { if (!r.ok) throw new Error(`${r.url}: HTTP ${r.status}`); return r; };

export const loadChip = () => once('chip', async () => (await fetch('/assets/cpu.tape.json').then(ok)).json() as Promise<Chip>);
export const loadCart = (id: string) => once(`cart:${id}`, async () => new Uint8Array(await (await fetch(`/assets/${id}.bin`).then(ok)).arrayBuffer()));
export const loadAbi = (name: 'arcade' | 'store') => once(`abi:${name}`, async () => (await fetch(`/assets/${name}.abi.json`).then(ok)).json() as Promise<ethers.InterfaceAbi>);
export const loadText = (p: string) => once(`text:${p}`, async () => (await fetch(p).then(ok)).text());

export const toHex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export const fromHex = (h: string): Uint8Array => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));

/** A cartridge built in the Studio, handed over through localStorage (/games/local). */
export interface LocalCart { name: string; bytes: Uint8Array }
export function readLocalCart(): LocalCart | null {
  try {
    const raw = localStorage.getItem('tape6502.local');
    if (!raw) return null;
    const { name, hex } = JSON.parse(raw) as { name: string; hex: string };
    return { name, bytes: fromHex(hex) };
  } catch { return null; }
}
export function writeLocalCart(name: string, bytes: Uint8Array): void {
  localStorage.setItem('tape6502.local', JSON.stringify({ name, hex: toHex(bytes) }));
}

/** Reads a .bin, or assembles a .s/.asm file against console.inc. Throws with a readable message. */
export async function cartFromFile(f: File): Promise<Uint8Array> {
  let bytes: Uint8Array;
  if (/\.(s|asm)$/i.test(f.name)) {
    if (f.size > 1 << 20) throw new Error(`${f.name} is too large.`);
    const inc = await loadText('/assets/games/console.inc');
    const r = assemble(await f.text(), { file: f.name, include: (n) => (n === 'console.inc' ? inc : null) });
    if (r.errors.length) throw new Error(`${f.name}: ${r.errors.slice(0, 5).map((e) => `line ${e.line}: ${e.msg}`).join('; ')}`);
    bytes = r.bytes;
  } else bytes = new Uint8Array(await f.arrayBuffer());
  if (!bytes.length) throw new Error(`${f.name} is empty.`);
  if (bytes.length > MAX_CART) throw new Error(`${f.name} is ${bytes.length.toLocaleString()} bytes; cartridges must fit in ${MAX_CART.toLocaleString()} bytes ($0900-$FDFF).`);
  return bytes;
}

export const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
