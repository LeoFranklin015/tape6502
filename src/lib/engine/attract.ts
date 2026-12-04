// Attract mode: a simple computer player for NAND Fighter, used for the landing page background and thumbnails.
import { VDP } from './vdp.ts';

export function fighterKey(mem: Uint8Array, rnd: () => number = Math.random): string {
  const px = mem[VDP.SPR + 1], cx = mem[VDP.SPR + 5], dist = Math.abs(cx - px);
  if (dist > 44) return px < cx ? 'd' : 'a';
  const r = rnd();
  if (r < 0.34) return ' ';
  if (r < 0.62) return 's';
  if (r < 0.78) return px < cx ? 'a' : 'd';
  if (r < 0.88) return 'w';
  return px < cx ? 'd' : 'a';
}
