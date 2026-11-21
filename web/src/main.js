import { Console, replay } from './console.js';
import { checkCycleOnChain } from './chain.js';
import { ArcadePanel } from './arcade.js';
import { connectWallet } from './wallet.js';

const PALETTE = ['#000000','#ffffff','#e04848','#70e0e0','#c040c0','#40b040','#3030c0','#e0e040','#d08030','#805000','#ff7070','#505050','#808080','#9cff8c','#7070ff','#b0b0b0'];
const $ = (id) => document.getElementById(id);
const log = (msg, cls = '') => { const el = $('log'); el.innerHTML += `<span class="${cls}">${msg}</span>\n`; el.scrollTop = el.scrollHeight; };

const [chip, cart, chain] = await Promise.all([
  fetch('assets/cpu.tape.json').then((r) => r.json()),
  fetch('assets/snake.bin').then((r) => r.arrayBuffer()).then((b) => new Uint8Array(b)),
  fetch('assets/chain.json').then((r) => r.json()).catch(() => ({})),
]);
chain.fork = /fork/i.test(chain.network || '');

$('nand').textContent = chip.nand.toLocaleString();
$('nandHead').textContent = chip.nand.toLocaleString();
$('latch').textContent = chip.latch.toLocaleString();
$('bytes').textContent = `${((chip.netlist.length - 2) / 2).toLocaleString()} bytes`;
if (chain.circuits) { $('proc').textContent = chain.circuits; $('cid').textContent = String(chain.circuitId); }
$('chain').disabled = !chain.circuits;
if (chain.circuits) log(`Chip taped out as circuit #${chain.circuitId} on ${chain.network || 'X Layer'}.`);

const seed = () => (crypto.getRandomValues(new Uint32Array(1))[0] >>> 0);
const machine = new Console(chip, cart, seed());
const ctx = $('screen').getContext('2d');
const img = ctx.createImageData(32, 32);
const rgb = PALETTE.map((h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16)));
let running = false, held = 0, last = performance.now(), lastCycles = 0, ended = false;

function draw() {
  const m = machine.mem;
  for (let k = 0; k < 1024; k++) { const c = rgb[m[0x200 + k] & 15]; img.data.set(c, k * 4); img.data[k * 4 + 3] = 255; }
  ctx.putImageData(img, 0, 0);
  $('score').textContent = machine.score;
  $('cycles').textContent = machine.cycle.toLocaleString();
  $('evals').textContent = (machine.cycle * chip.nand).toLocaleString();
}

function frame() {
  if (running) {
    const t0 = performance.now();
    while (performance.now() - t0 < 12) machine.run(500);
    if (machine.gameOver && !ended) { ended = true; if (arcade?.entry) { running = false; arcade.gameOver(machine); } $('overlay').innerHTML = `<div>Game over, score <b>${machine.score}</b><br>${arcade?.entry ? "Submit your score on the right" : "Press Space or tap Start to play again"}</div>`; $('overlay').classList.remove('hidden'); log(`Game over at cycle ${machine.cycle.toLocaleString()}, score ${machine.score}. Seed 0x${machine.seed.toString(16)}, ${machine.events.length} inputs.`); }
    if (!machine.gameOver && ended) { ended = false; $('overlay').classList.add('hidden'); }
  }
  const now = performance.now();
  if (now - last > 500) { $('clock').textContent = `${Math.round((machine.cycle - lastCycles) / (now - last))} kHz`; last = now; lastCycles = machine.cycle; }
  draw();
  requestAnimationFrame(frame);
}

function press(k) {
  if (k === ' ' && !running && (machine.cycle === 0 || (ended && !arcade?.entry))) { running = true; $('overlay').classList.add('hidden'); log('Console powered on. Booting the 6502 from reset.'); }
  machine.setKey(k.charCodeAt(0));
}
const KEYS = { ArrowUp: 'w', ArrowDown: 's', ArrowLeft: 'a', ArrowRight: 'd', w: 'w', a: 'a', s: 's', d: 'd', ' ': ' ' };
addEventListener('keydown', (e) => { const k = KEYS[e.key]; if (k) { e.preventDefault(); press(k); } });
document.querySelectorAll('.dpad button').forEach((b) => b.addEventListener('pointerdown', () => press(b.dataset.k)));
$('start').addEventListener('click', () => press(' '));

$('verify').addEventListener('click', () => {
  const run = { seed: machine.seed, events: machine.events.slice(), cycles: machine.cycle, score: machine.score };
  log(`Replaying ${run.cycles.toLocaleString()} cycles from seed 0x${run.seed.toString(16)} with ${run.events.length} recorded inputs...`);
  const w = new Worker('src/verify-worker.js', { type: 'module' });
  const t0 = performance.now();
  w.onmessage = (e) => {
    const ok = e.data.score === run.score;
    log(`Replay finished in ${((performance.now() - t0) / 1000).toFixed(1)} s: score ${e.data.score} ${ok ? 'matches' : 'does NOT match'} the live run (${run.score}).`, ok ? 'ok' : 'bad');
    w.terminate();
  };
  w.postMessage({ chip, cart, ...run });
});

$('chain').addEventListener('click', async () => {
  const wasRunning = running; running = false;
  try {
    log(`Sending the chip's current state and inputs to circuit #${chain.circuitId} on X Layer...`);
    const r = await checkCycleOnChain(machine, chain);
    log(`X Layer computed cycle ${r.cycle.toLocaleString()}: address bus 0x${r.ab.toString(16).padStart(4, '0')}. ${r.match ? 'Matches the browser exactly' : 'MISMATCH with the browser'} (${r.stateBits} state bits, ${r.outBits} outputs).`, r.match ? 'ok' : 'bad');
  } catch (e) { log(`On-chain check failed: ${e.message}`, 'bad'); }
  running = wasRunning;
});

let arcade = null;
if (chain.arcade) {
  const abi = await fetch('assets/arcade.abi.json').then((r) => r.json());
  $('tour').hidden = false;
  const el = Object.fromEntries(['enter', 'submit', 'cheat', 'wallet', 'board', 'tname', 'prize', 'ends'].map((k) => [k, $(k)]));
  arcade = new ArcadePanel({ chain, abi, chip, cart, el, log, connect: connectWallet, onSeed: (seed) => {
    machine.reset(seed); running = false; ended = false;
    $('overlay').innerHTML = '<div>Tournament run ready<br>Press Space or tap Start</div>'; $('overlay').classList.remove('hidden');
  } });
}

draw();
requestAnimationFrame(frame);
