// Cartridge Studio: edit 6502 source, assemble it in the browser (asm.js) and run it on the gate-level console.
import './chrome.js';
import { t } from './i18n.js';
import { Console } from './console.js';
import { assemble } from './asm.js';
import { drawVDP, VDP, SIZE } from './vdp.js';
import { keypad } from './input.js';

const PALETTE = ['#000000','#ffffff','#e04848','#70e0e0','#c040c0','#40b040','#3030c0','#e0e040','#d08030','#805000','#ff7070','#505050','#808080','#9cff8c','#7070ff','#b0b0b0'];
const $ = (id) => document.getElementById(id);
const src = $('src'), gutter = $('gutter'), status = $('status');
const CLOCK_KHZ = 150;
const chipP = Promise.all([fetch('assets/cpu.tape.json').then((r) => r.json()), fetch('assets/games/console.inc').then((r) => r.text())]);
const ctx = $('screen').getContext('2d'), img = ctx.createImageData(32, 32);
const rgb = PALETTE.map((h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16)));
$('pal').innerHTML = PALETTE.map((c, i) => `<span style="background:${c}" title="colour ${i}">${i}</span>`).join('');
let chip = null, inc = null, machine = null, bytes = null, running = false, lastTick = 0, last = performance.now(), lastCycles = 0;

const lines = () => { const n = src.value.split('\n').length; gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n'); };
src.addEventListener('input', () => { lines(); localStorage.setItem('tape6502.studio', src.value); });
src.addEventListener('scroll', () => { gutter.scrollTop = src.scrollTop; });
src.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') { e.preventDefault(); src.setRangeText('        ', src.selectionStart, src.selectionEnd, 'end'); src.dispatchEvent(new Event('input')); }
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (chip) build(); }
});
async function loadExample(name) {
  src.value = await fetch(`assets/games/${name}.s`).then((r) => r.text()); lines();
  localStorage.setItem('tape6502.studio', src.value); status.innerHTML = '';
}
$('starter').addEventListener('click', () => { if (src.value === localStorage.getItem('tape6502.studio') && !confirm(t('Replace your code with the starter template?', '用入门模板替换你的代码？'))) return; loadExample('template'); });
$('open').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  if (/\.bin$/i.test(f.name)) {
    const b = new Uint8Array(await f.arrayBuffer());
    localStorage.setItem('tape6502.local', JSON.stringify({ name: f.name.replace(/\.bin$/i, ''), hex: Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('') }));
    location.href = 'play.html?cart=local'; return;
  }
  src.value = await f.text(); lines(); localStorage.setItem('tape6502.studio', src.value); status.innerHTML = '';
  if (chip) build();
});
const saved = localStorage.getItem('tape6502.studio');
if (saved) { src.value = saved; lines(); } else await loadExample('template');
[chip, inc] = await chipP;
$('run').disabled = false; $('boot').hidden = true;

const jump = (line) => { const pos = src.value.split('\n').slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0); src.focus(); src.setSelectionRange(pos, pos + (src.value.slice(pos).indexOf('\n') + 1 || src.value.length)); src.scrollTop = Math.max(0, (line - 5) * 19.5); };
status.addEventListener('click', (e) => { const l = e.target.closest('[data-line]'); if (l) jump(+l.dataset.line); });

function build() {
  const t0 = performance.now();
  const r = assemble(src.value, { file: 'main.s', include: (n) => (n === 'console.inc' ? inc : null) });
  if (r.errors.length) {
    status.className = 'asm-status bad';
    status.innerHTML = r.errors.slice(0, 20).map((e) => `<div ${e.file === 'main.s' ? `data-line="${e.line}"` : ''}>${e.file}:${e.line}: ${e.msg.replace(/[&<>]/g, '')}</div>`).join('');
    return false;
  }
  bytes = r.bytes;
  status.className = 'asm-status ok';
  status.textContent = `Assembled ${bytes.length.toLocaleString()} bytes at $0900 in ${(performance.now() - t0).toFixed(0)} ms. Running on ${chip.nand.toLocaleString()} NAND gates.`;
  machine = new Console(chip, bytes, crypto.getRandomValues(new Uint32Array(1))[0] >>> 0);
  running = true; lastTick = performance.now(); $('overlay').classList.add('hidden'); $('screen').focus();
  return true;
}
$('run').addEventListener('click', build);
const name = () => (src.value.match(/^;\s*([^:\n]{1,40})/m)?.[1].trim() || 'My cartridge');
$('download').addEventListener('click', () => {
  if (!build()) return;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes])); a.download = name().toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.bin'; a.click();
});
$('toConsole').addEventListener('click', () => {
  if (!build()) return;
  localStorage.setItem('tape6502.local', JSON.stringify({ name: name(), hex: Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('') }));
  location.href = 'play.html?cart=local';
});

function draw() {
  if (!machine) return;
  const m = machine.mem, cv = ctx.canvas, sprites = m[VDP.MODE] >= 1 && m[VDP.MODE] <= 3, size = sprites ? SIZE : 32;
  if (cv.width !== size) { cv.width = cv.height = size; cv.style.imageRendering = sprites ? 'auto' : ''; }
  if (sprites) drawVDP(ctx, m, machine.score, machine.gameOver);
  else { for (let k = 0; k < 1024; k++) { img.data.set(rgb[m[0x200 + k] & 15], k * 4); img.data[k * 4 + 3] = 255; } ctx.putImageData(img, 0, 0); }
  $('score').textContent = machine.score; $('cycles').textContent = machine.cycle.toLocaleString();
}
function frame() {
  if (running && machine) {
    const t0 = performance.now(), due = Math.min(Math.round((t0 - lastTick) * CLOCK_KHZ), CLOCK_KHZ * 50);
    lastTick = t0;
    for (let done = 0; done < due && performance.now() - t0 < 14; done += 500) { machine.pump(); machine.run(500); }
  }
  const now = performance.now();
  if (now - last > 500 && machine) { $('clock').textContent = `${Math.round((machine.cycle - lastCycles) / (now - last))} kHz`; last = now; lastCycles = machine.cycle; }
  draw(); requestAnimationFrame(frame);
}
keypad({ send: (k) => machine?.queueKey(k.charCodeAt(0)), allow: (e) => e.target !== src });
document.querySelectorAll('.dpad button').forEach((b) => b.addEventListener('pointerdown', () => machine?.setKey(b.dataset.k.charCodeAt(0))));
$('start').addEventListener('click', () => machine?.setKey(32));
$('screen').tabIndex = 0;
requestAnimationFrame(frame);
