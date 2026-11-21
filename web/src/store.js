// Cartridge store panel: browse published cartridges, play, buy (85% to the developer), publish your own,
// and sponsor a tournament on any published cartridge.
import { ethers } from '../vendor/ethers.min.js';

const short = (a) => a.slice(0, 6) + '…' + a.slice(-4);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export class StorePanel {
  constructor({ chain, abi, arcadeAbi, el, log, wallet, current, play, onTournament }) {
    Object.assign(this, { chain, abi, arcadeAbi, el, log, wallet, current, play, onTournament });
    this.read = new ethers.Contract(chain.store, abi, new ethers.JsonRpcProvider(new URL(chain.rpc, location.href).href, chain.chainId, { staticNetwork: true }));
    this.carts = [];
    el.publish.onclick = () => this.publish().catch((e) => this.fail('Publish', e));
    el.sponsor.onclick = () => this.sponsor().catch((e) => this.fail('Sponsor', e));
    el.list.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const id = +b.dataset.id;
      (b.dataset.act === 'play' ? this.playCart(id) : this.buy(id)).catch((err) => this.fail(b.dataset.act === 'play' ? 'Load' : 'Buy', err));
    };
    this.refresh(); setInterval(() => this.refresh().catch(() => {}), 4000);
  }
  fail(what, e) { this.log(`${what} failed: ${e.shortMessage || e.reason || e.message}`, 'bad'); }
  async signer() { const w = await this.wallet(); return new ethers.Contract(this.chain.store, this.abi, w.signer); }
  async refresh() {
    const n = Number(await this.read.cartCount());
    for (let i = this.carts.length; i < n; i++) this.carts.push({ id: i });
    await Promise.all(this.carts.map(async (c) => Object.assign(c, (await this.read.cart(c.id)).toObject())));
    const me = this.me?.toLowerCase();
    if (me) await Promise.all(this.carts.map(async (c) => { c.owned = Number(await this.read.balanceOf(c.id, me)); }));
    this.el.list.innerHTML = this.carts.map((c) => {
      const price = c.price ? `${ethers.formatEther(c.price)} OKB` : 'Free';
      const left = Number(c.supply) ? `${c.sold}/${c.supply} sold` : `${c.sold} sold`;
      const mine = me && c.dev.toLowerCase() === me;
      const buy = c.owned ? `<button disabled>Owned${c.owned > 1 ? ' ×' + c.owned : ''}</button>`
        : Number(c.supply) && c.sold >= c.supply ? '<button disabled>Sold out</button>'
        : `<button data-act="buy" data-id="${c.id}">${c.price ? 'Buy ' + price : 'Collect'}</button>`;
      return `<div class="sc"><div><b>${esc(c.name)}</b><div class="hint">#${c.id} · by ${mine ? 'you' : short(c.dev)} · ${price} · ${left} · ${Number(c.romSize).toLocaleString()} bytes</div></div>
        <div class="sb"><button class="ghost" data-act="play" data-id="${c.id}">Play</button>${buy}</div></div>`;
    }).join('') || '<div class="hint">No cartridges published yet.</div>';
    const sel = this.el.scart, keep = sel.value;
    sel.innerHTML = this.carts.map((c) => `<option value="${c.id}">#${c.id} ${esc(c.name)}</option>`).join('');
    if (keep) sel.value = keep;
  }
  nameOf(id) { return this.carts[id]?.name; }
  async playCart(id) {
    const rom = ethers.getBytes(await this.read.romOf(id)), c = this.carts[id];
    this.play(rom, c?.name || `Cartridge #${id}`);
    this.log(`Inserted ${c?.name || '#' + id} from the on-chain store (${rom.length} bytes, hash ${c?.romHash.slice(0, 10)}…).`);
  }
  async buy(id) {
    const s = await this.signer(), c = this.carts[id];
    this.me = (await this.wallet()).address;
    this.log(`Buying ${c.name} for ${ethers.formatEther(c.price)} OKB: 85% goes to the developer, 15% to Tape6502...`);
    await (await s.buy(id, { value: c.price })).wait();
    this.log(`You own ${c.name}. It is in your wallet and can be resold.`, 'ok');
    await this.refresh();
  }
  async publish() {
    const { bytes, title } = this.current(), name = this.el.pname.value.trim() || title;
    if (!bytes?.length) throw new Error('insert or build a cartridge first');
    const price = ethers.parseEther(this.el.pprice.value || '0'), supply = Math.max(0, Math.floor(+this.el.psupply.value || 0));
    const s = await this.signer(); this.me = (await this.wallet()).address;
    this.log(`Publishing "${name}" (${bytes.length} bytes) at ${ethers.formatEther(price)} OKB${supply ? `, ${supply} copies` : ''}...`);
    const rc = await (await s.publish(name, bytes, price, supply)).wait();
    const id = Number(s.interface.parseLog(rc.logs.find((l) => { try { return s.interface.parseLog(l).name === 'Published'; } catch { return false; } })).args.id);
    this.log(`Published "${name}" as cartridge #${id}. Sales pay you 85%; anyone can now run a tournament on it.`, 'ok');
    await this.refresh(); this.el.scart.value = String(id);
  }
  async sponsor() {
    const id = +this.el.scart.value, c = this.carts[id], w = await this.wallet();
    const a = new ethers.Contract(this.chain.arcade, this.arcadeAbi, w.signer);
    const prize = ethers.parseEther(this.el.sprize.value || '0'), days = +this.el.sdays.value || 1;
    const name = this.el.sname.value.trim() || `${c.name} Cup`;
    const now = (await this.read.runner.getBlock('latest')).timestamp;
    this.log(`Creating "${name}" on ${c.name} with a ${ethers.formatEther(prize)} OKB prize...`);
    const rc = await (await a.createTournamentFromStore(name, this.chain.store, id, now - 5, now + Math.round(days * 86400), 600, 300, ethers.parseEther('0.0002'), { value: prize })).wait();
    const tid = Number(a.interface.parseLog(rc.logs.find((l) => l.address.toLowerCase() === this.chain.arcade.toLowerCase())).args.tid);
    this.log(`Tournament #${tid} "${name}" is open. Entry is free; the chip verifies every score against cartridge #${id}.`, 'ok');
    this.onTournament(tid);
  }
}
