'use client';
// Store cartridges matched to the built-in games they were published from, for thumbnails and help text.
import { CARTS, type CartInfo } from '../engine/carts.ts';
import type { StoreCart } from './store.ts';

const BY_TITLE = new Map(CARTS.map((c) => [c.title, c]));
export const builtinOf = (c: Pick<StoreCart, 'name'>): CartInfo | undefined => BY_TITLE.get(c.name);
export const thumbOf = (name: string): string | null => { const b = BY_TITLE.get(name); return b ? `/assets/thumbs/${b.id}.png` : null; };
