/* eslint-disable @next/next/no-img-element -- small static pixel-art PNGs: loaded eagerly as-is, never lazily or resized */
/** Cartridge thumbnail. Decorative: the title beside it names the game. */
export function Thumb({ src, size }: { src: string; size: number }) {
  return <img src={src} alt="" width={size} height={size} loading="eager" decoding="async" />;
}
