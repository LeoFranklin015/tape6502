// Replays a finished run from (cartridge, seed, inputs) to check the score without the live console.
import { replay } from '../lib/engine/console.ts';

onmessage = (e: MessageEvent) => {
  const { chip, cart, seed, events, cycles } = e.data;
  postMessage(replay(chip, cart, seed, events, cycles));
};
