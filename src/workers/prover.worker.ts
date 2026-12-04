// Builds claims and dispute answers off the main thread.
import { Trace } from '../lib/engine/prover.ts';

let trace: Trace | null = null;
onmessage = (e: MessageEvent) => {
  const { type, id } = e.data;
  try {
    if (type === 'init') { const { chip, cart, seed, events } = e.data; trace = new Trace(chip, cart, seed, events); postMessage({ id, ok: true }); }
    else if (!trace) throw new Error('prover not initialised');
    else if (type === 'claimArgs') postMessage({ id, ok: true, result: trace.claimArgs(e.data.cycles) });
    else if (type === 'hashAt') postMessage({ id, ok: true, result: trace.at(e.data.cycle).hash });
  } catch (err) { postMessage({ id, ok: false, error: (err as Error).message }); }
};
