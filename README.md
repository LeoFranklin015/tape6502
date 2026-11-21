# Tape6502

A MOS 6502 (the CPU of the NES, Apple II and C64) built only from TapeOut NAND gates and LATCH cells, sized to tape out as a single circuit on X Layer, plus a browser console that runs games on that exact netlist gate by gate.

| | |
|---|---|
| Source core | [Arlet/verilog-6502](https://github.com/Arlet/verilog-6502) (submodule `hw/verilog-6502`) |
| Netlist | ~2,980 NAND + 143 LATCH, ~21.4 KB in TapeOut's on-chain format (`netlist/cpu.tape.json`) |
| Interface | 12 inputs (reset, DI[0..7], IRQ, NMI, RDY), 25 outputs (AB[0..15], DO[0..7], WE). One `step` = one clock |
| Verification | Passes Klaus Dormann's 6502 functional test (96M cycles) on the gate-level netlist |

## Layout
- `hw/` synthesis script (Yosys + ABC to NAND/DFF)
- `tools/blif2tape.mjs` BLIF to TapeOut netlist bytes; `tools/tape2c.mjs` netlist to a C step function
- `games/` cartridges in 6502 assembly (`console.inc` is the memory map)
- `web/` the console: `src/tapecpu.js` netlist simulator, `src/console.js` memory bus and replay, `src/chain.js` on-chain cycle check
- `test/` native runners and the JS-vs-native cross-check

## Console memory map
`$0200-$05FF` 32x32 screen (one byte per pixel, 16 colours) · `$0900` cartridge entry · `$F0-$F3` seed · `$F8/$F9` score · `$FA` game over · `$FD` frame counter · `$FE` key press count · `$FF` last key

Runs are deterministic from (cartridge, seed, key events by cycle), so any score can be replayed and checked.

## Build and test
Requires `pip install yowasp-yosys`, `cc65`, `gcc`, Node 18+.

```
git submodule update --init
make all          # synthesize, build netlist, build cartridges, copy web assets
make test         # browser simulator vs native simulator on recorded games
make test-klaus   # full 6502 functional test on the netlist (~2 min)
npm start         # serve web/ on :8080
```

## Tape-out
`tools/tapeout.sh` creates the processor, mints the NAND/LATCH it needs and tapes out the netlist (writes `web/assets/chain.json`).
Measured on a local fork of X Layer mainnet: 0.1512 BEM (0.1 processor + 0.0312 transistors + 2 x 0.01 mint fee) and 0.0014 OKB (tape-out fee + 9.0M gas).

```
anvil --fork-url https://rpc.xlayer.tech --chain-id 196   # local mainnet fork
RPC=http://localhost:8545 CHAIN_RPC=/rpc PRIVATE_KEY=... tools/tapeout.sh
RPC_URL=http://localhost:8545 npm start                    # console with /rpc proxied to the fork
make test-chain
```

The chain.json format is `{ "rpc": "https://rpc.xlayer.tech", "circuits": "<circuits contract>", "circuitId": <id> }` in `web/assets/chain.json` to enable the on-chain cycle check.
