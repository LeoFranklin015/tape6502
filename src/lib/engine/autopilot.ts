// Simple greedy Snake player that reads the screen from console memory. Used for demos and tests.
import type { Console, KeyEvent } from './console.ts';

type Dir = 'w' | 'a' | 's' | 'd';
const DIRS: Record<Dir, [number, number]> = { w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
const OPP: Record<Dir, Dir> = { w: 's', s: 'w', a: 'd', d: 'a' };
const C_SNAKE = 5, C_HEAD = 13, C_APPLE = 2, C_WALL = 11;

export function autopilotKey(mem: Uint8Array, current: string): string | null {
  let head: [number, number] | undefined, apple: [number, number] | undefined;
  for (let i = 0; i < 1024; i++) {
    const c = mem[0x200 + i] & 15;
    if (c === C_HEAD) head = [i & 31, i >> 5];
    else if (c === C_APPLE) apple = [i & 31, i >> 5];
  }
  if (!head) return null;
  const h = head;
  const free = (k: Dir) => {
    const [dx, dy] = DIRS[k], x = h[0] + dx, y = h[1] + dy;
    if (x < 0 || y < 0 || x > 31 || y > 31) return false;
    const c = mem[0x200 + y * 32 + x] & 15;
    return c !== C_SNAKE && c !== C_WALL && c !== C_HEAD;
  };
  const opts = (Object.keys(DIRS) as Dir[]).filter((k) => k !== OPP[current as Dir] && free(k));
  if (!opts.length) return null;
  if (!apple) return opts.includes(current as Dir) ? null : opts[0];
  const a = apple;
  const dist = (k: Dir) => Math.abs(h[0] + DIRS[k][0] - a[0]) + Math.abs(h[1] + DIRS[k][1] - a[1]);
  opts.sort((x, y) => dist(x) - dist(y) || Number(y === current) - Number(x === current));
  return opts[0] === current ? null : opts[0];
}

export interface HeadlessRun { events: KeyEvent[]; cycles: number; score: number }

/** Plays a full game headless; returns the recorded key events and final cycle count. */
export function playHeadless(machine: Console, { maxCycles = 4_000_000, targetScore = 1e9, check = 4096 } = {}): HeadlessRun {
  let dir = 'd';
  machine.setKey(' '.charCodeAt(0));
  while (machine.cycle < maxCycles && !machine.gameOver && machine.score < targetScore) {
    machine.run(check);
    const k = autopilotKey(machine.mem, dir);
    if (k) { dir = k; machine.setKey(k.charCodeAt(0)); }
  }
  machine.run(1);
  return { events: machine.events.slice(), cycles: machine.cycle, score: machine.score };
}

/** Any other cartridge: press Space every 40k cycles (a hard drop in Gate Stack) until game over. */
export function dropHeadless(machine: Console, { maxCycles = 4_000_000 } = {}): HeadlessRun {
  while (machine.cycle < maxCycles) { machine.run(40000); if (machine.gameOver) break; machine.setKey(0x20); }
  machine.run(20000);
  return { events: machine.events.slice(), cycles: machine.cycle, score: machine.score };
}
