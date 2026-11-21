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
const R = steps.length - 1;
let at = 0, timer = 0;
const rounds = $('rounds');
rounds.innerHTML = steps.slice(1).map((_, i) => `<li><button data-r="${i + 1}" aria-label="Round ${i + 1}">${i + 1}</button></li>`).join('');
function show() {
  const [lo, hi] = steps[at];
  const w = Math.max((hi - lo) / N, 0.006);
  $('win').style.left = `${Math.min(lo / N, 1 - w) * 100}%`; $('win').style.width = `${w * 100}%`;
  $('lo').textContent = n(lo); $('hi').textContent = n(hi);
  const st = $('state');
  if (at === 0) st.innerHTML = t(`<b>Claim.</b> Bob posts 52 with a 0.001 OKB bond. Carol replays the run, gets 2, and challenges. ${n(N)} cycles are in dispute.`, `<b>声明。</b>Bob 提交 52 分并附 0.001 OKB 保证金。Carol 重放得到 2 分并发起质疑。争议范围 ${n(N)} 个周期。`);
  else if (at < R) st.innerHTML = t(`<b>Round ${at} of ${R}.</b> Bob posts the state at cycle ${n(lo)}; Carol agrees, so the dispute moves to the later half. ${n(hi - lo)} cycles left.`, `<b>第 ${at} / ${R} 轮。</b>Bob 提交第 ${n(lo)} 周期的状态；Carol 同意，争议移到后半段。剩余 ${n(hi - lo)} 个周期。`);
  else st.innerHTML = t(`<b>Round ${R}: one cycle left.</b> X Layer executes cycle ${n(lo)} on the TapeOut circuit (${n(GAS)} gas). Bob's state is wrong: the claim is rejected and he loses his bond.`, `<b>第 ${R} 轮：只剩一个周期。</b>X Layer 用 TapeOut 电路执行第 ${n(lo)} 周期（${n(GAS)} gas）。Bob 的状态是错的：声明被驳回，他失去保证金。`);
  for (const b of rounds.querySelectorAll('button')) { const r = +b.dataset.r; b.classList.toggle('done', r <= at); r === at ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); }
  $('bPrev').disabled = at === 0; $('bNext').disabled = at === R;
}
const go = (i) => { at = Math.max(0, Math.min(R, i)); show(); };
const stop = () => { clearInterval(timer); timer = 0; };
const autoplay = () => { stop(); go(0); timer = setInterval(() => (at < R ? go(at + 1) : stop()), 700); };
$('bPrev').addEventListener('click', () => { stop(); go(at - 1); });
$('bNext').addEventListener('click', () => { stop(); go(at + 1); });
$('bReplay').addEventListener('click', autoplay);
rounds.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) { stop(); go(+b.dataset.r); } });
if (!still) new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); autoplay(); } }, { threshold: 0.5 }).observe($('win'));

onLang(() => { show(); flipLabel(); });
document.querySelector('.lang').addEventListener('click', (e) => { const b = e.target.closest('[data-lang]'); if (b) setLang(b.dataset.lang); });
setLang(getLang());
