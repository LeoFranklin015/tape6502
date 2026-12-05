// The gate-level console in the browser: runs the CPU at a fixed clock, plays attract-mode demos while idle,
// draws the framebuffer or the display chip, and records every input so the run can be replayed and verified.
import { Console } from '../engine/console.ts';
import { checkCycleOnChain, type ChainConfig, type CycleCheck } from '../engine/chain.ts';
import { drawVDP, VDP, SIZE } from '../engine/vdp.ts';
import { makeDemo, demoGap, type DemoPlayer } from '../engine/demo.ts';
import type { Chip } from '../engine/tapecpu.ts';
import { RGB } from './pocket.ts';

/** Fixed console clock: the same speed on every device, and what the contract's real-time limit assumes. */
export const CLOCK_KHZ = 150;
const MENU = new Set(['four', 'reversi']);
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0] >>> 0;

export interface PlayerStats { score: number; cycles: number; evals: number; khz: number }
export type PlayerMode = 'demo' | 'playing' | 'idle';
export interface PlayerState { mode: PlayerMode; over: boolean }
export interface Run { seed: number; events: [number, number][]; cycles: number; score: number }

export interface PlayerOptions {
  canvas: HTMLCanvasElement;
  chip: Chip;
  onStats(s: PlayerStats): void;
  onState(s: PlayerState): void;
  /** Called once when a game ends. Return true to stop the clock (a tournament run waiting to be submitted). */
  onGameOver?(run: Run): boolean | void;
  /** Called when a held run has been submitted and Space may start a new game. */
  onRelease?(): void;
  /** Whether 2-player mode is on, for menu cartridges that pick the player count on boot. */
  twoPlayer?(): boolean;
}

interface Demo { m: Console; key: DemoPlayer; next: number; overAt: number }

export class Player {
  machine: Console;
  cart: Uint8Array;
  cartId = '';
  private demo: Demo | null = null;
  private running = false;
  private ended = false;
  private hold = false;
  private lastTick = performance.now();
  private last = performance.now();
  private lastCycles = 0;
  private khz = 0;
  private raf = 0;
  private readonly g: CanvasRenderingContext2D;
  private readonly img: ImageData;

  constructor(private readonly o: PlayerOptions) {
    this.g = o.canvas.getContext('2d')!;
    this.img = this.g.createImageData(32, 32);
    this.cart = new Uint8Array(0);
    this.machine = new Console(o.chip, this.cart, 0);
  }

  /** Insert a cartridge. `id` selects the demo player; pass '' for cartridges without one. */
  load(id: string, bytes: Uint8Array, s: number = seed()): void {
    this.cartId = id; this.cart = bytes;
    this.machine = new Console(this.o.chip, bytes, s);
    this.running = false; this.ended = false; this.hold = false;
    this.startDemo();
    this.emit();
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  }

  /** Loads and powers on straight away, with no attract demo (the Studio preview). */
  boot(id: string, bytes: Uint8Array, s: number = seed()): void {
    this.load(id, bytes, s);
    this.demo = null; this.running = true; this.lastTick = performance.now();
    this.emit();
  }

  get playing(): boolean { return this.running; }
  get started(): boolean { return this.machine.cycle > 0; }
  get over(): boolean { return this.ended; }

  press(k: string): void {
    const m = this.machine;
    if ((k === ' ' || k === 'o') && !this.running && (m.cycle === 0 || (this.ended && !this.hold))) {
      const boot = m.cycle === 0;
      this.running = true; this.demo = null; this.lastCycles = 0; this.emit();
      if (boot && MENU.has(this.cartId)) {
        const live = this.machine;
        if (this.o.twoPlayer?.()) setTimeout(() => live === this.machine && live.queueKey(115), 400);
        return;
      }
    }
    if (this.running) this.machine.queueKey(k.charCodeAt(0));
  }

  /** Lets Space continue after a held tournament run has been submitted. */
  release(): void { this.hold = false; this.o.onRelease?.(); }

  run(): Run { const m = this.machine; return { seed: m.seed, events: m.events.slice(), cycles: m.cycle, score: m.score }; }

  /** Replays the run in a worker from (cartridge, seed, inputs) and compares the score. */
  verify(): Promise<{ run: Run; score: number; ms: number }> {
    const run = this.run(), t0 = performance.now();
    const w = new Worker(new URL('../../workers/verify.worker.ts', import.meta.url), { type: 'module' });
    return new Promise((res, rej) => {
      w.onmessage = (e: MessageEvent<{ score: number }>) => { w.terminate(); res({ run, score: e.data.score, ms: performance.now() - t0 }); };
      w.onerror = (e) => { w.terminate(); rej(new Error(e.message)); };
      w.postMessage({ chip: this.o.chip, cart: this.cart, ...run });
    });
  }

  /** Sends the current state and inputs to the TapeOut circuit and compares its next cycle with ours. */
  async checkOnChain(chain: Required<Pick<ChainConfig, 'rpc' | 'circuits' | 'circuitId'>>): Promise<CycleCheck> {
    const was = this.running; this.running = false;
    try { return await checkCycleOnChain(this.machine, chain); } finally { this.running = was; }
  }

  destroy(): void { cancelAnimationFrame(this.raf); this.raf = 0; }

  private startDemo() {
    this.demo = this.cartId && this.cartId !== 'local' ? { m: new Console(this.o.chip, this.cart, seed()), key: makeDemo(this.cartId), next: 0, overAt: 0 } : null;
    this.demo?.m.setKey(32);
  }

  private runDemo(ms: number) {
    const d = this.demo!, due = Math.min(Math.round(ms * CLOCK_KHZ), CLOCK_KHZ * 50), t0 = performance.now();
    for (let done = 0; done < due && performance.now() - t0 < 10; done += 500) {
      d.m.pump(); d.m.run(500);
      if (d.m.cycle >= d.next) { const k = d.key(d.m); d.next = d.m.cycle + demoGap(this.cartId); if (k) d.m.setKey(k.charCodeAt(0)); }
    }
    if (d.m.gameOver) d.overAt ||= performance.now();
    if (d.overAt && performance.now() - d.overAt > 2500) this.startDemo();
  }

  private shown(): Console { return this.demo && !this.running && this.machine.cycle === 0 ? this.demo.m : this.machine; }

  private emit() {
    this.o.onState({ mode: this.running ? 'playing' : this.demo && this.machine.cycle === 0 ? 'demo' : 'idle', over: this.ended });
  }

  private draw() {
    const machine = this.shown(), m = machine.mem, cv = this.g.canvas, sprites = m[VDP.MODE] >= 1 && m[VDP.MODE] <= 3, size = sprites ? SIZE : 32;
    if (cv.width !== size) { cv.width = cv.height = size; cv.style.imageRendering = sprites ? 'auto' : ''; }
    if (sprites) drawVDP(this.g, m, machine.score, machine.gameOver);
    else {
      const d = this.img.data;
      for (let k = 0; k < 1024; k++) { d.set(RGB[m[0x200 + k] & 15], k * 4); d[k * 4 + 3] = 255; }
      this.g.putImageData(this.img, 0, 0);
    }
    this.o.onStats({ score: machine.score, cycles: machine.cycle, evals: machine.cycle * this.o.chip.nand, khz: this.khz });
  }

  private frame = () => {
    const m = this.machine;
    if (this.running) {
      const t0 = performance.now(), due = Math.min(Math.round((t0 - this.lastTick) * CLOCK_KHZ), CLOCK_KHZ * 50);
      this.lastTick = t0;
      for (let done = 0; done < due && performance.now() - t0 < 14; done += 500) { m.pump(); m.run(500); }
      if (m.gameOver && !this.ended) {
        this.ended = true;
        if (this.o.onGameOver?.(this.run())) { this.running = false; this.hold = true; }
        this.emit();
      }
      if (!m.gameOver && this.ended) { this.ended = false; this.emit(); }
    } else {
      if (this.demo && m.cycle === 0) this.runDemo(performance.now() - this.lastTick);
      this.lastTick = performance.now();
    }
    const now = performance.now(), cur = this.shown();
    if (now - this.last > 500) { this.khz = Math.max(0, Math.round((cur.cycle - this.lastCycles) / (now - this.last))); this.last = now; this.lastCycles = cur.cycle; }
    this.draw();
    this.raf = requestAnimationFrame(this.frame);
  };
}
