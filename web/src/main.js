import { Console, replay } from './console.js';
import { checkCycleOnChain } from './chain.js';
import { ArcadePanel } from './arcade.js';
import { connectWallet } from './wallet.js';
import { drawVDP, VDP, SIZE } from './vdp.js';

const PALETTE = ['#000000','#ffffff','#e04848','#70e0e0','#c040c0','#40b040','#3030c0','#e0e040','#d08030','#805000','#ff7070','#505050','#808080','#9cff8c','#7070ff','#b0b0b0'];
const $ = (id) => document.getElementById(id) || document.createElement('div');
const EMBED = document.body.classList.contains('embed');
const log = (msg, cls = '') => { const el = $('log'); el.innerHTML += `<span class="${cls}">${msg}</span>\n`; el.scrollTop = el.scrollHeight; };

const CARTS = {
  snake: { title: 'NAND Snake', hint: 'Arrow keys or WASD to steer. Space to start or restart.' },
  fight: { title: 'NAND Fighter', hint: 'Left/right (A/D) move, moving back blocks. Up (W) jumps, Space punches, down (S) kicks. The computer gets sharper every round.' },
  stack: { title: 'Gate Stack', hint: 'Left/right (A/D) move, up (W) rotates, down (S) drops a row, Space hard-drops and restarts. Clear rows to score.' },
  rain: { title: 'Gate Rain', hint: 'Left/right (A/D) to dodge the falling gates. Space to start or restart.' },
};
const loadCart = async (name) => (CARTS[name].bytes ||= new Uint8Array(await (await fetch(`assets/${name}.bin`)).arrayBuffer()));
let cartName = CARTS[new URLSearchParams(location.search).get('cart')] ? new URLSearchParams(location.search).get('cart') : 'fight';
const [chip, cart0, chain] = await Promise.all([
  fetch('assets/cpu.tape.json').then((r) => r.json()),
  loadCart(cartName),
  fetch('assets/chain.json').then((r) => r.json()).catch(() => ({})),
]);
let cart = cart0;
chain.fork = /fork/i.test(chain.network || '');

$('nand').textContent = chip.nand.toLocaleString();
$('nandHead').textContent = chip.nand.toLocaleString();
$('latch').textContent = chip.latch.toLocaleString();
$('bytes').textContent = `${((chip.netlist.length - 2) / 2).toLocaleString()} bytes`;
if (chain.circuits) { $('proc').textContent = chain.circuits; $('cid').textContent = String(chain.circuitId); }
$('chain').disabled = !chain.circuits;
if (chain.circuits) log(`Chip taped out as circuit #${chain.circuitId} on ${chain.network || 'X Layer'}.`);

const seed = () => (crypto.getRandomValues(new Uint32Array(1))[0] >>> 0);
let machine = new Console(chip, cart, seed());
const ctx = $('screen').getContext('2d');
const img = ctx.createImageData(32, 32);
const rgb = PALETTE.map((h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16)));
let running = false, held = 0, last = performance.now(), lastCycles = 0, ended = false, lastTick = performance.now();
const CLOCK_KHZ = 150; // fixed console clock: the same speed on every device, and what the contract's real-time limit assumes

function draw() {
  const m = machine.mem, cv = ctx.canvas, sprites = m[VDP.MODE] === 1, size = sprites ? SIZE : 32;
  if (cv.width !== size) { cv.width = cv.height = size; cv.style.imageRendering = sprites ? 'auto' : ''; }
  if (sprites) drawVDP(ctx, m, machine.score, machine.gameOver);
  else {
    for (let k = 0; k < 1024; k++) { const c = rgb[m[0x200 + k] & 15]; img.data.set(c, k * 4); img.data[k * 4 + 3] = 255; }
    ctx.putImageData(img, 0, 0);
  }
  $('score').textContent = machine.score;
  $('cycles').textContent = machine.cycle.toLocaleString();
  $('evals').textContent = (machine.cycle * chip.nand).toLocaleString();
}

function frame() {
  if (running) {
    const t0 = performance.now();
    const due = Math.min(Math.round((t0 - lastTick) * CLOCK_KHZ), CLOCK_KHZ * 50);
    lastTick = t0;
    for (let done = 0; done < due && performance.now() - t0 < 14; done += 500) machine.run(500);
    if (machine.gameOver && !ended) { ended = true; if (arcade?.entry) { running = false; arcade.gameOver(machine); } $('overlay').innerHTML = `<div>Game over, score <b>${machine.score}</b><br>${arcade?.entry ? "Submit your score on the right" : "Press Space or tap Start to play again"}</div>`; $('overlay').classList.remove('hidden'); $('share').hidden = false; log(`Game over at cycle ${machine.cycle.toLocaleString()}, score ${machine.score}. Seed 0x${machine.seed.toString(16)}, ${machine.events.length} inputs.`); }
    if (!machine.gameOver && ended) { ended = false; $('overlay').classList.add('hidden'); $('share').hidden = true; }
  }
  if (!running) lastTick = performance.now();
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
let touch = null;
$('screen').addEventListener('touchstart', (e) => { touch = e.touches[0]; }, { passive: true });
$('screen').addEventListener('touchend', (e) => {
  if (!touch) return; const t = e.changedTouches[0], dx = t.clientX - touch.clientX, dy = t.clientY - touch.clientY; touch = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return press(' ');
  press(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'd' : 'a') : (dy > 0 ? 's' : 'w'));
});

function useCart(name, bytes, s = seed()) {
  cartName = name; cart = bytes; machine = new Console(chip, bytes, s); running = false; ended = false;
  document.querySelectorAll('.carts button').forEach((b) => b.classList.toggle('on', b.dataset.cart === name));
  $('hint').textContent = (CARTS[name] || CARTS.snake).hint; $('share').hidden = true;
  $('overlay').innerHTML = `<div>${(CARTS[name] || { title: 'Tournament cartridge' }).title}<br>Press Space or tap Start</div>`; $('overlay').classList.remove('hidden');
}
document.querySelectorAll('.carts button').forEach((b) => b.addEventListener('click', async () => {
  if (arcade?.entry) return log('Finish your tournament run first.', 'bad');
  useCart(b.dataset.cart, await loadCart(b.dataset.cart)); log(`Inserted ${CARTS[b.dataset.cart].title}.`);
}));
document.querySelectorAll('.carts button').forEach((b) => b.classList.toggle('on', b.dataset.cart === cartName));
$('hint').textContent = CARTS[cartName].hint;
$('share').addEventListener('click', () => {
  const text = `I scored ${machine.score} in ${CARTS[cartName]?.title || 'a Tape6502 game'} on a 6502 built from ${chip.nand.toLocaleString()} NAND gates and taped out on X Layer. Beat me:`;
  open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(location.origin + location.pathname.replace(/embed\.html$/, '') + '?cart=' + cartName)}`, '_blank', 'noopener');
});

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
if (chain.arcade && !EMBED) {
  const abi = await fetch('assets/arcade.abi.json').then((r) => r.json());
  $('tour').hidden = false;
  const el = Object.fromEntries(['enter', 'submit', 'cheat', 'wallet', 'board', 'tname', 'prize', 'ends'].map((k) => [k, $(k)]));
  arcade = new ArcadePanel({ chain, abi, chip, cart, el, log, connect: connectWallet, onSeed: (seed, bytes) => {
    const name = Object.keys(CARTS).find((k) => CARTS[k].bytes && CARTS[k].bytes.length === bytes.length && CARTS[k].bytes.every((v, i) => v === bytes[i])) || 'tournament';
    useCart(name, bytes, seed);
    $('overlay').innerHTML = '<div>Tournament run ready<br>Press Space or tap Start</div>';
  } });
}

draw();
requestAnimationFrame(frame);
