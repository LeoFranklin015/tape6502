import { startLive, fmt } from './live.js';
const $ = (id) => document.getElementById(id);

const mast = document.querySelector('.mast'), word = mast.firstElementChild;
const fit = () => { mast.style.fontSize = '100px'; mast.style.fontSize = `${(100 * mast.clientWidth) / word.getBoundingClientRect().width * 0.985}px`; };
document.fonts.ready.then(fit); addEventListener('resize', fit);

const bars = $('bars').getContext('2d');
let prev = null, lastBars = 0;
startLive($('screen'), (d) => {
  const s = d.sig;
  let switched = 0;
  if (prev) for (let i = 0; i < s.length; i++) switched += s[i] !== prev[i];
  prev = s;
  $('cyc').textContent = $('lc').textContent = d.cycles.toLocaleString('en-US');
  $('le').textContent = fmt(d.cycles * d.nand);
  $('ls').textContent = switched.toLocaleString('en-US');
  const now = performance.now();
  if (now - lastBars < 400) return;
  lastBars = now;
  // the barcode's bars are live gate states: wide bar = signal high
  bars.fillStyle = '#f2ead9'; bars.fillRect(0, 0, 320, 96); bars.fillStyle = '#1a1714';
  for (let x = 0, i = 0; x < 316; i++) { const w = s[(i * 37) % s.length] ? 6 : 2; bars.fillRect(x, 0, w, 96); x += w + (s[(i * 37 + 11) % s.length] ? 4 : 2); }
});
