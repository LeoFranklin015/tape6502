import './chrome.js';
import { t, onLang } from './i18n.js';
import { Console, replay } from './console.js';
import { checkCycleOnChain } from './chain.js';
import { ArcadePanel } from './arcade.js';
import { connectWallet } from './wallet.js';
import { drawVDP, VDP, SIZE } from './vdp.js';
import { StorePanel } from './store.js';
import { assemble } from './asm.js';
import { makeDemo, demoGap } from './demo.js';
import { keypad, TWO_PLAYER, twoPlayer, setTwoPlayer, onTwoPlayer } from './input.js';

const PALETTE = ['#000000','#ffffff','#e04848','#70e0e0','#c040c0','#40b040','#3030c0','#e0e040','#d08030','#805000','#ff7070','#505050','#808080','#9cff8c','#7070ff','#b0b0b0'];
const $ = (id) => document.getElementById(id) || document.createElement('div');
const EMBED = document.body.classList.contains('embed');
const log = (msg, cls = '') => { const el = $('log'); el.innerHTML += `<span class="${cls}">${msg}</span>\n`; el.scrollTop = el.scrollHeight; };

const CARTS = {
  snake: { title: 'Snake', hint: 'Arrow keys or WASD to steer. Space to start or restart.' },
  fight: { title: 'NAND Fighter', hint: 'Left/right (A/D) move, moving back blocks. Up (W) jumps, Space punches, down (S) kicks. The computer gets sharper every round.', two: '2 players: P1 A/D move, W jump, Space punch, S kick. P2 arrows move and jump, Enter punches, down kicks. 2-player matches are not scored.' },
  stack: { title: 'Gate Stack', hint: 'Left/right (A/D) move, up (W) rotates, down (S) drops a row, Space hard-drops and restarts. Clear rows to score.' },
  rain: { title: 'Gate Rain', hint: 'Left/right (A/D) to dodge the falling gates. Space to start or restart.' },
  breaker: { title: 'Gate Breaker', hint: 'Left/right (A/D) move the paddle. Break every brick; higher rows score more. Three balls. Space restarts.' },
  invaders: { title: 'Gate Invaders', hint: 'Left/right (A/D) move, Space fires. Shoot the swarm before it lands; top rows score more. Space restarts.' },
  maze: { title: 'Gate Chase', hint: 'Arrows/WASD steer. Eat every dot; green chips let you catch the glitches for 10 points. Space restarts.' },
  volley: { title: 'Gate Volley', hint: 'Up/down (W/S) move your paddle on the left; the chip plays the right. First to 7 points. Space restarts.', two: '2 players: P1 W/S on the left, P2 up/down arrows on the right. First to 7. 2-player matches are not scored.' },
  tanks: { title: 'Gate Tanks', hint: 'WASD/arrows turn and drive, Space fires. Hit the chip\'s red tank 9 times before it hits you. Space restarts.', two: '2 players: P1 WASD + Space (green), P2 arrows + Enter (red). First to 9 hits. 2-player matches are not scored.' },
  climber: { title: 'Gate Climber', hint: 'A/D walk, W/S climb ladders, Space jumps. Climb past the rolling drums and free Bit at the top. 10 per drum jumped, 100 + bonus per rescue. Space restarts.' },
  four: { title: 'Gate Four', hint: 'W/S pick 1 or 2 players, Space starts. A/D move, Space drops. Line up four before the chip does. Space returns to the menu after a loss.', two: '2 players: choose 2 players in the menu. P1 A/D + Space, P2 left/right arrows + Enter, taking turns. First to 3 wins. 2-player matches are not scored.' },
  reversi: { title: 'Gate Reversi', hint: 'W/S pick 1 or 2 players, Space starts. WASD move, Space places a disc on a marked square. Outflank the chip to flip its discs.', two: '2 players: choose 2 players in the menu. P1 WASD + Space, P2 arrows + Enter, taking turns. Best of 3. 2-player matches are not scored.' },
  template: { title: 'Gem Dash', hint: 'Arrows/WASD move. Grab gems before the timer runs out. Space restarts. This is the dev kit starter cartridge.' },
};
const MAX_CART = 0xF600 - 0x100;
const LOCAL_HINT = 'Your cartridge. Arrows/WASD and Space are sent to $FF; $FE counts presses (see the dev kit docs).';
// a cartridge built in the Cartridge Studio is handed over through localStorage (?cart=local)
try { const b = localStorage.getItem('tape6502.local'); if (b) { const { name, hex } = JSON.parse(b); CARTS.local = { title: name, hint: LOCAL_HINT, bytes: Uint8Array.from(hex.match(/../g) || [], (h) => parseInt(h, 16)) }; } } catch {}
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

let demo = null;
const shown = () => (demo && !running && machine.cycle === 0 ? demo.m : machine);
function startDemo() {
  demo = CARTS[cartName] && cartName !== 'local' ? { m: new Console(chip, cart, seed()), key: makeDemo(cartName), next: 0, overAt: 0, t: performance.now() } : null;
  if (demo) demo.m.setKey(32);
  $('cmode').textContent = demo ? t('Demo', '演示') : '';
}
function runDemo(ms) {
  const d = demo, due = Math.min(Math.round(ms * CLOCK_KHZ), CLOCK_KHZ * 50), t0 = performance.now();
  for (let done = 0; done < due && performance.now() - t0 < 10; done += 500) {
    d.m.pump(); d.m.run(500);
    if (d.m.cycle >= d.next) { const k = d.key(d.m); d.next = d.m.cycle + demoGap(cartName); if (k) d.m.setKey(k.charCodeAt(0)); }
  }
  if (d.m.gameOver) d.overAt ||= performance.now();
  if (d.overAt && performance.now() - d.overAt > 2500) startDemo();
}
function draw() {
  const machine = shown();
  const m = machine.mem, cv = ctx.canvas, sprites = m[VDP.MODE] >= 1 && m[VDP.MODE] <= 3, size = sprites ? SIZE : 32;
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
    for (let done = 0; done < due && performance.now() - t0 < 14; done += 500) { machine.pump(); machine.run(500); }
    if (machine.gameOver && !ended) { ended = true; if (arcade?.entry) { running = false; arcade.gameOver(machine); } $('overlay').classList.remove('attract'); $('overlay').innerHTML = `<div>Game over, score <b>${machine.score}</b><br>${arcade?.entry ? "Submit your score on the right" : "Press Space or tap Start to play again"}</div>`; $('overlay').classList.remove('hidden'); $('share').hidden = false; log(`Game over at cycle ${machine.cycle.toLocaleString()}, score ${machine.score}. Seed 0x${machine.seed.toString(16)}, ${machine.events.length} inputs.`); }
    if (!machine.gameOver && ended) { ended = false; $('overlay').classList.add('hidden'); $('share').hidden = true; }
  }
  if (!running) { if (demo && machine.cycle === 0) runDemo(performance.now() - lastTick); lastTick = performance.now(); }
  const now = performance.now(), cur = shown();
  if (now - last > 500) { $('clock').textContent = `${Math.max(0, Math.round((cur.cycle - lastCycles) / (now - last)))} kHz`; last = now; lastCycles = cur.cycle; }
  draw();
  requestAnimationFrame(frame);
}

const MENU = new Set(['four', 'reversi']);
function press(k) {
  if ((k === ' ' || k === 'o') && !running && (machine.cycle === 0 || (ended && !arcade?.entry))) {
    const boot = machine.cycle === 0;
    running = true; demo = null; lastCycles = 0; $('cmode').textContent = t('Playing', '游戏中'); $('overlay').classList.add('hidden'); log('Console powered on. Booting the 6502 from reset.');
    if (boot && MENU.has(cartName)) { const m = machine; if (twoPlayer()) setTimeout(() => m === machine && m.queueKey(115), 400); return; }
  }
  machine.queueKey(k.charCodeAt(0));
}
keypad({ send: press, cart: () => cartName });
let cartMeta = CARTS[cartName];
const syncTwo = () => { const ok = TWO_PLAYER.has(cartName); $('twoP').hidden = !ok; $('twoP').setAttribute('aria-pressed', String(ok && twoPlayer())); $('twoP').textContent = twoPlayer() ? '2 players' : '1 player'; $('hint').textContent = (ok && twoPlayer() && cartMeta.two) || cartMeta.hint || LOCAL_HINT; };
$('twoP').addEventListener('click', () => setTwoPlayer(!twoPlayer()));
onTwoPlayer(syncTwo);
$('ctitle').textContent = cartMeta.title; startDemo(); syncTwo();
onLang(() => { if (demo) $('cmode').textContent = t('Demo', '演示'); else if (running) $('cmode').textContent = t('Playing', '游戏中'); if ($('overlay').classList.contains('attract')) $('overlay').innerHTML = `<span>${EMBED ? t('Tap to play', '点击游玩') : t('Press Start or Space to play', '按开始键或空格键开始')}</span>`; });
document.querySelectorAll('.dpad button').forEach((b) => b.addEventListener('pointerdown', () => press(b.dataset.k)));
$('start').addEventListener('click', () => press(' '));
let touch = null;
$('screen').addEventListener('touchstart', (e) => { touch = e.touches[0]; }, { passive: true });
$('screen').addEventListener('touchend', (e) => {
  if (!touch) return; const t = e.changedTouches[0], dx = t.clientX - touch.clientX, dy = t.clientY - touch.clientY; touch = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return press(' ');
  press(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'd' : 'a') : (dy > 0 ? 's' : 'w'));
});

function useCart(name, bytes, s = seed(), meta = CARTS[name] || { title: 'Tournament cartridge', hint: LOCAL_HINT }) {
  cartName = name; cart = bytes; machine = new Console(chip, bytes, s); running = false; ended = false; cartMeta = meta;
  document.querySelectorAll('.carts button').forEach((b) => b.classList.toggle('on', b.dataset.cart === name));
  $('hint').textContent = meta.hint || LOCAL_HINT; $('share').hidden = true;
  $('loaded').textContent = CARTS[name] && name !== 'local' ? '' : `Inserted: ${meta.title} (${bytes.length} bytes)`;
  $('ctitle').textContent = meta.title; $('overlay').className = 'overlay attract'; $('overlay').innerHTML = `<span>${EMBED ? t('Tap to play', '点击游玩') : t('Press Start or Space to play', '按开始键或空格键开始')}</span>`;
  startDemo(); syncTwo();
}
const escHtml = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const builtinName = (bytes) => Object.keys(CARTS).find((k) => k !== 'local' && CARTS[k].bytes && CARTS[k].bytes.length === bytes.length && CARTS[k].bytes.every((v, i) => v === bytes[i]));
const playLocal = (bytes, title) => { const b = builtinName(bytes); useCart(b || 'local', bytes, seed(), b ? CARTS[b] : { title, hint: LOCAL_HINT }); };

// Load .bin (raw cartridge at $0900) or .s (assembled in the browser) from disk or by dropping it on the screen
async function loadFile(f) {
  if (arcade?.entry) return log('Finish your tournament run first.', 'bad');
  if (!f) return;
  let bytes;
  if (/\.(s|asm)$/i.test(f.name)) {
    if (f.size > 1 << 20) return log(`${f.name} is too large.`, 'bad');
    const inc = await fetch('assets/games/console.inc').then((r) => r.text());
    const r = assemble(await f.text(), { file: f.name, include: (n) => (n === 'console.inc' ? inc : null) });
    if (r.errors.length) return log(`${f.name}: ${r.errors.slice(0, 5).map((e) => `line ${e.line}: ${e.msg}`).join('; ')}`, 'bad');
    bytes = r.bytes;
  } else bytes = new Uint8Array(await f.arrayBuffer());
  if (!bytes.length) return log(`${f.name} is empty.`, 'bad');
  if (bytes.length > MAX_CART) return log(`${f.name} is ${bytes.length.toLocaleString()} bytes; cartridges must fit in ${MAX_CART.toLocaleString()} bytes ($0900-$FDFF).`, 'bad');
  playLocal(bytes, f.name.replace(/\.[^.]+$/, ''));
  log(`Inserted ${f.name} (${bytes.length.toLocaleString()} bytes) at $0900. Press Space to boot it.`, 'ok');
}
$('file').addEventListener('change', (e) => { loadFile(e.target.files[0]); e.target.value = ''; });
const wrap = document.querySelector('.screen-wrap');
if (!EMBED && wrap) {
  wrap.addEventListener('dragover', (e) => { e.preventDefault(); wrap.classList.add('drop'); });
  wrap.addEventListener('dragleave', () => wrap.classList.remove('drop'));
  wrap.addEventListener('drop', (e) => { e.preventDefault(); wrap.classList.remove('drop'); loadFile(e.dataTransfer.files[0]); });
}
document.querySelectorAll('.carts button').forEach((b) => b.addEventListener('click', async () => {
  if (arcade?.entry) return log('Finish your tournament run first.', 'bad');
  useCart(b.dataset.cart, await loadCart(b.dataset.cart)); log(`Inserted ${CARTS[b.dataset.cart].title}.`);
}));
document.querySelectorAll('.carts button').forEach((b) => b.classList.toggle('on', b.dataset.cart === cartName));
if ($('cartSel').tagName === 'SELECT') { $('cartSel').value = cartName; $('cartSel').addEventListener('change', async (e) => { useCart(e.target.value, await loadCart(e.target.value)); }); }
wrap?.addEventListener('click', () => { if (!running) press(' '); });
$('hint').textContent = CARTS[cartName].hint;
if (cartName === 'local') useCart('local', cart, seed(), CARTS.local);
$('share').addEventListener('click', () => {
  const text = `I scored ${machine.score} in ${cartMeta?.title || 'a Tape6502 game'} on a 6502 built from ${chip.nand.toLocaleString()} NAND gates and taped out on X Layer. Beat me:`;
  open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(new URL('play.html', location.href).href + (CARTS[cartName] && cartName !== 'local' ? '?cart=' + cartName : ''))}`, '_blank', 'noopener');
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

let arcade = null, store = null, wallet = null;
const getWallet = async () => (wallet ||= await connectWallet(chain));
if (chain.arcade && !EMBED) {
  const abi = await fetch('assets/arcade.abi.json').then((r) => r.json());
  $('tour').hidden = false;
  const el = Object.fromEntries(['enter', 'submit', 'cheat', 'wallet', 'board', 'tname', 'prize', 'ends', 'tsel', 'tgame'].map((k) => [k, $(k)]));
  arcade = new ArcadePanel({ chain, abi, chip, cart, el, log, connect: getWallet, cartName: (id) => store?.nameOf(id), onSeed: (seed, bytes, game) => {
    const b = builtinName(bytes);
    useCart(b || 'tournament', bytes, seed, b ? CARTS[b] : { title: game, hint: LOCAL_HINT });
    $('overlay').innerHTML = '<div>Tournament run ready<br>Press Space or tap Start</div>';
  } });
  if (chain.store) {
    $('store').hidden = false;
    const el2 = Object.fromEntries(['slist', 'publish', 'pname', 'pprice', 'psupply', 'sponsor', 'scart', 'sname', 'sprize', 'sdays'].map((k) => [k, $(k)]));
    el2.list = el2.slist;
    store = new StorePanel({ chain, abi: await fetch('assets/store.abi.json').then((r) => r.json()), arcadeAbi: abi, el: el2, log, wallet: getWallet,
      current: () => ({ bytes: cart, title: cartMeta?.title || 'My game' }),
      play: (bytes, title) => { if (arcade?.entry) return log('Finish your tournament run first.', 'bad'); playLocal(bytes, title); },
      onTournament: (tid) => arcade.setTournament(tid) });
  }
}

draw();
requestAnimationFrame(frame);
