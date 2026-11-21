import { replay } from './console.js';
onmessage = (e) => {
  const { chip, cart, seed, events, cycles } = e.data;
  postMessage(replay(chip, cart, seed, events, cycles));
};
