// Tape6502 display chip: draws the scene the 6502 describes in $0600-$060F (sprites, health, banners).
// It only reads memory, so scores and on-chain verification depend on the CPU alone.
export const VDP = { MODE: 0x600, SCENE: 0x601, TEXT: 0x602, ROUND: 0x603, HP: 0x604, SPR: 0x608 };
export const SIZE = 256;
const UNIT = 8, FLOOR = 232, HPMAX = 12;

const FIGHTERS = [
  { name: 'VOLT', gi: '#2fd4c8', dark: '#168078', belt: '#f5d142', band: '#ff4d6d', skin: '#f1c27d', hair: '#2b1b0e', glove: '#ff4d6d' },
  { name: 'NULL', gi: '#e2384d', dark: '#86192a', belt: '#141414', band: '#141414', skin: '#c68642', hair: '#e8e8e8', glove: '#2f2f2f' },
];

// joints in a right-facing frame, y up from the feet: hip, neck, head, lead elbow/hand, rear elbow/hand, lead knee/foot, rear knee/foot
const P = (hip, neck, head, eL, hL, eR, hR, kL, fL, kR, fR) => ({ hip, neck, head, eL, hL, eR, hR, kL, fL, kR, fR });
const POSES = {
  stand: P([0, 50], [4, 86], [6, 98], [17, 72], [24, 86], [-3, 70], [10, 80], [12, 26], [17, 0], [-8, 26], [-15, 0]),
  walkA: P([0, 50], [5, 86], [7, 98], [17, 72], [24, 86], [-3, 70], [10, 80], [16, 26], [24, 0], [-4, 26], [-6, 0]),
  walkB: P([0, 50], [5, 86], [7, 98], [17, 72], [24, 86], [-3, 70], [10, 80], [6, 26], [5, 0], [-12, 26], [-22, 0]),
  windup: P([-2, 50], [0, 86], [1, 98], [10, 70], [14, 82], [-6, 70], [6, 80], [12, 26], [17, 0], [-8, 26], [-15, 0]),
  punch: P([2, 50], [9, 85], [12, 96], [26, 83], [44, 85], [-1, 70], [10, 80], [14, 26], [20, 0], [-8, 26], [-17, 0]),
  chamber: P([-2, 50], [-2, 86], [-2, 98], [10, 74], [18, 86], [-10, 72], [2, 82], [18, 50], [8, 30], [-4, 26], [-6, 0]),
  kick: P([-4, 50], [-10, 84], [-13, 95], [2, 74], [12, 84], [-16, 70], [-6, 78], [20, 54], [48, 62], [-4, 26], [-8, 0]),
  block: P([0, 47], [3, 82], [3, 94], [16, 80], [13, 98], [8, 72], [15, 92], [12, 24], [17, 0], [-8, 24], [-15, 0]),
  hit: P([-2, 49], [-11, 82], [-16, 92], [-6, 66], [-20, 76], [-14, 72], [-24, 88], [10, 26], [16, 0], [-9, 26], [-18, 0]),
  ko: P([-22, 9], [-54, 11], [-66, 12], [-40, 22], [-30, 4], [-50, 4], [-62, 3], [2, 14], [20, 3], [-4, 6], [12, 2]),
  jump: P([0, 50], [4, 86], [6, 98], [17, 74], [24, 88], [-3, 72], [10, 82], [16, 40], [6, 22], [-2, 38], [-14, 24]),
};

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const lerpPose = (a, b, t) => Object.fromEntries(Object.keys(a).map((k) => [k, mix(a[k], b[k], t)]));

function seeded(n) { let s = n >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

let bg = null;
function background() {
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const g = c.getContext('2d'), r = seeded(6502);
  let gr = g.createLinearGradient(0, 0, 0, 200);
  gr.addColorStop(0, '#07041f'); gr.addColorStop(0.55, '#2a0c4e'); gr.addColorStop(1, '#b8326a');
  g.fillStyle = gr; g.fillRect(0, 0, SIZE, 200);
  // moon with a NAND gate on it
  const mx = 190, my = 70;
  gr = g.createRadialGradient(mx, my, 20, mx, my, 70); gr.addColorStop(0, 'rgba(255,220,150,0.35)'); gr.addColorStop(1, 'rgba(255,220,150,0)');
  g.fillStyle = gr; g.fillRect(100, 0, 156, 160);
  g.fillStyle = '#ffe7a6'; g.beginPath(); g.arc(mx, my, 30, 0, 7); g.fill();
  g.strokeStyle = '#7a2e5c'; g.lineWidth = 3; g.lineCap = 'round';
  g.beginPath(); g.moveTo(mx - 12, my - 12); g.lineTo(mx - 2, my - 12); g.arc(mx - 2, my, 12, -Math.PI / 2, Math.PI / 2); g.lineTo(mx - 12, my + 12); g.closePath(); g.stroke();
  g.beginPath(); g.arc(mx + 14, my, 3, 0, 7); g.stroke();
  g.beginPath(); g.moveTo(mx - 22, my - 6); g.lineTo(mx - 12, my - 6); g.moveTo(mx - 22, my + 6); g.lineTo(mx - 12, my + 6); g.moveTo(mx + 17, my); g.lineTo(mx + 24, my); g.stroke();
  // skylines
  const city = (base, hmin, hmax, col, win) => {
    for (let x = -4; x < SIZE;) {
      const w = 10 + r() * 22, h = hmin + r() * (hmax - hmin);
      g.fillStyle = col; g.fillRect(x, base - h, w, h + 2);
      if (r() < 0.3) g.fillRect(x + w / 2 - 1, base - h - 8, 2, 8);
      for (let wy = base - h + 5; wy < base - 4; wy += 7) for (let wx = x + 3; wx < x + w - 3; wx += 5) if (r() < win) { g.fillStyle = r() < 0.8 ? '#ffd56a' : '#6af0ff'; g.fillRect(wx, wy, 2, 3); }
      x += w + r() * 3;
    }
  };
  city(190, 20, 60, '#24104a', 0.12);
  city(198, 30, 95, '#130828', 0.22);
  // neon billboard
  g.fillStyle = '#0a0418'; g.fillRect(18, 104, 76, 22);
  g.shadowColor = '#ff3ea5'; g.shadowBlur = 8; g.strokeStyle = '#ff3ea5'; g.lineWidth = 1.5; g.strokeRect(19.5, 105.5, 73, 19);
  g.fillStyle = '#ffd1ec'; g.font = 'bold 12px monospace'; g.textAlign = 'center'; g.fillText('TAPE6502', 56, 120); g.shadowBlur = 0;
  // crowd behind a rail
  for (let x = -6; x < SIZE; x += 7 + r() * 4) { const h = 8 + r() * 6; g.fillStyle = r() < 0.5 ? '#1b0b30' : '#22103a'; g.beginPath(); g.arc(x, 200 - h, 4, 0, 7); g.fill(); g.fillRect(x - 5, 200 - h + 3, 10, h); }
  g.fillStyle = '#3d1d63'; g.fillRect(0, 198, SIZE, 4);
  // arena floor
  gr = g.createLinearGradient(0, 202, 0, SIZE); gr.addColorStop(0, '#3a2350'); gr.addColorStop(1, '#120a1c');
  g.fillStyle = gr; g.fillRect(0, 202, SIZE, SIZE - 202);
  g.strokeStyle = 'rgba(255,120,200,0.18)'; g.lineWidth = 1;
  for (let i = -8; i <= 8; i++) { g.beginPath(); g.moveTo(128 + i * 6, 202); g.lineTo(128 + i * 40, SIZE); g.stroke(); }
  for (const y of [210, 222, 238]) { g.beginPath(); g.moveTo(0, y); g.lineTo(SIZE, y); g.stroke(); }
  g.strokeStyle = 'rgba(110,240,255,0.35)'; g.lineWidth = 2; g.beginPath(); g.ellipse(128, 236, 70, 9, 0, 0, 7); g.stroke();
  return c;
}

const STARS = (() => { const r = seeded(42); return Array.from({ length: 50 }, () => [r() * SIZE, r() * 130, r() * 6.28]); })();
const state = { x: [0, 0], walk: [0, 0], moved: [0, 0], hp: [HPMAX, HPMAX], trail: [HPMAX, HPMAX], t: 0 };

function limb(g, pts, w, col) {
  g.beginPath(); g.moveTo(...pts[0]); for (const p of pts.slice(1)) g.lineTo(...p);
  g.strokeStyle = '#0b0614'; g.lineWidth = w + 4; g.stroke();
  g.strokeStyle = col; g.lineWidth = w; g.stroke();
}
function dot(g, p, rad, col) { g.beginPath(); g.arc(p[0], p[1], rad + 2, 0, 7); g.fillStyle = '#0b0614'; g.fill(); g.beginPath(); g.arc(p[0], p[1], rad, 0, 7); g.fillStyle = col; g.fill(); }

function fighter(g, k, p, flash) {
  const c = FIGHTERS[k];
  const sk = flash ? '#ffffff' : c.skin, gi = flash ? '#ffffff' : c.gi, dk = flash ? '#dddddd' : c.dark;
  limb(g, [p.hip, p.kR, p.fR], 9, dk);
  limb(g, [p.neck, p.eR, p.hR], 7, dk); dot(g, p.hR, 5, c.glove);
  limb(g, [p.hip, p.neck], 17, gi);
  const bx = mix(p.hip, p.neck, 0.12); limb(g, [[bx[0] - 7, bx[1]], [bx[0] + 7, bx[1]]], 3, c.belt);
  limb(g, [p.hip, p.kL, p.fL], 9, gi); dot(g, p.fL, 4, sk);
  dot(g, p.head, 9, sk);
  g.beginPath(); g.arc(p.head[0] - 1, p.head[1] + 2, 9, 0.2, Math.PI - 0.2); g.fillStyle = c.hair; g.fill();
  limb(g, [[p.head[0] - 9, p.head[1] + 3], [p.head[0] + 9, p.head[1] + 3]], 3, c.band);
  limb(g, [[p.head[0] - 9, p.head[1] + 3], [p.head[0] - 16, p.head[1] - 1 + Math.sin(state.t / 6) * 2]], 2, c.band);
  limb(g, [p.neck, p.eL, p.hL], 7, gi); dot(g, p.hL, 6, c.glove);
}

function poseFor(k, pose, lift, tm) {
  if (pose === 5) return POSES.ko;
  if (pose === 4) return POSES.hit;
  if (pose === 3) return POSES.block;
  if (pose === 1) return tm > 4 ? POSES.windup : POSES.punch;
  if (pose === 2) return tm > 6 ? POSES.chamber : POSES.kick;
  if (lift) return POSES.jump;
  if (state.moved[k] > 0) return lerpPose(POSES.walkA, POSES.walkB, (Math.sin(state.walk[k]) + 1) / 2);
  return POSES.stand;
}

function text(g, s, y, size, top = '#fff27a', bottom = '#ff7a1a') {
  g.font = `900 ${size}px Impact, 'Arial Black', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const gr = g.createLinearGradient(0, y - size / 2, 0, y + size / 2); gr.addColorStop(0, top); gr.addColorStop(1, bottom);
  g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = '#1a0612'; g.strokeText(s, 128, y);
  g.fillStyle = gr; g.fillText(s, 128, y);
}

export function drawVDP(g, mem, score = 0, over = false) {
  bg ||= background();
  state.t++;
  const spr = [0, 1].map((k) => { const o = VDP.SPR + 4 * k; return { pose: mem[o], x: mem[o + 1], lift: mem[o + 2], tm: mem[o + 3] }; });
  spr.forEach((s, k) => {
    if (s.x !== state.x[k]) { state.moved[k] = 10; state.walk[k] += 1.4; state.x[k] = s.x; } else if (state.moved[k] > 0) { state.moved[k]--; state.walk[k] += 0.35; }
    const hp = Math.min(mem[VDP.HP + k], HPMAX);
    if (hp > state.hp[k]) state.trail[k] = hp;
    state.hp[k] = hp; state.trail[k] = Math.max(hp, state.trail[k] - 0.06);
  });
  const shake = spr.some((s) => s.pose === 4 && s.tm >= 4) ? 3 : 0;
  g.save();
  if (shake) g.translate((state.t % 2 ? 1 : -1) * shake, (state.t % 3 - 1) * shake);
  g.drawImage(bg, 0, 0);
  for (const [x, y, ph] of STARS) { g.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(ph + state.t / 25)); g.fillStyle = '#fff'; g.fillRect(x, y, 1.5, 1.5); }
  g.globalAlpha = 1;
  const cx = [spr[0].x * UNIT + 28, spr[1].x * UNIT + 20];
  spr.forEach((s, k) => { const lift = s.lift * 16; g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.ellipse(cx[k] + (s.pose === 5 ? (k ? 30 : -30) : 0), FLOOR + 2, (s.pose === 5 ? 44 : 22) * (1 - lift / 160), 5, 0, 0, 7); g.fill(); });
  const order = spr[0].pose === 1 || spr[0].pose === 2 ? [1, 0] : [0, 1];
  for (const k of order) {
    const s = spr[k];
    g.save(); g.translate(cx[k], FLOOR - s.lift * 16); g.scale(k ? -1 : 1, -1);
    fighter(g, k, poseFor(k, s.pose, s.lift, s.tm), s.pose === 4 && s.tm >= 4 && state.t % 4 < 2);
    g.restore();
  }
  spr.forEach((s, k) => {
    if (s.pose !== 4 || s.tm < 3) return;
    const x = cx[k] + (k ? -12 : 12), y = FLOOR - s.lift * 16 - 76, r = 6 + (5 - s.tm) * 5;
    g.save(); g.translate(x, y); g.rotate(state.t / 5);
    g.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, rr = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    g.closePath(); g.fillStyle = '#fff6a8'; g.fill(); g.strokeStyle = '#ff7a1a'; g.lineWidth = 2; g.stroke(); g.restore();
  });
  g.restore();
  // HUD
  const bar = (k) => {
    const w = 100, x = k ? 146 : 10, y = 10, f = state.hp[k] / HPMAX, t = state.trail[k] / HPMAX;
    g.fillStyle = '#0b0614'; g.fillRect(x - 2, y - 2, w + 4, 16);
    g.fillStyle = '#3a1020'; g.fillRect(x, y, w, 12);
    g.fillStyle = '#ffffff'; k ? g.fillRect(x + w * (1 - t), y, w * t, 12) : g.fillRect(x, y, w * t, 12);
    const gr = g.createLinearGradient(0, y, 0, y + 12); gr.addColorStop(0, f > 0.3 ? '#ffe45c' : '#ff6b5c'); gr.addColorStop(1, f > 0.3 ? '#ff9a1a' : '#c41f2f');
    g.fillStyle = gr; k ? g.fillRect(x + w * (1 - f), y, w * f, 12) : g.fillRect(x, y, w * f, 12);
    g.font = "bold 10px monospace"; g.textBaseline = 'top'; g.textAlign = k ? 'right' : 'left'; g.fillStyle = '#fff';
    g.fillText(k ? `${FIGHTERS[1].name} LV${mem[VDP.ROUND]}` : FIGHTERS[0].name, k ? x + w : x, y + 17);
  };
  bar(0); bar(1);
  g.fillStyle = '#0b0614'; g.fillRect(114, 6, 28, 22); g.strokeStyle = '#ffe45c'; g.lineWidth = 1; g.strokeRect(114.5, 6.5, 27, 21);
  g.font = 'bold 13px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe45c'; g.fillText(`R${mem[VDP.ROUND]}`, 128, 18);
  g.font = 'bold 9px monospace'; g.fillStyle = '#ffd1ec'; g.fillText(`SCORE ${score}`, 128, 36);
  const banner = over ? 'GAME OVER' : ['', `ROUND ${mem[VDP.ROUND]}`, 'FIGHT!', 'K.O.'][mem[VDP.TEXT]] || '';
  if (banner) text(g, banner, 98, banner === 'K.O.' ? 60 : 40, ...(banner === 'GAME OVER' ? ['#ffffff', '#ff4d6d'] : []));
}
