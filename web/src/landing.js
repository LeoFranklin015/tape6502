import { mountPocket, fmt, TITLES } from './pocket.js';
const $ = (id) => document.getElementById(id);
const pk = $('pocket');

const pocket = mountPocket(pk, {
  onFrame: (d) => { $('now').textContent = TITLES[d.cart] || ''; $('cyc').textContent = d.cycles.toLocaleString('en-US'); $('ev').textContent = fmt(d.cycles * d.nand); },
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
});
const toFront = () => { if (pk.classList.contains('is-flipped')) $('flip').click(); };
$('playHere').addEventListener('click', () => { toFront(); pocket.play(pocket.cart); pk.querySelector('[data-screen]').focus({ preventScroll: true }); });
const insert = (name) => {
  toFront(); pocket.play(name);
  document.querySelector('.hero').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
};
document.addEventListener('click', (e) => { const b = e.target.closest('main [data-cart]'); if (b) insert(b.dataset.cart); });

const DUELS = {
  fight: ['Fighting', 'NAND Fighter', 'Best of three rounds against a fighter the chip controls. Punch, kick, block and jump, and it gets sharper every round.', 'A/D move · W jump · Space punch · S kick', 'Rounds won plus health left'],
  volley: ['Paddle duel', 'Gate Volley', 'Two paddles, one ball, the net down the middle. You hold the left side and the chip plays the right. The ball speeds up with every return, and the chip gets quicker each time you score.', 'W/S or up/down move', '10 per point, 1 per return, 50 for winning to 7'],
  four: ['Four in a row', 'Gate Four', 'Drop discs, line up four. Pass the Pocket between two players, or play the chip: it takes wins, blocks yours and gets sharper every game you win.', 'A/D move · Space drops · W/S menu', '50 + 1 per empty cell per win, 10 per draw'],
  reversi: ['Disc flipping', 'Gate Reversi', 'Outflank to flip. Every legal square is marked for you; the chip plays the corners and edges harder each game. Two players take turns on one Pocket.', 'WASD move · Space places · W/S menu', '50 + your disc lead per win, 10 per draw'],
  tanks: ['Tank duel', 'Gate Tanks', 'Two tanks in an arena with cover. Turn, drive and fire; the chip lines up its shots and hunts you around the blocks.', 'WASD drive · Space fires', '10 per hit, 50 for reaching 9 hits first'],
};
document.querySelector('.vs-tabs').addEventListener('click', (e) => {
  const t = e.target.closest('[data-vs]'); if (!t) return;
  for (const b of document.querySelectorAll('[data-vs]')) b.setAttribute('aria-selected', b === t);
  const [genre, name, text, keys, score] = DUELS[t.dataset.vs];
  $('vsGenre').textContent = genre; $('vsName').textContent = name; $('vsText').textContent = text; $('vsKeys').textContent = keys; $('vsScore').textContent = score;
  $('vsImg').src = `assets/thumbs/${t.dataset.vs}.png`; $('vsImg').alt = `${name} running on the Pocket`; $('vsPlay').dataset.cart = t.dataset.vs;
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
