// Tournaments on X Layer: read tournaments and claims, enter with an on-chain seed, claim a score, and answer
// bisection steps for our own claims. Mirrors contracts/src/Tape6502Arcade.sol.
import { ethers } from 'ethers';
import type { ChainConfig } from '../engine/chain.ts';
import type { KeyEvent } from '../engine/console.ts';
import type { Chip } from '../engine/tapecpu.ts';
import type { Wallet } from './wallet.ts';

export const CLAIM_STATUS = ['', 'Pending', 'Disputed', 'Verified', 'Rejected'] as const;
export const short = (a: string): string => a.slice(0, 6) + '…' + a.slice(-4);

export const readProvider = (chain: ChainConfig): ethers.JsonRpcProvider =>
  new ethers.JsonRpcProvider(new URL(chain.rpc ?? '/rpc', location.href).href, chain.chainId, { staticNetwork: true });

export interface TournamentInfo {
  id: number; name: string; prize: bigint; end: number; finalized: boolean; bond: bigint; challengeWindow: number;
  /** Store cartridge id, or null when the tournament runs an uploaded cartridge. */
  storeCart: number | null;
}
export interface ClaimRow { id: number; player: string; score: number; st: number; status: string; lo: number; hi: number; turn: number }
export interface Entry { id: bigint; seed: number; cart: Uint8Array }

export class Arcade {
  readonly read: ethers.Contract;
  constructor(readonly chain: ChainConfig, readonly abi: ethers.InterfaceAbi) {
    this.read = new ethers.Contract(chain.arcade!, abi, readProvider(chain));
  }
  async count(): Promise<number> { return Number(await this.read.tournamentCount()); }
  async tournament(id: number): Promise<TournamentInfo> {
    const [t, cartId] = await Promise.all([this.read.tournament(id), this.read.storeCartId(id)]);
    return {
      id, name: t.name, prize: t.prize, end: Number(t.end), finalized: t.finalized, bond: t.bond,
      challengeWindow: Number(t.challengeWindow), storeCart: Number(cartId) ? Number(cartId) - 1 : null,
    };
  }
  async tournaments(): Promise<TournamentInfo[]> {
    const n = await this.count();
    return Promise.all([...Array(n).keys()].map((i) => this.tournament(i)));
  }
  async cartOf(id: number): Promise<Uint8Array> { return ethers.getBytes(await this.read.cartOf(id)); }
  async now(): Promise<number> { return (await this.read.runner!.provider!.getBlock('latest'))!.timestamp; }
  async triesLeft(id: number, address: string): Promise<{ left: number; max: number }> {
    const [used, max] = await Promise.all([this.read.tries(id, address), this.read.MAX_TRIES()]);
    return { left: Number(max) - Number(used), max: Number(max) };
  }
  /** Leaderboard: rejected claims last, then by score. Pending claims past the challenge window count as verified. */
  async claims(t: TournamentInfo, now: number): Promise<ClaimRow[]> {
    const ids: bigint[] = await this.read.claimsOf(t.id);
    const rows = await Promise.all(ids.map(async (id) => {
      const c = await this.read.claims(id), st = Number(c.status);
      let status: string = CLAIM_STATUS[st] ?? '';
      if (st === 2) {
        const range = Number(c.hi) - Number(c.lo);
        status = range === 1 ? 'Executing 1 cycle on chain' : `Disputed: ${range.toLocaleString()} cycles left`;
      }
      if (st === 1 && Number(c.claimedAt) + t.challengeWindow < now) status = 'Verified';
      return { id: Number(id), player: c.player as string, score: Number(c.score), st, status, lo: Number(c.lo), hi: Number(c.hi), turn: Number(c.turn) };
    }));
    return rows.sort((x, y) => Number(y.st !== 4) - Number(x.st !== 4) || y.score - x.score);
  }
  private signed(w: Wallet) { return new ethers.Contract(this.chain.arcade!, this.abi, w.signer); }
  private static event(a: ethers.Contract, rc: ethers.TransactionReceipt, name: string) {
    for (const l of rc.logs) { try { const p = a.interface.parseLog(l); if (p?.name === name) return p; } catch { /* other contract */ } }
    throw new Error(`no ${name} event in the receipt`);
  }
  /** Enter a tournament; the chain picks the seed. */
  async enter(w: Wallet, id: number): Promise<Entry & { block: number }> {
    const a = this.signed(w);
    const rc = (await (await a.enter(id)).wait())!;
    const ev = Arcade.event(a, rc, 'Entered');
    return { id: ev.args.entryId, seed: Number(ev.args.seed), cart: await this.cartOf(id), block: rc.blockNumber };
  }
  /** Build the claim off-chain in the prover worker and post it with the bond. */
  async claim(w: Wallet, prover: Prover, t: TournamentInfo, chip: Chip, entry: Entry, run: { events: KeyEvent[]; cycles: number }): Promise<{ claimId: number; score: number }> {
    const a = this.signed(w);
    await prover.call('init', { chip, cart: entry.cart, seed: entry.seed, events: run.events });
    const c = await prover.call<ClaimArgs>('claimArgs', { cycles: run.cycles });
    const rc = (await (await a.claim(entry.id, c.score, c.events, c.machine, c.scoreLeaf, c.proof, { value: t.bond })).wait())!;
    return { claimId: Number(Arcade.event(a, rc, 'Claimed').args.claimId), score: c.score };
  }
  async credit(address: string): Promise<bigint> { return this.read.credit(address); }
  /** After the end and the challenge window: settle pending claims and pay the prize. Anyone can call it. */
  async finalize(w: Wallet, id: number): Promise<void> { await (await this.signed(w).finalize(id)).wait(); }
  /** Pay out returned bonds and prizes credited to this wallet. */
  async withdraw(w: Wallet): Promise<void> { await (await this.signed(w).withdraw()).wait(); }
  /** Our turn in a bisection: post the machine hash at the midpoint of the disputed range. */
  async defend(w: Wallet, prover: Prover, c: ClaimRow): Promise<void> {
    const mid = Math.floor((c.lo + c.hi) / 2);
    await (await this.signed(w).postMid(c.id, await prover.call<string>('hashAt', { cycle: mid }))).wait();
  }
}

interface ClaimArgs { score: number; events: string; machine: object; scoreLeaf: string; proof: string[] }

/** Runs prover.ts in a worker so replays and Merkle proofs never block the page. */
export class Prover {
  private readonly worker: Worker;
  private readonly reqs = new Map<number, { res: (v: unknown) => void; rej: (e: Error) => void }>();
  private reqId = 0;
  constructor() {
    this.worker = new Worker(new URL('../../workers/prover.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: string }>) => {
      const r = this.reqs.get(e.data.id);
      if (!r) return;
      this.reqs.delete(e.data.id);
      if (e.data.ok) r.res(e.data.result); else r.rej(new Error(e.data.error));
    };
  }
  call<T = unknown>(type: string, data: object): Promise<T> {
    const id = ++this.reqId;
    return new Promise<T>((res, rej) => { this.reqs.set(id, { res: res as (v: unknown) => void, rej }); this.worker.postMessage({ type, id, ...data }); });
  }
  terminate(): void { this.worker.terminate(); }
}
