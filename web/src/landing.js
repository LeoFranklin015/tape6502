import { mountPocket, fmt } from './pocket.js';
const $ = (id) => document.getElementById(id);
const pk = $('pocket');

const pocket = mountPocket(pk, {
  onFrame: (d) => { $('cyc').textContent = d.cycles.toLocaleString('en-US'); $('ev').textContent = fmt(d.cycles * d.nand); },
});

const body = pk.querySelector('.pk-body');
const landed = () => pk.classList.remove('is-landing');
body.addEventListener('animationend', landed, { once: true });
if (matchMedia('(prefers-reduced-motion: reduce)').matches) landed();

const fine = matchMedia('(pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches;
if (fine) addEventListener('pointermove', (e) => {
  if (pk.classList.contains('is-landing') || pk.classList.contains('is-flipped')) return;
  const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
  body.style.setProperty('--ry', `${-20 + x * 16}deg`);
  body.style.setProperty('--rx', `${7 - y * 10}deg`);
});

$('flip').addEventListener('click', () => {
  const f = pk.classList.toggle('is-flipped');
  body.style.removeProperty('--ry');
  $('flip').textContent = f ? 'Turn it back' : 'Turn it over';
  $('keys').textContent = f ? 'Live: amber gates are switching, teal latches hold a 1' : 'Start plays · Select changes game';
});
const toFront = () => { if (pk.classList.contains('is-flipped')) $('flip').click(); };
$('playHere').addEventListener('click', () => { toFront(); pocket.play(pocket.cart); pk.querySelector('[data-screen]').focus({ preventScroll: true }); });
$('rail').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cart]'); if (!b) return;
  toFront(); pocket.play(b.dataset.cart);
  document.querySelector('.hero').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
});

fetch('assets/games/template.s').then((r) => r.text()).then((t) => {
  const lines = t.split('\n'), i = lines.findIndex((l) => l.startsWith('reset:'));
  $('src').textContent = lines.slice(Math.max(0, i), i + 16).join('\n');
});

const N = 60000, win = $('win');
let lo = 0, hi = N, bad = 0, hold = 0;
const reset = () => { lo = 0; hi = N; bad = (Math.random() * N) | 0; hold = 0; };
reset();
const show = () => {
  win.style.left = `${(lo / N) * 100}%`; win.style.width = `${Math.max(((hi - lo) / N) * 100, 0.25)}%`;
  $('lo').textContent = `cycle ${lo.toLocaleString('en-US')}`; $('hi').textContent = hi.toLocaleString('en-US');
  $('mid').textContent = hi - lo <= 1 ? `X Layer executes cycle ${lo.toLocaleString('en-US')}: claim rejected` : `${(hi - lo).toLocaleString('en-US')} cycles in dispute`;
};
new IntersectionObserver(([e]) => { if (e.isIntersecting && !show.t) show.t = setInterval(() => {
  if (hi - lo > 1) { const m = (lo + hi) >> 1; if (bad < m) hi = m; else lo = m; } else if (++hold > 6) reset();
  show();
}, 700); }).observe(win);
show();
