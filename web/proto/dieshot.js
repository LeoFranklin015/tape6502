import { startLive, chip, fmt } from './live.js';
const $ = (id) => document.getElementById(id);
const wrap = document.querySelector('.die-wrap'), cv = $('die'), g = cv.getContext('2d'), scr = $('screen');
const stat = document.createElement('canvas'), sg = stat.getContext('2d');
let L = null, ops = null, n = 0, lastSig = null;
const heat = new Float32Array(4096), prev = new Uint8Array(4096);

function layout() {
  const S = wrap.clientWidth, dpr = Math.min(devicePixelRatio || 1, 2);
  cv.width = cv.height = stat.width = stat.height = Math.round(S * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0); sg.setTransform(dpr, 0, 0, dpr, 0, 0);
  const ring = S * 0.08, core = { x: ring, y: ring, w: S - 2 * ring, h: S - 2 * ring };
  const win = { x: core.x + core.w * 0.07, y: core.y + core.h * 0.08, w: Math.round(core.w * 0.58) };
  let c = 14, cells = [];
  for (; c > 2; c -= 0.25) {
    cells = [];
    const cols = Math.floor(core.w / c), rows = Math.floor(core.h / c), m = c * 0.6;
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const x = core.x + k * c, y = core.y + r * c;
      if (x + c > win.x - m && x < win.x + win.w + m && y + c > win.y - m && y < win.y + win.w + m) continue;
      cells.push(x, y);
    }
    if (cells.length / 2 >= n) break;
  }
  L = { S, ring, core, win, c, cells };
  Object.assign(scr.style, { left: `${win.x}px`, top: `${win.y}px`, width: `${win.w}px`, height: `${win.w}px` });
  // static layers: substrate, seal ring, bond pads, routing
  sg.fillStyle = '#0d0b10'; sg.fillRect(0, 0, S, S);
  sg.fillStyle = '#16121c'; sg.fillRect(core.x - c, core.y - c, core.w + 2 * c, core.h + 2 * c);
  const tint = sg.createLinearGradient(0, 0, S, S);
  tint.addColorStop(0, 'rgba(108,79,209,.10)'); tint.addColorStop(0.5, 'rgba(47,179,166,.05)'); tint.addColorStop(1, 'rgba(201,162,39,.08)');
  sg.fillStyle = tint; sg.fillRect(core.x - c, core.y - c, core.w + 2 * c, core.h + 2 * c);
  sg.strokeStyle = 'rgba(184,115,58,.55)'; sg.lineWidth = 1;
  sg.strokeRect(ring * 0.62, ring * 0.62, S - ring * 1.24, S - ring * 1.24);
  sg.strokeRect(ring * 0.7, ring * 0.7, S - ring * 1.4, S - ring * 1.4);
  const p = ring * 0.34, step = ring * 0.78;
  for (let t = ring * 1.1; t < S - ring * 1.1 - p; t += step) for (const [x, y, tx, ty] of [[t, ring * 0.14, t + p / 2, ring * 0.62], [t, S - ring * 0.14 - p, t + p / 2, S - ring * 0.62], [ring * 0.14, t, ring * 0.62, t + p / 2], [S - ring * 0.14 - p, t, S - ring * 0.62, t + p / 2]]) {
    sg.fillStyle = 'rgba(201,162,39,.85)'; sg.fillRect(x, y, p, p);
    sg.strokeStyle = 'rgba(184,115,58,.5)'; sg.beginPath(); sg.moveTo(x + p / 2, y + p / 2); sg.lineTo(tx, ty); sg.stroke();
  }
  sg.fillStyle = 'rgba(108,79,209,.28)';
  for (let y = core.y + c * 0.84; y < core.y + core.h; y += c * 6) sg.fillRect(core.x, y, core.w, Math.max(1, c * 0.12));
  sg.strokeStyle = 'rgba(201,162,39,.7)'; sg.strokeRect(win.x - 0.5, win.y - 0.5, win.w + 1, win.w + 1);
  if (lastSig) draw(lastSig);
}

function draw(sig) {
  lastSig = sig;
  if (!L) return;
  const { S, c, cells } = L, s = c * 0.74;
  g.drawImage(stat, 0, 0, S, S);
  for (let i = 0, k = cells.length / 2; i < k; i++) {
    const x = cells[2 * i], y = cells[2 * i + 1];
    if (!ops || i >= n) { g.fillStyle = 'rgba(108,79,209,.13)'; g.fillRect(x, y, s, s); continue; }
    heat[i] = Math.max(sig[i] !== prev[i] ? 1 : 0, heat[i] * 0.84); prev[i] = sig[i];
    if (ops[i] === 1) g.fillStyle = sig[i] ? '#2fb3a6' : 'rgba(47,179,166,.3)';
    else g.fillStyle = heat[i] > 0.04 ? `rgba(201,162,39,${0.3 + 0.7 * heat[i]})` : 'rgba(184,115,58,.26)';
    g.fillRect(x, y, s, s);
  }
}

chip.then((c) => { ops = c.ops; n = ops.length; layout(); });
new ResizeObserver(layout).observe(wrap);
startLive(scr, (d) => {
  draw(d.sig);
  $('cyc').textContent = d.cycles.toLocaleString('en-US');
  $('ev').textContent = fmt(d.cycles * d.nand);
});

const CY = 60000, cut = 31337;
new IntersectionObserver(([e], o) => {
  if (!e.isIntersecting) return; o.disconnect();
  let a = 0, b = CY, r = 0;
  const tick = () => {
    $('win').style.left = `${(a / CY) * 100}%`; $('win').style.width = `${Math.max(((b - a) / CY) * 100, 0.3)}%`;
    $('lo').textContent = `cycle ${a.toLocaleString('en-US')}`; $('hi').textContent = b.toLocaleString('en-US');
    if (b - a === 1) { $('mid').textContent = `TapeOut executes cycle ${a.toLocaleString('en-US')}`; return; }
    $('mid').textContent = `round ${++r}`;
    const m = (a + b) >> 1; if (cut < m) b = m; else a = m;
    setTimeout(tick, 240);
  };
  tick();
}, { threshold: 0.4 }).observe(document.querySelector('.bisect'));
