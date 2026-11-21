// Tournament panel: enter with an on-chain seed, submit a score, live leaderboard and disputes.
import { ethers } from '../vendor/ethers.min.js';

const STATUS = ['', 'Pending', 'Disputed', 'Verified', 'Rejected'];
const short = (a) => a.slice(0, 6) + '…' + a.slice(-4);

export class ArcadePanel {
  constructor({ chain, abi, chip, cart, el, log, connect, onSeed, cartName = () => null }) {
    Object.assign(this, { chain, abi, chip, cart, el, log, connect, onSeed, cartName });
    this.tcount = 0;
    if (el.tsel) el.tsel.onchange = () => this.setTournament(+el.tsel.value);
    this.read = new ethers.Contract(chain.arcade, abi, new ethers.JsonRpcProvider(new URL(chain.rpc, location.href).href, chain.chainId, { staticNetwork: true }));
    this.wallet = null; this.entry = null; this.myClaims = new Set();
    this.worker = new Worker('src/prover-worker.js', { type: 'module' }); this.reqs = new Map(); this.reqId = 0;
    this.worker.onmessage = (e) => { const r = this.reqs.get(e.data.id); this.reqs.delete(e.data.id); e.data.ok ? r.res(e.data.result) : r.rej(new Error(e.data.error)); };
    el.enter.onclick = () => this.enterTournament().catch((e) => log(`Enter failed: ${e.shortMessage || e.message}`, 'bad'));
    el.submit.onclick = () => this.submit().catch((e) => log(`Submit failed: ${e.shortMessage || e.message}`, 'bad'));
    if (chain.fork) { el.cheat.hidden = false; el.cheat.onclick = () => this.sendCheater(); }
    this.refresh(); setInterval(() => this.refresh().catch(() => {}), 2000);
  }
  setTournament(tid) {
    if (this.entry) { this.el.tsel.value = String(this.chain.tournamentId); return this.log('Finish your tournament run first.', 'bad'); }
    this.chain.tournamentId = tid; this.el.tsel.value = String(tid); this.el.board.innerHTML = '';
    this.refresh().catch(() => {});
  }
  async gameOf(tid) {
    const id = Number(await this.read.storeCartId(tid));
    return id ? (this.cartName(id - 1) || `store cartridge #${id - 1}`) : 'uploaded cartridge';
  }
  call(type, data) { const id = ++this.reqId; return new Promise((res, rej) => { this.reqs.set(id, { res, rej }); this.worker.postMessage({ type, id, ...data }); }); }
  async ensureWallet() {
    if (!this.wallet) { this.wallet = await this.connect(this.chain); this.el.wallet.textContent = `${this.wallet.kind}: ${short(this.wallet.address)}`; }
    return new ethers.Contract(this.chain.arcade, this.abi, this.wallet.signer);
  }
  async enterTournament() {
    const a = await this.ensureWallet();
    this.log('Entering the tournament. The chain picks your random seed...');
    const rc = await (await a.enter(this.chain.tournamentId)).wait();
    const ev = rc.logs.map((l) => { try { return a.interface.parseLog(l); } catch { return null; } }).find((l) => l?.name === 'Entered');
    this.entry = { id: ev.args.entryId, seed: Number(ev.args.seed), cart: ethers.getBytes(await this.read.cartOf(this.chain.tournamentId)) };
    this.log(`Entry #${this.entry.id}, seed 0x${this.entry.seed.toString(16)} from block ${rc.blockNumber}. Your run counts from now: press Space.`, 'ok');
    this.el.enter.disabled = true;
    this.onSeed(this.entry.seed, this.entry.cart, await this.gameOf(this.chain.tournamentId));
  }
  gameOver(machine) {
    if (!this.entry) return;
    this.run = { events: machine.events.slice(), cycles: machine.cycle, score: machine.score };
    this.el.submit.hidden = false; this.el.submit.textContent = `Submit score ${machine.score}`;
  }
  async submit() {
    const a = await this.ensureWallet(), run = this.run, t = await this.read.tournament(this.chain.tournamentId);
    this.el.submit.disabled = true;
    this.log(`Replaying your ${run.cycles.toLocaleString()} cycles to build the claim...`);
    await this.call('init', { chip: this.chip, cart: this.entry.cart, seed: this.entry.seed, events: run.events });
    const c = await this.call('claimArgs', { cycles: run.cycles });
    const rc = await (await a.claim(this.entry.id, c.score, c.events, c.machine, c.scoreLeaf, c.proof, { value: t.bond })).wait();
    const ev = rc.logs.map((l) => { try { return a.interface.parseLog(l); } catch { return null; } }).find((l) => l?.name === 'Claimed');
    this.myClaims.add(Number(ev.args.claimId));
    this.log(`Score ${c.score} claimed on X Layer as claim #${ev.args.claimId}. Anyone can challenge it for ${Number(t.challengeWindow) / 60} min.`, 'ok');
    this.entry = null; this.el.submit.hidden = true; this.el.submit.disabled = false; this.el.enter.disabled = false;
  }
  async defend(id, c) { // answer bisection steps on our own claims while the page is open
    if (this.defending) return; this.defending = true;
    try {
      const mid = Math.floor((Number(c.lo) + Number(c.hi)) / 2);
      const a = await this.ensureWallet();
      await (await a.postMid(id, await this.call('hashAt', { cycle: mid }))).wait();
    } finally { this.defending = false; }
  }
  async sendCheater() {
    this.el.cheat.disabled = true;
    this.log('A cheater bot is playing a real game and will claim a fake score...');
    try { const r = await (await fetch('demo/cheat', { method: 'POST', body: JSON.stringify({ tid: this.chain.tournamentId }) })).json(); this.log(`Cheater really scored ${r.real} but claimed ${r.claimed} (claim #${r.claimId}). Watch the referee.`, 'bad'); this.watch = r.claimId; }
    catch (e) { this.log(`Cheater failed: ${e.message}`, 'bad'); }
    this.el.cheat.disabled = false;
  }
  async refresh() {
    const tid = this.chain.tournamentId, t = await this.read.tournament(tid), ids = await this.read.claimsOf(tid);
    this.el.tname.textContent = t.name;
    if (this.el.tsel) {
      const n = Number(await this.read.tournamentCount());
      if (n !== this.tcount || this.el.tsel.options.length !== n) {
        this.tcount = n;
        const names = await Promise.all([...Array(n).keys()].map(async (i) => `#${i} ${(await this.read.tournament(i)).name} · ${await this.gameOf(i)}`));
        this.el.tsel.innerHTML = names.map((x, i) => `<option value="${i}">${x.replace(/[&<>]/g, '')}</option>`).join('');
      }
      this.el.tsel.value = String(tid);
      this.el.tgame.textContent = await this.gameOf(tid);
    }
    if (this.wallet) {
      const used = Number(await this.read.tries(tid, this.wallet.address)), max = Number(await this.read.MAX_TRIES());
      this.el.wallet.textContent = `${this.wallet.kind}: ${short(this.wallet.address)} · ${max - used} of ${max} entries left`;
      if (!this.entry) this.el.enter.disabled = used >= max;
    }
    this.el.prize.textContent = `${ethers.formatEther(t.prize)} OKB`;
    const now = (await this.read.runner.getBlock('latest')).timestamp, left = Number(t.end) - now;
    this.el.ends.textContent = t.finalized ? 'finished' : left > 0 ? `${Math.floor(left / 3600)}h ${Math.floor((left % 3600) / 60)}m` : 'closed';
    const rows = [];
    for (const id of ids) {
      const c = await this.read.claims(id), st = Number(c.status);
      let status = STATUS[st];
      if (st === 2) {
        const range = Number(c.hi) - Number(c.lo);
        status = range === 1 ? 'Executing 1 cycle on chain' : `Disputed: ${range.toLocaleString()} cycles left`;
        if (this.myClaims.has(Number(id)) && Number(c.turn) === 0) this.defend(id, c).catch(() => {});
      }
      if (this.watch === Number(id) && st >= 3 && this.lastWatch !== st) { this.lastWatch = st; this.log(`Referee settled claim #${id}: ${st === 4 ? 'rejected. The disputed cycle was executed by the TapeOut circuit and the cheater lost the bond' : 'verified'}.`, st === 4 ? 'ok' : ''); }
      if (st === 1 && Number(c.claimedAt) + Number(t.challengeWindow) < now) status = 'Verified';
      rows.push({ id: Number(id), player: c.player, score: Number(c.score), status, st });
    }
    rows.sort((x, y) => (y.st !== 4) - (x.st !== 4) || y.score - x.score);
    this.el.board.innerHTML = rows.length ? rows.map((r, i) => `<tr class="${r.st === 4 ? 'rej' : ''}"><td>${r.st === 4 ? '–' : i + 1}</td><td class="mono">${short(r.player)}${this.wallet && r.player.toLowerCase() === this.wallet.address.toLowerCase() ? ' (you)' : ''}</td><td class="mono">${r.score}</td><td>${r.status}</td></tr>`).join('') : '<tr><td colspan="4">No scores yet. Be the first.</td></tr>';
  }
}
