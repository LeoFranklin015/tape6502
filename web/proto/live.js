// Starts NAND Fighter on the gate-level CPU in a worker and hands each frame to the page.
import { drawVDP } from '../src/vdp.js';
import { decodeNetlist } from '../src/tapecpu.js';

export const fmt = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + ' B' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' M' : n.toLocaleString('en-US');
export const chip = fetch('../assets/cpu.tape.json').then((r) => r.json()).then((c) => ({ ...c, ops: Uint8Array.from(decodeNetlist(c.netlist, c.nIn).els, (e) => e.op) }));

export function startLive(screen, onFrame) {
  const g = screen.getContext('2d'), mem = new Uint8Array(65536);
  const w = new Worker('../src/attract-worker.js', { type: 'module' });
  w.onmessage = ({ data }) => { mem.set(data.vdp, 0x600); drawVDP(g, mem, data.score, data.over); onFrame?.(data); };
}
