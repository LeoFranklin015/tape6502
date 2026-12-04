// Site-wide facts shared by server and client components.
import chain from '../../public/assets/chain.json';
import type { ChainConfig } from './engine/chain.ts';

export const SITE_URL = process.env.PUBLIC_URL || 'https://tape6502.leofranklin.me';
export const CHAIN: ChainConfig = chain;
export const EXPLORER = 'https://www.oklink.com/xlayer';
export const TAPEOUT_TX = '0xf1a0229cef3e793ba33764f205caf08416684225edb65660614957f5c4402e56';
export const addressUrl = (a: string): string => `${EXPLORER}/address/${a}`;
export const txUrl = (h: string): string => `${EXPLORER}/tx/${h}`;
export const CHIP_FACTS = { nand: 2978, latch: 143, netlistKb: 21.4, dormannCycles: '96M' } as const;
