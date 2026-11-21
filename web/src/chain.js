// Ask the taped-out circuit on X Layer to compute one clock cycle, and compare with the browser.
import { packBits, unpackBits, bytesToHex, hexToBytes } from './tapecpu.js';

const STEP_SELECTOR = 'e8281a1a'; // step(uint256,bytes,bytes)
const word = (n) => BigInt(n).toString(16).padStart(64, '0');
const padBytes = (u8) => { const h = bytesToHex(u8).slice(2); return h.padEnd(Math.ceil(h.length / 64) * 64, '0'); };

export function encodeStep(id, state, inputs) {
  const s = padBytes(state), i = padBytes(inputs);
  const off1 = 96, off2 = off1 + 32 + s.length / 2;
  return '0x' + STEP_SELECTOR + word(id) + word(off1) + word(off2) + word(state.length) + s + word(inputs.length) + i;
}

export function decodeBytesPair(hex) {
  const h = hex.slice(2);
  const read = (off) => { const len = parseInt(h.substr(off * 2, 64), 16); return hexToBytes(h.substr(off * 2 + 64, len * 2)); };
  return [read(parseInt(h.substr(0, 64), 16)), read(parseInt(h.substr(64, 64), 16))];
}

export async function ethCall(rpc, to, data) {
  const res = await fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to, data }, 'latest'] }) });
  const j = await res.json();
  if (j.error) throw new Error(j.error.message);
  return j.result;
}

export async function checkCycleOnChain(machine, chain) {
  const cpu = machine.cpu, nState = cpu.net.nState, nOut = cpu.nOut;
  const before = cpu.stateBits();
  machine.applyInputs();
  const inputs = cpu.inputBits();
  cpu.step();
  const localState = cpu.stateBits(), localOut = cpu.outputBits();
  cpu.setStateBits(before);
  const res = await ethCall(chain.rpc, chain.circuits, encodeStep(chain.circuitId, packBits(before), packBits(inputs)));
  const [ns, out] = decodeBytesPair(res);
  const chainState = unpackBits(ns, nState), chainOut = unpackBits(out, nOut);
  const match = chainState.every((b, k) => b === localState[k]) && chainOut.every((b, k) => b === localOut[k]);
  let ab = 0; for (let k = 0; k < 16; k++) ab |= chainOut[k] << k;
  return { match, ab, cycle: machine.cycle, stateBits: nState, outBits: nOut };
}
