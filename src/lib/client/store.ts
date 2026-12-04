// Cartridge store on X Layer: list published cartridges, load a ROM, buy (85% to the developer), publish,
// and sponsor a tournament on any published cartridge. Mirrors contracts/src/Tape6502Cartridges.sol.
import { ethers } from 'ethers';
import type { ChainConfig } from '../engine/chain.ts';
import { readProvider } from './arcade.ts';
import type { Wallet } from './wallet.ts';

export interface StoreCart {
  id: number; name: string; dev: string; price: bigint; supply: number; sold: number; romSize: number; romHash: string;
  /** Copies held by the connected wallet, when known. */
  owned?: number;
}

/** Revive a cartridge serialized by the server (`price` as a decimal string). */
export const reviveCart = (c: Omit<StoreCart, 'price'> & { price: string }): StoreCart => ({ ...c, price: BigInt(c.price) });

export const formatPrice = (wei: bigint): string => (wei ? `${ethers.formatEther(wei)} OKB` : 'Free');
export const soldOut = (c: StoreCart): boolean => !!c.supply && c.sold >= c.supply;

function eventArgs(c: ethers.Contract, rc: ethers.TransactionReceipt, name: string, address?: string) {
  for (const l of rc.logs) {
    if (address && l.address.toLowerCase() !== address.toLowerCase()) continue;
    try { const p = c.interface.parseLog(l); if (p && (!name || p.name === name)) return p.args; } catch { /* other contract */ }
  }
  throw new Error(`no ${name || 'matching'} event in the receipt`);
}

export class Store {
  readonly read: ethers.Contract;
  constructor(readonly chain: ChainConfig, readonly abi: ethers.InterfaceAbi, readonly arcadeAbi: ethers.InterfaceAbi) {
    this.read = new ethers.Contract(chain.store!, abi, readProvider(chain));
  }
  async count(): Promise<number> { return Number(await this.read.cartCount()); }
  async cart(id: number, me?: string): Promise<StoreCart> {
    const [c, owned] = await Promise.all([this.read.cart(id), me ? this.read.balanceOf(id, me) : Promise.resolve(undefined)]);
    return {
      id, name: c.name, dev: c.dev, price: c.price, supply: Number(c.supply), sold: Number(c.sold), romSize: Number(c.romSize), romHash: c.romHash,
      ...(owned !== undefined && { owned: Number(owned) }),
    };
  }
  async carts(me?: string): Promise<StoreCart[]> {
    const n = await this.count();
    return Promise.all([...Array(n).keys()].map((i) => this.cart(i, me)));
  }
  async rom(id: number): Promise<Uint8Array> { return ethers.getBytes(await this.read.romOf(id)); }
  private signed(w: Wallet) { return new ethers.Contract(this.chain.store!, this.abi, w.signer); }
  async buy(w: Wallet, c: StoreCart): Promise<void> { await (await this.signed(w).buy(c.id, { value: c.price })).wait(); }
  async publish(w: Wallet, name: string, rom: Uint8Array, priceOkb: string, supply: number): Promise<number> {
    const s = this.signed(w);
    const rc = (await (await s.publish(name, rom, ethers.parseEther(priceOkb || '0'), Math.max(0, Math.floor(supply || 0)))).wait())!;
    return Number(eventArgs(s, rc, 'Published').id);
  }
  /** Open a tournament on store cartridge `id`; entry is free and the prize is paid up front. */
  async sponsor(w: Wallet, id: number, name: string, prizeOkb: string, days: number): Promise<number> {
    const a = new ethers.Contract(this.chain.arcade!, this.arcadeAbi, w.signer);
    const now = (await this.read.runner!.provider!.getBlock('latest'))!.timestamp;
    const rc = (await (await a.createTournamentFromStore(name, this.chain.store, id, now - 5, now + Math.round((days || 1) * 86400), 600, 300,
      ethers.parseEther('0.0002'), { value: ethers.parseEther(prizeOkb || '0') })).wait())!;
    return Number(eventArgs(a, rc, '', this.chain.arcade).tid);
  }
}
