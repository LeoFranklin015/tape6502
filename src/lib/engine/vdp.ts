// Tape6502 display chip: draws the scene the 6502 describes in $0600-$060F (sprites, health, banners).
// It only reads memory, so scores and on-chain verification depend on the CPU alone.
export const VDP = { MODE: 0x600, SCENE: 0x601, TEXT: 0x602, ROUND: 0x603, HP: 0x604, SPR: 0x608 };
export const SIZE = 256;
type G = CanvasRenderingContext2D;
type Pt = [number, number];
const UNIT = 8, FLOOR = 232, HPMAX = 12;

const FIGHTERS = [
  { name: 'VOLT', gi: '#2fd4c8', dark: '#168078', belt: '#f5d142', band: '#ff4d6d', skin: '#f1c27d', hair: '#2b1b0e', glove: '#ff4d6d' },
  { name: 'NULL', gi: '#e2384d', dark: '#86192a', belt: '#141414', band: '#141414', skin: '#c68642', hair: '#e8e8e8', glove: '#2f2f2f' },
];

// joints in a right-facing frame, y up from the feet: hip, neck, head, lead elbow/hand, rear elbow/hand, lead knee/foot, rear knee/foot
type Joint = 'hip' | 'neck' | 'head' | 'eL' | 'hL' | 'eR' | 'hR' | 'kL' | 'fL' | 'kR' | 'fR';
type Pose = Record<Joint, Pt>;
const P = (hip: Pt, neck: Pt, head: Pt, eL: Pt, hL: Pt, eR: Pt, hR: Pt, kL: Pt, fL: Pt, kR: Pt, fR: Pt): Pose => ({ hip, neck, head, eL, hL, eR, hR, kL, fL, kR, fR });
const POSES: Record<string, Pose> = {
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

const mix = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const lerpPose = (a: Pose, b: Pose, t: number): Pose => Object.fromEntries((Object.keys(a) as Joint[]).map((k) => [k, mix(a[k], b[k], t)])) as Pose;

function seeded(n: number): () => number { let s = n >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function canvas2d(): [HTMLCanvasElement, G] {
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  return [c, c.getContext('2d')!];
}

let bg: HTMLCanvasElement | null = null;
function background(): HTMLCanvasElement {
  const [c, g] = canvas2d(), r = seeded(6502);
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
  const city = (base: number, hmin: number, hmax: number, col: string, win: number) => {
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

const STARS: [number, number, number][] = (() => { const r = seeded(42); return Array.from({ length: 50 }, (): [number, number, number] => [r() * SIZE, r() * 130, r() * 6.28]); })();
const state = { x: [0, 0], walk: [0, 0], moved: [0, 0], hp: [HPMAX, HPMAX], trail: [HPMAX, HPMAX], t: 0 };

function limb(g: G, pts: Pt[], w: number, col: string) {
  g.beginPath(); g.moveTo(...pts[0]); for (const p of pts.slice(1)) g.lineTo(...p);
  g.strokeStyle = '#0b0614'; g.lineWidth = w + 4; g.stroke();
  g.strokeStyle = col; g.lineWidth = w; g.stroke();
}
function dot(g: G, p: Pt, rad: number, col: string) { g.beginPath(); g.arc(p[0], p[1], rad + 2, 0, 7); g.fillStyle = '#0b0614'; g.fill(); g.beginPath(); g.arc(p[0], p[1], rad, 0, 7); g.fillStyle = col; g.fill(); }

function fighter(g: G, k: number, p: Pose, flash: boolean) {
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

function poseFor(k: number, pose: number, lift: number, tm: number): Pose {
  if (pose === 5) return POSES.ko;
  if (pose === 4) return POSES.hit;
  if (pose === 3) return POSES.block;
  if (pose === 1) return tm > 4 ? POSES.windup : POSES.punch;
  if (pose === 2) return tm > 6 ? POSES.chamber : POSES.kick;
  if (lift) return POSES.jump;
  if (state.moved[k] > 0) return lerpPose(POSES.walkA, POSES.walkB, (Math.sin(state.walk[k]) + 1) / 2);
  return POSES.stand;
}

function text(g: G, s: string, y: number, size: number, top = '#fff27a', bottom = '#ff7a1a') {
  g.font = `900 ${size}px Impact, 'Arial Black', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const gr = g.createLinearGradient(0, y - size / 2, 0, y + size / 2); gr.addColorStop(0, top); gr.addColorStop(1, bottom);
  g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = '#1a0612'; g.strokeText(s, 128, y);
  g.fillStyle = gr; g.fillText(s, 128, y);
}

/** Draw one frame of the display chip from console memory onto a 256x256 canvas. */
export function drawVDP(g: G, mem: Uint8Array, score = 0, over = false): void {
  if (mem[VDP.MODE] === 2) return drawBoard(g, mem, score, over);
  if (mem[VDP.MODE] === 3) return drawPlatform(g, mem, score, over);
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
  const bar = (k: number) => {
    const w = 100, x = k ? 146 : 10, y = 10, f = state.hp[k] / HPMAX, t = state.trail[k] / HPMAX;
    g.fillStyle = '#0b0614'; g.fillRect(x - 2, y - 2, w + 4, 16);
    g.fillStyle = '#3a1020'; g.fillRect(x, y, w, 12);
    g.fillStyle = '#ffffff'; k ? g.fillRect(x + w * (1 - t), y, w * t, 12) : g.fillRect(x, y, w * t, 12);
    const gr = g.createLinearGradient(0, y, 0, y + 12); gr.addColorStop(0, f > 0.3 ? '#ffe45c' : '#ff6b5c'); gr.addColorStop(1, f > 0.3 ? '#ff9a1a' : '#c41f2f');
    g.fillStyle = gr; k ? g.fillRect(x + w * (1 - f), y, w * f, 12) : g.fillRect(x, y, w * f, 12);
    g.font = "bold 10px monospace"; g.textBaseline = 'top'; g.textAlign = k ? 'right' : 'left'; g.fillStyle = '#fff';
    const two = mem[VDP.SCENE] & 1;
    g.fillText(two ? `P${k + 1} ${FIGHTERS[k].name}` : k ? `${FIGHTERS[1].name} LV${mem[VDP.ROUND]}` : FIGHTERS[0].name, k ? x + w : x, y + 17);
  };
  bar(0); bar(1);
  g.fillStyle = '#0b0614'; g.fillRect(114, 6, 28, 22); g.strokeStyle = '#ffe45c'; g.lineWidth = 1; g.strokeRect(114.5, 6.5, 27, 21);
  g.font = 'bold 13px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe45c'; g.fillText(`R${mem[VDP.ROUND]}`, 128, 18);
  g.font = 'bold 9px monospace'; g.fillStyle = '#ffd1ec'; g.fillText(mem[VDP.SCENE] & 1 ? '2 PLAYERS' : `SCORE ${score}`, 128, 36);
  const banner = over ? 'GAME OVER' : ['', `ROUND ${mem[VDP.ROUND]}`, 'FIGHT!', 'K.O.'][mem[VDP.TEXT]] || '';
  if (banner) { const size = banner === 'K.O.' ? 60 : 40; if (banner === 'GAME OVER') text(g, banner, 98, size, '#ffffff', '#ff4d6d'); else text(g, banner, 98, size); }
}

// Board mode (MODE 2): the 6502 keeps a board at $0610 (8 cells per row) and the game state below; the chip draws it.
export const BOARD = { GAME: 0x601, CUR: 0x602, TURN: 0x603, STAT: 0x604, TWO: 0x605, TALLY: 0x606, LAST: 0x608, LEVEL: 0x609, WIN: 0x60a, CELLS: 0x610 };
const DISC: ([string, string] | null)[] = [null, ['#ff6b81', '#c2183a'], ['#ffe066', '#d99a00']];
const bstate = { cells: new Uint8Array(64), drop: -1, t0: 0, flips: new Map<number, number>() };

function disc(g: G, x: number, y: number, r: number, who: number, alpha = 1) {
  const colors = DISC[who];
  if (!colors) return;
  const [hi, lo] = colors;
  g.globalAlpha = alpha;
  const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  gr.addColorStop(0, hi); gr.addColorStop(1, lo);
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, r * 0.68, 0, 7); g.stroke();
  g.globalAlpha = 1;
}

function label(g: G, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center') {
  g.font = `800 ${size}px 'Archivo', 'Arial Black', sans-serif`; g.textAlign = align; g.textBaseline = 'middle';
  g.fillStyle = color; g.fillText(s, x, y);
}

function drawBoard(g: G, mem: Uint8Array, score: number, over: boolean): void {
  const t = ++state.t, game = mem[BOARD.GAME], stat = mem[BOARD.STAT], two = mem[BOARD.TWO], turn = mem[BOARD.TURN];
  const four = game === 0, cols = four ? 7 : 8, rows = four ? 6 : 8, cell = four ? 28 : 24;
  const bw = cols * cell, bh = rows * cell, ox = (256 - bw) / 2, oy = four ? 68 : 44;
  const bgr = g.createLinearGradient(0, 0, 0, 256); bgr.addColorStop(0, '#16112a'); bgr.addColorStop(1, '#0a0814');
  g.fillStyle = bgr; g.fillRect(0, 0, 256, 256);
  const name = four ? 'GATE FOUR' : 'GATE REVERSI', p2 = two ? 'P2' : 'CHIP';
  if (stat === 4) {
    text(g, name, 70, 30);
    ['1 PLAYER  VS CHIP', '2 PLAYERS'].forEach((s, i) => {
      const y = 128 + i * 32, on = i === two;
      g.fillStyle = on ? '#ffe066' : 'rgba(255,255,255,0.08)'; g.fillRect(48, y - 12, 160, 24);
      label(g, s, 128, y + 1, 12, on ? '#16112a' : '#d8d2ea');
    });
    if (t % 60 < 40) label(g, 'W/S CHOOSE   SPACE START', 128, 214, 10, '#a99fc7');
    return;
  }
  // scoreline
  const tally = [mem[BOARD.TALLY], mem[BOARD.TALLY + 1]];
  disc(g, 22, 22, 9, 1); label(g, 'P1', 38, 22, 11, '#fff', 'left'); label(g, String(tally[0]), 70, 22, 16, '#fff', 'left');
  disc(g, 234, 22, 9, 2); label(g, p2, 218, 22, 11, '#fff', 'right'); label(g, String(tally[1]), 186, 22, 16, '#fff', 'right');
  label(g, two ? (four ? 'FIRST TO 3' : `BEST OF 3  ${mem[0x60c]}-${mem[0x60d]}`) : `SCORE ${score}`, 128, 16, 9, '#a99fc7');
  if (!two) label(g, `LEVEL ${mem[BOARD.LEVEL] + 1}`, 128, 29, 9, '#a99fc7');
  // board
  const cells = mem.subarray(BOARD.CELLS, BOARD.CELLS + 64);
  const last = mem[BOARD.LAST];
  for (let i = 0; i < 64; i++) {
    const v = cells[i], was = bstate.cells[i];
    if (v !== was && (v === 1 || v === 2)) {
      if (four && was === 0) { bstate.drop = i; bstate.t0 = t; } else if (!four && was && was !== 3) bstate.flips.set(i, t);
    }
  }
  bstate.cells.set(cells);
  if (four) {
    g.fillStyle = '#2346c8'; g.beginPath(); g.roundRect(ox - 8, oy - 8, bw + 16, bh + 16, 12); g.fill();
    g.fillStyle = '#18309a'; g.fillRect(ox - 8, oy + bh + 4, bw + 16, 6);
  } else {
    g.fillStyle = '#0f6b4a'; g.beginPath(); g.roundRect(ox - 6, oy - 6, bw + 12, bh + 12, 8); g.fill();
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * 8 + c, v = cells[i], x = ox + c * cell + cell / 2, y = oy + r * cell + cell / 2;
    if (four) {
      g.fillStyle = '#0c0a1c'; g.beginPath(); g.arc(x, y, cell * 0.38, 0, 7); g.fill();
      if (v === 1 || v === 2) {
        let yy = y;
        if (i === bstate.drop) { const k = Math.min(1, (t - bstate.t0) / 8); yy = oy - cell + (y - oy + cell) * k * k; }
        disc(g, x, yy, cell * 0.38, v);
      }
    } else {
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.strokeRect(ox + c * cell + 0.5, oy + r * cell + 0.5, cell - 1, cell - 1);
      if (v === 1 || v === 2) {
        const f = bstate.flips.get(i), k = f ? Math.min(1, (t - f) / 8) : 1;
        g.save(); g.translate(x, y); g.scale(Math.abs(Math.cos((1 - k) * Math.PI)) || 0.05, 1);
        disc(g, 0, 0, cell * 0.4, k < 0.5 ? 3 - v : v); g.restore();
      } else if (v === 3 && !over) { g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
    }
    if (i === last && (v === 1 || v === 2)) { g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill(); }
  }
  // the winning four
  if (four && mem[BOARD.WIN] !== 0xff && (stat === 1 || stat === 2) && t % 30 < 20) {
    const a = mem[BOARD.WIN], s = mem[BOARD.WIN + 1];
    for (let k = 0; k < 4; k++) { const i = a + s * k, x = ox + (i % 8) * cell + cell / 2, y = oy + (i >> 3) * cell + cell / 2;
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, cell * 0.42, 0, 7); g.stroke(); }
  }
  // cursor
  const human = two || turn === 1, cur = mem[BOARD.CUR];
  if (stat === 0) {
    if (four) disc(g, ox + cur * cell + cell / 2, oy - cell / 2 - 12 + Math.sin(t / 6) * 2, cell * 0.34, turn, human ? 1 : 0.45);
    else if (human) { g.strokeStyle = DISC[turn]?.[0] ?? '#fff'; g.lineWidth = 2.5; g.strokeRect(ox + (cur % 8) * cell + 1.5, oy + (cur >> 3) * cell + 1.5, cell - 3, cell - 3); }
  }
  // status line
  const who = (n: number) => (n === 1 ? 'P1' : p2);
  const msg = over ? 'GAME OVER' : stat === 3 ? 'DRAW' : stat === 1 || stat === 2 ? `${who(stat)} WINS` : human ? `${who(turn)} TO MOVE` : 'CHIP THINKING';
  label(g, msg, 128, 249, 11, stat ? '#ffe066' : '#d8d2ea');
  if (over && t % 60 < 40) label(g, 'SPACE: MENU', 128, four ? 40 : 30, 9, '#fff');
}

// Platform mode (MODE 3): Gate Climber. The 6502 keeps the player, drums and level state in $0600-$0617 on a
// 32-wide grid with 5 floors; the chip draws girders, ladders, the Gatekeeper and Bit from the fixed layout.
export const PLAT = { LEVEL: 0x601, LIVES: 0x602, PST: 0x603, PX: 0x604, PF: 0x605, PSUB: 0x606, BOSS: 0x607, BX: 0x608, BF: 0x60c, BONUS: 0x610, STAT: 0x611, WALK: 0x612, FACE: 0x613, BD: 0x614 };
const FY = [240, 192, 144, 96, 48], LADDERS = [24, 7, 26, 12], SPAN: [number, number][] = [[1, 30], [1, 30], [1, 30], [1, 30], [10, 20]];
let platBg: HTMLCanvasElement | null = null;
function platformBackground(): HTMLCanvasElement {
  const [c, g] = canvas2d(), r = seeded(1981);
  // a circuit board: traces for floors, vias, faint routing in the background
  g.fillStyle = '#0a1a17'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(70,160,130,0.16)'; g.lineWidth = 2;
  for (let i = 0; i < 14; i++) { const x = r() * 256, y = r() * 256, l = 20 + r() * 60; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y); g.lineTo(x + l + 10, y + 10); g.stroke(); }
  for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(217,164,65,0.25)'; g.beginPath(); g.arc(r() * 256, r() * 256, 1.5, 0, 7); g.fill(); }
  for (const [f, [a, b]] of SPAN.entries()) {
    const y = FY[f], x0 = a * 8, x1 = (b + 1) * 8;
    g.fillStyle = '#1f6f5c'; g.fillRect(x0, y, x1 - x0, 7);
    g.fillStyle = '#d9a441'; g.fillRect(x0, y, x1 - x0, 2);
    g.fillStyle = '#0a1a17'; for (let x = x0 + 6; x < x1 - 2; x += 16) { g.beginPath(); g.arc(x, y + 4.5, 1.5, 0, 7); g.fill(); }
  }
  LADDERS.forEach((lx, f) => {
    const x = lx * 8 + 4, top = FY[f + 1] + 7, bot = FY[f];
    g.strokeStyle = '#9fb8b0'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x - 5, top); g.lineTo(x - 5, bot); g.moveTo(x + 5, top); g.lineTo(x + 5, bot); g.stroke();
    g.lineWidth = 1.5; for (let y = top + 4; y < bot; y += 6) { g.beginPath(); g.moveTo(x - 5, y); g.lineTo(x + 5, y); g.stroke(); }
  });
  return c;
}

function climberSprite(g: G, x: number, y: number, mem: Uint8Array, t: number) {
  // Probe: a small test robot with a visor and an antenna
  const st = mem[PLAT.PST], face = mem[PLAT.FACE] ? -1 : 1, step = (mem[PLAT.WALK] >> 1) & 1;
  g.save(); g.translate(x, y);
  if (st === 3) { g.rotate(Math.PI / 2 * face); g.globalAlpha = t % 8 < 4 ? 1 : 0.5; }
  if (st === 1) {
    g.fillStyle = '#e7ecef'; g.fillRect(-5, -18, 10, 12);
    g.fillStyle = '#7d8a93'; g.fillRect(-4, -6, 3, 6); g.fillRect(1, -6, 3, 6);
    g.fillRect(step ? -8 : 5, -19, 3, 6); g.fillRect(step ? 5 : -8, -15, 3, 6);
  } else {
    g.scale(face, 1);
    g.fillStyle = '#7d8a93';
    if (st === 2) { g.fillRect(-4, -6, 3, 4); g.fillRect(1, -7, 4, 3); }
    else if (step) { g.fillRect(-5, -6, 3, 6); g.fillRect(2, -6, 3, 6); }
    else { g.fillRect(-2, -6, 3, 6); g.fillRect(0, -6, 3, 6); }
    g.fillStyle = '#e7ecef'; g.fillRect(-5, -18, 10, 12);
    g.fillStyle = '#16302b'; g.fillRect(-1, -16, 6, 4);
    g.fillStyle = '#4ff0c8'; g.fillRect(2, -15, 2, 2);
    g.fillStyle = '#7d8a93'; g.fillRect(5, st === 2 ? -15 : -11, 3, 2);
  }
  g.strokeStyle = '#7d8a93'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -18); g.lineTo(0, -22); g.stroke();
  g.fillStyle = '#4ff0c8'; g.fillRect(-1, -24, 2, 2);
  g.restore();
}

function drawPlatform(g: G, mem: Uint8Array, score: number, over: boolean): void {
  const t = ++state.t;
  platBg ||= platformBackground();
  g.drawImage(platBg, 0, 0);
  // Bit, a signal beacon on the top trace
  const bx = 120, by = FY[4], hop = mem[PLAT.STAT] === 1 ? Math.abs(Math.sin(t / 4)) * 6 : 0;
  g.fillStyle = '#ffe066'; g.fillRect(bx - 5, by - 12 - hop, 10, 12);
  g.fillStyle = '#1b1720'; g.font = 'bold 9px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1', bx, by - 5.5 - hop);
  if (!mem[PLAT.STAT]) { g.strokeStyle = `rgba(255,224,102,${0.8 - (t % 30) / 40})`; g.lineWidth = 1; g.beginPath(); g.arc(bx, by - 6, 8 + (t % 30) / 3, -2.4, -0.7); g.stroke(); }
  // the Gatekeeper: a NAND gate on legs that pushes discs out of its output
  const throwing = mem[PLAT.BOSS] > 0, gy = FY[3];
  g.fillStyle = '#3b4650'; for (let k = 0; k < 3; k++) { g.fillRect(2, gy - 8 - k * 8, 14, 6); g.fillStyle = '#9fb8b0'; for (let p = 0; p < 4; p++) g.fillRect(4 + p * 3, gy - 2 - k * 8, 1, 1); g.fillStyle = '#3b4650'; }
  g.save(); g.translate(34, gy);
  g.fillStyle = '#5a6670'; g.fillRect(-9, -8, 3, 8); g.fillRect(-2, -8, 3, 8);
  g.fillStyle = '#c9d3d8'; g.beginPath(); g.moveTo(-14, -34); g.lineTo(-2, -34); g.arc(-2, -21, 13, -Math.PI / 2, Math.PI / 2); g.lineTo(-14, -8); g.closePath(); g.fill();
  g.strokeStyle = '#c9d3d8'; g.lineWidth = 2; g.beginPath(); g.arc(15, -21, 3, 0, 7); g.stroke();
  g.fillStyle = throwing ? '#ff6b4a' : '#4ff0c8'; g.fillRect(-9, -25, 8, 3);
  g.fillStyle = '#1b1720'; g.font = 'bold 6px monospace'; g.textAlign = 'center'; g.fillText('NAND', -6, -15);
  g.restore();
  // discs pushed down the traces
  for (let k = 0; k < 4; k++) {
    const x0 = mem[PLAT.BX + k]; if (x0 === 0xff) continue;
    const f = mem[PLAT.BF + k], d = mem[PLAT.BD + k], x = x0 * 8 + 4, y = FY[f] - 6 + (d ? (6 - d) * 8 : 0);
    g.save(); g.translate(x, y); g.rotate((f & 1 ? 1 : -1) * x0 * 0.9);
    g.fillStyle = '#ff6b4a'; g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(6 * Math.cos(i * Math.PI / 3), 6 * Math.sin(i * Math.PI / 3)); g.closePath(); g.fill();
    g.fillStyle = '#0a1a17'; g.beginPath(); g.arc(0, 0, 2.2, 0, 7); g.fill();
    g.restore();
  }
  // the player
  const st = mem[PLAT.PST], sub = mem[PLAT.PSUB];
  climberSprite(g, mem[PLAT.PX] * 8 + 4, FY[mem[PLAT.PF]] - (st === 1 ? sub * 8 : st === 2 ? sub * 5 : 0), mem, t);
  // HUD
  g.font = "bold 9px monospace"; g.textBaseline = 'top'; g.textAlign = 'left'; g.fillStyle = '#a99fc7'; g.fillText('SCORE', 6, 5);
  g.fillStyle = '#fff'; g.font = "bold 11px monospace"; g.fillText(String(score).padStart(5, '0'), 6, 15);
  for (let k = 0; k < mem[PLAT.LIVES]; k++) { g.fillStyle = '#e7ecef'; g.fillRect(6 + k * 9, 30, 6, 6); }
  g.strokeStyle = '#5ce1e6'; g.lineWidth = 1; g.strokeRect(206.5, 4.5, 44, 26);
  g.font = "bold 8px monospace"; g.textAlign = 'center'; g.fillStyle = '#5ce1e6'; g.fillText(`BONUS  L${mem[PLAT.LEVEL] + 1}`, 228, 7);
  g.font = "bold 11px monospace"; g.fillStyle = '#fff'; g.fillText(String(mem[PLAT.BONUS] * 10), 228, 17);
  const banner = over ? 'GAME OVER' : mem[PLAT.STAT] === 1 ? 'LINKED!' : '';
  if (banner) { if (over) text(g, banner, 150, 30, '#ffffff', '#ff4d6d'); else text(g, banner, 150, 30); }
}
