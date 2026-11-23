// Cartridge Studio: edit 6502 source, assemble it in the browser (asm.js) and run it on the gate-level console.
import './chrome.js';
import { t } from './i18n.js';
import { Console } from './console.js';
import { assemble } from './asm.js';
import { drawVDP, VDP, SIZE } from './vdp.js';
import { keypad } from './input.js';
import { connectWallet } from './wallet.js';
import { ethers } from '../vendor/ethers.min.js';

const PALETTE = ['#000000','#ffffff','#e04848','#70e0e0','#c040c0','#40b040','#3030c0','#e0e040','#d08030','#805000','#ff7070','#505050','#808080','#9cff8c','#7070ff','#b0b0b0'];
const $ = (id) => document.getElementById(id);
const src = $('src'), gutter = $('gutter'), status = $('status');
const CLOCK_KHZ = 150;
const chipP = Promise.all([fetch('assets/cpu.tape.json').then((r) => r.json()), fetch('assets/games/console.inc').then((r) => r.text())]);
const ctx = $('screen').getContext('2d'), img = ctx.createImageData(32, 32);
const rgb = PALETTE.map((h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16)));
$('pal').innerHTML = PALETTE.map((c, i) => `<span style="background:${c}" title="colour ${i}">${i}</span>`).join('');
let chip = null, inc = null, machine = null, bytes = null, running = false, lastTick = 0, last = performance.now(), lastCycles = 0;

const lines = () => { const n = src.value.split('\n').length; gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n'); };
src.addEventListener('input', () => { lines(); localStorage.setItem('tape6502.studio', src.value); });
src.addEventListener('scroll', () => { gutter.scrollTop = src.scrollTop; });
src.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') { e.preventDefault(); src.setRangeText('        ', src.selectionStart, src.selectionEnd, 'end'); src.dispatchEvent(new Event('input')); }
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (chip) build(); }
});
async function loadExample(name) {
  src.value = await fetch(`assets/games/${name}.s`).then((r) => r.text()); lines();
  localStorage.setItem('tape6502.studio', src.value); status.innerHTML = '';
}
$('starter').addEventListener('click', () => { if (src.value === localStorage.getItem('tape6502.studio') && !confirm(t('Replace your code with the starter template?', '用入门模板替换你的代码？'))) return; loadExample('template'); });
$('open').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  if (/\.bin$/i.test(f.name)) {
    const b = new Uint8Array(await f.arrayBuffer());
    localStorage.setItem('tape6502.local', JSON.stringify({ name: f.name.replace(/\.bin$/i, ''), hex: Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('') }));
    location.href = 'play.html?cart=local'; return;
  }
  src.value = await f.text(); lines(); localStorage.setItem('tape6502.studio', src.value); status.innerHTML = '';
  if (chip) build();
});
// AI agent link: the wallet signs once to get a personal MCP URL; cartridges the agent publishes wait here for the
// developer's own signature.
const chainP = fetch('assets/chain.json').then((r) => r.json()).then((c) => Object.assign(c, { fork: /fork/i.test(c.network || '') })).catch(() => ({}));
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
let wallet = null, link = JSON.parse(localStorage.getItem('tape6502.mcp') || 'null'), drafts = [], poll = 0;
const note = {};
async function getWallet() {
  const chain = await chainP;
  if (!chain.store) throw new Error(t('This copy of the site has no chain connection, so wallets are off here.', '此站点副本未连接链，钱包不可用。'));
  return (wallet ||= await connectWallet(chain));
}
function showLink() {
  $('linked').hidden = !link;
  $('link').textContent = link ? t('Change wallet', '更换钱包') : t('Connect wallet', '连接钱包');
  $('link').className = `btn ${link ? 'btn-2' : 'btn-1'} btn-s`;
  if (!link) return;
  $('mcpUrl').value = link.url;
  $('who').textContent = t(`Linked to ${link.address.slice(0, 6)}…${link.address.slice(-4)}. Keep this link private: anyone with it can send cartridges to your Studio.`, `已关联 ${link.address.slice(0, 6)}…${link.address.slice(-4)}。请勿公开此链接：持有者可以向你的 Studio 发送卡带。`);
  $('toCursor').href = `cursor://anysphere.cursor-deeplink/mcp/install?name=tape6502&config=${btoa(JSON.stringify({ url: link.url }))}`;
  $('toVscode').href = `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: 'tape6502', type: 'http', url: link.url }))}`;
  clearInterval(poll); poll = setInterval(() => { if (!document.hidden) loadDrafts(); }, 4000); loadDrafts();
}
async function loadDrafts() {
  const r = await fetch(`mcp/drafts/${link.key}`).catch(() => null);
  if (r?.status === 404) { link = null; localStorage.removeItem('tape6502.mcp'); return showLink(); }
  if (!r?.ok) return;
  const next = (await r.json()).drafts;
  if (JSON.stringify(next.map((d) => d.id)) !== JSON.stringify(drafts.map((d) => d.id)) || !drafts.length) { drafts = next; renderDrafts(); }
}
function renderDrafts() {
  $('drafts').innerHTML = drafts.length ? drafts.slice().reverse().map((d) => `<li data-id="${d.id}">
    <span class="d-name">${esc(d.name)}</span>
    <button class="btn btn-2 btn-s" data-act="try">${t('Try', '试玩')}</button><button class="btn btn-2 btn-s" data-act="edit">${t('Edit', '编辑')}</button><button class="btn btn-1 btn-s" data-act="publish">${t('Publish', '上架')}</button><button class="btn btn-2 btn-s" data-act="discard">${t('Discard', '丢弃')}</button>
    <span class="d-meta">${d.size.toLocaleString()} bytes · ${+d.price ? `${d.price} OKB` : t('free', '免费')} · ${d.supply ? `${d.supply.toLocaleString()} ${t('copies', '份')}` : t('unlimited', '不限量')} · sha256 ${d.sha256.slice(0, 12)}</span>
    <span class="d-st ${note[d.id]?.[1] || ''}" aria-live="polite">${esc(note[d.id]?.[0] || '')}</span></li>`).join('')
    : `<li class="empty">${t('Nothing yet. When your agent calls publish_cartridge, the game shows up here.', '暂无。AI 助手调用 publish_cartridge 后，游戏会出现在这里。')}</li>`;
}
const romOf = (d) => Uint8Array.from(d.rom.match(/../g), (h) => parseInt(h, 16));
$('drafts').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const d = drafts.find((x) => x.id === b.closest('li').dataset.id);
  const say = (msg, cls = '') => { note[d.id] = [msg, cls]; renderDrafts(); };
  try {
    if (b.dataset.act === 'try') { if (!chip) return say(t('The chip is still loading.', '芯片仍在加载。')); start(romOf(d)); status.className = 'asm-status ok'; status.textContent = t(`Running "${d.name}" from your agent.`, `正在运行 AI 助手发来的「${d.name}」。`); }
    if (b.dataset.act === 'edit') { const full = await fetch(`mcp/drafts/${link.key}/${d.id}`).then((r) => r.json()); src.value = full.source; lines(); localStorage.setItem('tape6502.studio', src.value); src.scrollIntoView({ block: 'center' }); if (chip) build(); }
    if (b.dataset.act === 'discard') { await fetch(`mcp/drafts/${link.key}/${d.id}`, { method: 'DELETE' }); drafts = drafts.filter((x) => x !== d); renderDrafts(); }
    if (b.dataset.act === 'publish') {
      const w = await getWallet();
      if (w.address.toLowerCase() !== link.address.toLowerCase()) throw new Error(t('Switch to the wallet this link belongs to.', '请切换到此链接所属的钱包。'));
      b.disabled = true; say(t('Confirm in your wallet…', '请在钱包中确认…'));
      const chain = await chainP, abi = await fetch('assets/store.abi.json').then((r) => r.json());
      const store = new ethers.Contract(chain.store, abi, w.signer);
      const rc = await (await store.publish(d.name, romOf(d), ethers.parseEther(d.price), d.supply)).wait();
      const ev = rc.logs.map((l) => { try { return store.interface.parseLog(l); } catch { return null; } }).find((x) => x?.name === 'Published');
      await fetch(`mcp/drafts/${link.key}/${d.id}`, { method: 'DELETE' });
      const id = ev ? Number(ev.args.id) : '?';
      drafts = drafts.filter((x) => x !== d); renderDrafts();
      status.className = 'asm-status ok';
      status.innerHTML = t(`Published "${esc(d.name)}" as cartridge #${id}. You receive 85% of every sale. <a href="play.html">Open the store</a>`, `「${esc(d.name)}」已上架，编号 #${id}。每笔销售你获得 85%。<a href="play.html">打开商店</a>`);
    }
  } catch (err) { b.disabled = false; say(err.shortMessage || err.message || String(err), 'bad'); }
});
$('link').addEventListener('click', async () => {
  const errEl = $('linkErr'); errEl.hidden = true;
  try {
    wallet = null;
    const w = await getWallet(), time = Date.now();
    const signature = await w.signer.signMessage(`Tape6502 Studio: create my MCP link\nWallet: ${w.address}\nTime: ${time}`);
    const r = await fetch('mcp/link', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: w.address, time, signature }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    link = j; localStorage.setItem('tape6502.mcp', JSON.stringify(j)); drafts = []; showLink();
  } catch (err) { errEl.textContent = err.shortMessage || err.message || String(err); errEl.hidden = false; }
});
const CONN = {
  claude: ['https://claude.ai/customize/connectors', () => t('Link copied. In Claude, press + Add, then Add custom connector, name it Tape6502 and paste the link. Free plans allow one custom connector.', '链接已复制。在 Claude 中点击 + Add → Add custom connector，命名为 Tape6502 并粘贴链接。免费版只能添加一个自定义连接器。')],
  chatgpt: ['https://chatgpt.com/plugins', () => t('Link copied. In ChatGPT, press +, then Add custom MCP server, name it Tape6502, paste the link and set authentication to none.', '链接已复制。在 ChatGPT 中点击 + → Add custom MCP server，命名为 Tape6502，粘贴链接，认证选择无。')],
};
document.querySelector('.conn').addEventListener('click', async (e) => {
  const el = e.target.closest('[data-conn]'); if (!el || !link) return;
  const k = el.dataset.conn, hint = $('connHint');
  if (k === 'cursor' || k === 'vscode') { hint.textContent = t(`Opening ${k === 'cursor' ? 'Cursor' : 'VS Code'}. If nothing happens, install it first.`, `正在打开 ${k === 'cursor' ? 'Cursor' : 'VS Code'}。如果没有反应，请先安装。`); return; }
  e.preventDefault();
  const text = k === 'cc' ? `claude mcp add --transport http tape6502 ${link.url}` : link.url;
  await navigator.clipboard.writeText(text).catch(() => {});
  if (k === 'cc') { hint.textContent = t('Command copied. Paste it in your terminal.', '命令已复制，请粘贴到终端。'); return; }
  window.open(CONN[k][0], '_blank', 'noopener');
  hint.textContent = CONN[k][1]();
});
$('copy').addEventListener('click', async () => { await navigator.clipboard.writeText(link.url).catch(() => $('mcpUrl').select()); $('copy').textContent = t('Copied', '已复制'); setTimeout(() => { $('copy').textContent = t('Copy', '复制'); }, 1500); });
showLink();
const saved = localStorage.getItem('tape6502.studio');
if (saved) { src.value = saved; lines(); } else await loadExample('template');
[chip, inc] = await chipP;
$('run').disabled = false; $('boot').hidden = true;

const jump = (line) => { const pos = src.value.split('\n').slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0); src.focus(); src.setSelectionRange(pos, pos + (src.value.slice(pos).indexOf('\n') + 1 || src.value.length)); src.scrollTop = Math.max(0, (line - 5) * 19.5); };
status.addEventListener('click', (e) => { const l = e.target.closest('[data-line]'); if (l) jump(+l.dataset.line); });

function build() {
  const t0 = performance.now();
  const r = assemble(src.value, { file: 'main.s', include: (n) => (n === 'console.inc' ? inc : null) });
  if (r.errors.length) {
    status.className = 'asm-status bad';
    status.innerHTML = r.errors.slice(0, 20).map((e) => `<div ${e.file === 'main.s' ? `data-line="${e.line}"` : ''}>${e.file}:${e.line}: ${e.msg.replace(/[&<>]/g, '')}</div>`).join('');
    return false;
  }
  bytes = r.bytes;
  status.className = 'asm-status ok';
  status.textContent = `Assembled ${bytes.length.toLocaleString()} bytes at $0900 in ${(performance.now() - t0).toFixed(0)} ms. Running on ${chip.nand.toLocaleString()} NAND gates.`;
  start(bytes);
  return true;
}
function start(b) {
  bytes = b;
  machine = new Console(chip, bytes, crypto.getRandomValues(new Uint32Array(1))[0] >>> 0);
  running = true; lastTick = performance.now(); $('overlay').classList.add('hidden'); $('screen').focus();
}
$('run').addEventListener('click', build);
const name = () => (src.value.match(/^;\s*([^:\n]{1,40})/m)?.[1].trim() || 'My cartridge');
$('download').addEventListener('click', () => {
  if (!build()) return;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes])); a.download = name().toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.bin'; a.click();
});
$('toConsole').addEventListener('click', () => {
  if (!build()) return;
  localStorage.setItem('tape6502.local', JSON.stringify({ name: name(), hex: Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('') }));
  location.href = 'play.html?cart=local';
});

function draw() {
  if (!machine) return;
  const m = machine.mem, cv = ctx.canvas, sprites = m[VDP.MODE] >= 1 && m[VDP.MODE] <= 3, size = sprites ? SIZE : 32;
  if (cv.width !== size) { cv.width = cv.height = size; cv.style.imageRendering = sprites ? 'auto' : ''; }
  if (sprites) drawVDP(ctx, m, machine.score, machine.gameOver);
  else { for (let k = 0; k < 1024; k++) { img.data.set(rgb[m[0x200 + k] & 15], k * 4); img.data[k * 4 + 3] = 255; } ctx.putImageData(img, 0, 0); }
  $('score').textContent = machine.score; $('cycles').textContent = machine.cycle.toLocaleString();
}
function frame() {
  if (running && machine) {
    const t0 = performance.now(), due = Math.min(Math.round((t0 - lastTick) * CLOCK_KHZ), CLOCK_KHZ * 50);
    lastTick = t0;
    for (let done = 0; done < due && performance.now() - t0 < 14; done += 500) { machine.pump(); machine.run(500); }
  }
  const now = performance.now();
  if (now - last > 500 && machine) { $('clock').textContent = `${Math.round((machine.cycle - lastCycles) / (now - last))} kHz`; last = now; lastCycles = machine.cycle; }
  draw(); requestAnimationFrame(frame);
}
keypad({ send: (k) => machine?.queueKey(k.charCodeAt(0)), allow: (e) => e.target !== src });
document.querySelectorAll('.dpad button').forEach((b) => b.addEventListener('pointerdown', () => machine?.setKey(b.dataset.k.charCodeAt(0))));
$('start').addEventListener('click', () => machine?.setKey(32));
$('screen').tabIndex = 0;
requestAnimationFrame(frame);
