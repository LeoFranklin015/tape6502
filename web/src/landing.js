import { mountPocket, fmt } from './pocket.js';
import { TITLES } from "./carts.js";
import { t, setLang, getLang, onLang } from './i18n.js';
const $ = (id) => document.getElementById(id);
const pk = $('pocket');
const n = (v) => v.toLocaleString('en-US');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

let lastC = 0, lastT = 0;
const pocket = mountPocket(pk, {
  onFrame: (d) => {
    $('now').textContent = TITLES[d.cart] || '';
    $('cyc').textContent = n(d.cycles);
    $('ev').textContent = fmt(d.cycles * d.nand);
    const now = performance.now();
    if (now - lastT > 1000) {
      if (lastT && d.cycles > lastC) $('spd').textContent = $('spd2').textContent = Math.round((d.cycles - lastC) / (now - lastT));
      lastT = now; lastC = d.cycles;
    }
  },
});

const body = pk.querySelector('.pk-body');
const landed = () => pk.classList.remove('is-landing');
body.addEventListener('animationend', landed, { once: true });
if (still) landed();

if (matchMedia('(pointer: fine)').matches && !still) addEventListener('pointermove', (e) => {
  if (pk.classList.contains('is-landing') || pk.classList.contains('is-flipped')) return;
  const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
  body.style.setProperty('--ry', `${-20 + x * 16}deg`);
  body.style.setProperty('--rx', `${7 - y * 10}deg`);
});

const flipLabel = () => { $('flip').textContent = pk.classList.contains('is-flipped') ? t('Turn it back to the screen', '翻回屏幕一面') : t('Turn it over to see the gates switch', '翻到背面，看逻辑门翻转'); };
$('flip').addEventListener('click', () => { pk.classList.toggle('is-flipped'); body.style.removeProperty('--ry'); flipLabel(); });
const toFront = () => { if (pk.classList.contains('is-flipped')) $('flip').click(); };
$('playHere').addEventListener('click', () => { toFront(); pocket.play(pocket.cart); pk.querySelector('[data-screen]').focus({ preventScroll: true }); });
document.addEventListener('click', (e) => {
  const b = e.target.closest('main [data-cart]'); if (!b) return;
  toFront(); pocket.play(b.dataset.cart);
  document.querySelector('.hero').scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
});

fetch('assets/games/template.s').then((r) => r.text()).then((s) => {
  const lines = s.split('\n'), i = lines.findIndex((l) => l.startsWith('reset:'));
  $('src').textContent = lines.slice(Math.max(0, i), i + 16).join('\n');
});

// Recorded dispute from test/arcade-e2e.mjs on the local fork: Bob claimed 52 for a run whose real score is 2.
// The contract halves [lo, hi) each round; every midpoint state matched, so the range closes on the last cycle.
const N = 630785, GAS = 7241431, steps = [[0, N]];
while (steps.at(-1)[1] - steps.at(-1)[0] > 1) { const [lo, hi] = steps.at(-1); steps.push([(lo + hi) >> 1, hi]); }
const R = steps.length - 1, bis = $('bis');
bis.innerHTML = steps.map(([lo, hi], i) => {
  const w = (Math.log2(hi - lo + 1) / Math.log2(N + 1)) * 100;
  return `<li style="--w:${w}%"><span class="r">${i ? `R${i}` : ''}</span><span class="row"><i></i><b>${n(hi - lo)}</b></span></li>`;
}).join('') + '<li class="end"><span class="r"></span><span class="row"><i></i><b></b></span></li>';
const rows = [...bis.children];
let at = -1, timer = 0;
function state() {
  const st = $('state');
  if (at <= 0) st.textContent = t(`Bob claims 52. Carol replays the run, gets 2, and disputes ${n(N)} cycles.`, `Bob 声明 52 分。Carol 重放得到 2 分，对 ${n(N)} 个周期提出争议。`);
  else if (at < R) st.textContent = t(`Round ${at} of ${R}: the first half matches, so ${n(steps[at][1] - steps[at][0])} cycles stay in dispute.`, `第 ${at} / ${R} 轮：前半段一致，仍有 ${n(steps[at][1] - steps[at][0])} 个周期存在争议。`);
  else st.textContent = t(`X Layer runs cycle ${n(steps[R][0])} on the TapeOut circuit (${n(GAS)} gas). Bob's claim is rejected and he loses his bond.`, `X Layer 在 TapeOut 电路上执行第 ${n(steps[R][0])} 周期（${n(GAS)} gas）。Bob 的声明被驳回，失去保证金。`);
  rows.at(-1).querySelector('b').textContent = t(`cycle ${n(steps[R][0])} · rejected`, `第 ${n(steps[R][0])} 周期 · 驳回`);
}
function show() {
  rows.forEach((r, i) => { r.classList.toggle('on', i <= at); r.classList.toggle('now', i === at); });
  rows.at(-1).classList.toggle('on', at >= R);
  state();
}
const tick = () => { at = at >= R + 6 ? -1 : at + 1; show(); };
const play = () => { if (!timer) timer = setInterval(tick, 380); };
const pause = () => { clearInterval(timer); timer = 0; };
if (still) { at = R; show(); }
else { show(); new IntersectionObserver(([e]) => (e.isIntersecting ? play() : pause()), { threshold: 0.3 }).observe(bis); }

onLang(() => { state(); flipLabel(); });
document.querySelector('.lang').addEventListener('click', (e) => { const b = e.target.closest('[data-lang]'); if (b) setLang(b.dataset.lang); });
setLang(getLang());
