import { drawVDP } from './vdp.js';
import { decodeNetlist } from './tapecpu.js';

const $ = (id) => document.getElementById(id);
const nav = $('nav');
const onScroll = () => nav.classList.toggle('solid', scrollY > 40);
addEventListener('scroll', onScroll, { passive: true }); onScroll();

// reveal on scroll
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
document.querySelectorAll('.sec-head,.cart-card,.split>*,.duel-col,.pipe,.road-col,.cta-band .wrap').forEach((el) => { el.classList.add('reveal'); io.observe(el); });

// live background + gate map, both fed by the gate-level CPU running in a worker
const bg = $('bg').getContext('2d');
const die = $('die').getContext('2d');
const mem = new Uint8Array(65536);
let ops = null, cells = 0, side = 0;
fetch('assets/cpu.tape.json').then((r) => r.json()).then((chip) => {
  const net = decodeNetlist(chip.netlist, chip.nIn);
  ops = Uint8Array.from(net.els, (e) => e.op);
  cells = ops.length; side = Math.ceil(Math.sqrt(cells));
  $('hNand').textContent = $('sNand').textContent = chip.nand.toLocaleString();
});
const heat = new Float32Array(4096), prev = new Uint8Array(4096);
const fmt = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n.toLocaleString();
let dieVisible = false;
new IntersectionObserver(([e]) => { dieVisible = e.isIntersecting; }).observe($('die'));

function drawDie(sig) {
  if (!ops || !dieVisible) return;
  const W = die.canvas.width, px = W / side;
  die.fillStyle = '#070a08'; die.fillRect(0, 0, W, W);
  for (let i = 0; i < cells; i++) {
    heat[i] = Math.max(sig[i] !== prev[i] ? 1 : 0, heat[i] * 0.86); prev[i] = sig[i];
    const h = heat[i] * 0.85 + (sig[i] ? 0.15 : 0), x = (i % side) * px, y = ((i / side) | 0) * px;
    if (ops[i] === 1) die.fillStyle = `rgba(125,255,155,${0.18 + 0.82 * h})`;
    else die.fillStyle = `rgba(255,${(110 + 90 * h) | 0},${(40 + 40 * h) | 0},${0.1 + 0.85 * h})`;
    die.fillRect(x + 0.5, y + 0.5, px - 1, px - 1);
  }
}

if (window.Worker) {
  const w = new Worker('src/attract-worker.js', { type: 'module' });
  w.onmessage = ({ data }) => {
    mem.set(data.vdp, 0x600);
    drawVDP(bg, mem, data.score, data.over);
    drawDie(data.sig);
    $('liveCycles').textContent = data.cycles.toLocaleString();
    $('liveEvals').textContent = fmt(data.cycles * data.nand);
  };
}

// referee: animate the two bisection games when they scroll into view
const CYCLES = 60000;
function bisect(col, rounds, cut) {
  const win = col.querySelector('.win'), lo = col.querySelector('.lo'), hi = col.querySelector('.hi'), mid = col.querySelector('.mid'), v = col.querySelector('.verdict');
  let a = 0, b = CYCLES, r = 0;
  const step = () => {
    win.style.left = `${(a / CYCLES) * 100}%`; win.style.width = `${Math.max(((b - a) / CYCLES) * 100, 0.6)}%`;
    lo.textContent = a.toLocaleString(); hi.textContent = b.toLocaleString();
    mid.textContent = r ? `round ${r} of ${rounds}` : 'cycle range';
    if (r === rounds) { mid.textContent = `1 cycle: #${a.toLocaleString()}`; v.classList.add('show'); return; }
    r++;
    const m = (a + b) >> 1;
    if (r === rounds) { a = cut; b = cut + 1; } else if (cut < m) b = m; else a = m;
    setTimeout(step, 260);
  };
  step();
}
const duel = document.querySelector('.duel');
new IntersectionObserver(([e], o) => { if (!e.isIntersecting) return; o.disconnect();
  setTimeout(() => bisect(duel.querySelector('.honest'), 21, 31_337), 300);
  setTimeout(() => bisect(duel.querySelector('.cheat'), 19, 59_999), 500);
}, { threshold: 0.35 }).observe(duel);
