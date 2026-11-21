// Console keyboard: tracks held keys and repeats them itself, because browsers only auto-repeat the last key pressed.
// That lets two players hold keys at once. In 2-player mode the arrows and Enter belong to player 2 and reach the
// cartridge as i/j/k/l (move), o (A) and p (B); WASD and Space stay with player 1.
export const TWO_PLAYER = new Set(['volley', 'tanks', 'fight', 'four', 'reversi']);
const P1 = { w: 'w', a: 'a', s: 's', d: 'd', ' ': ' ', f: ' ', g: 's' };
const ARROWS = { ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd' };
const P2 = { ArrowUp: 'i', ArrowLeft: 'j', ArrowDown: 'k', ArrowRight: 'l', Enter: 'o', '/': 'o', '.': 'p', Shift: 'p' };
const DELAY = 170, RATE = 45;

let twoP = (() => { try { return localStorage.getItem('tape6502.2p') === '1'; } catch { return false; } })();
const subs = new Set();
export const twoPlayer = () => twoP;
export function setTwoPlayer(on) { twoP = !!on; try { localStorage.setItem('tape6502.2p', twoP ? '1' : '0'); } catch {} subs.forEach((f) => f(twoP)); }
export const onTwoPlayer = (f) => (subs.add(f), () => subs.delete(f));

export function keyFor(e, two) {
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (two) return e.key === 'Shift' ? (e.location === 2 ? 'p' : null) : P1[key] ?? P2[key] ?? null;
  return P1[key] ?? ARROWS[key] ?? null;
}

// send(ch) gets one character per press or repeat; allow(e) can veto events (e.g. typing in a textarea).
// cart() names the inserted cartridge so 2-player keys only apply to cartridges that support them.
export function keypad({ send, allow = () => true, cart = () => '' }) {
  const held = new Map();
  let timer = 0;
  const tick = () => {
    const now = performance.now();
    for (const h of held.values()) if (now >= h.next) { h.next = now + RATE; send(h.k); }
    if (!held.size) { clearInterval(timer); timer = 0; }
  };
  const down = (e) => {
    if (!allow(e) || e.target.closest?.('input,textarea,select')) return;
    const k = keyFor(e, twoP && TWO_PLAYER.has(cart()));
    if (!k) return;
    e.preventDefault();
    if (e.repeat || held.has(e.code)) return;
    held.set(e.code, { k, next: performance.now() + DELAY });
    send(k);
    timer ||= setInterval(tick, 15);
  };
  const up = (e) => held.delete(e.code);
  const clear = () => held.clear();
  addEventListener('keydown', down);
  addEventListener('keyup', up);
  addEventListener('blur', clear);
  return { clear, stop() { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', clear); } };
}
