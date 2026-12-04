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
- `games/` cartridges in 6502 assembly (`console.inc` is the memory map): `snake.s` (NAND Snake), `rain.s` (Gate Rain), `fight.s` (NAND Fighter, you against a computer fighter that also runs on the chip; `node test/fight-bot.mjs`), `stack.s` (Gate Stack, falling blocks; `node test/stack-bot.mjs` plays it with a greedy bot)
- **Make your own game:** see [DEVKIT.md](DEVKIT.md). `games/template.s` (Gem Dash) is the starter cartridge, `/studio` is the in-browser editor/assembler (`src/lib/engine/asm.ts`, byte-identical to ca65 on every cartridge), `tools/run-cart.mjs` runs a `.s`/`.bin` headless, and `/games/local` plays local `.bin`/`.s` files
- `contracts/src/Tape6502Cartridges.sol` cartridge store: publish a ROM with price and supply, buy (85% developer / 15% platform), transfer; `Tape6502Arcade.createTournamentFromStore` runs a tournament on a published cartridge
- `tools/card.html` source of the share image `public/assets/card.png`
- `src/` the Next.js app (App Router, TypeScript): `app/` pages and route handlers, `lib/engine/` netlist simulator (`tapecpu.ts`), memory bus and replay (`console.ts`), assembler, display chip and on-chain cycle check, `lib/server/` the `/rpc` relay and the AI connector, `components/` the UI; static assets in `public/assets/`
- `test/` native runners and the JS-vs-native cross-check

## Console memory map
`$0200-$05FF` 32x32 screen (one byte per pixel, 16 colours) · `$0600-$060F` display chip (writing 1 to `$0600` switches to sprite mode: two fighter sprites, health, round and banner, drawn by `src/lib/engine/vdp.ts` at 256x256; it only reads memory, so verification is unaffected) · `$0900` cartridge entry · `$F0-$F3` seed · `$F8/$F9` score · `$FA` game over · `$FD` frame counter · `$FE` key press count · `$FF` last key

Runs are deterministic from (cartridge, seed, key events by cycle), so any score can be replayed and checked.

## Build and test
Requires `pip install yowasp-yosys`, `cc65`, `gcc`, Node 18+.

```
git submodule update --init
make all          # synthesize, build netlist, build cartridges, copy web assets
make test         # browser vs native simulator, in-browser assembler vs ca65, template bot
make test-klaus   # full 6502 functional test on the netlist (~2 min)
npm ci && npm run build && npm start   # production site on :3000 (npm run dev for development)
```

## Tape-out
`tools/tapeout.sh` creates the processor, mints the NAND/LATCH it needs and tapes out the netlist (writes `public/assets/chain.json`).
Measured on a local fork of X Layer mainnet: 0.1512 BEM (0.1 processor + 0.0312 transistors + 2 x 0.01 mint fee) and 0.0014 OKB (tape-out fee + 9.0M gas).

```
anvil --fork-url https://rpc.xlayer.tech --chain-id 196   # local mainnet fork
RPC=http://localhost:8545 CHAIN_RPC=/rpc PRIVATE_KEY=... tools/tapeout.sh
RPC_URL=http://localhost:8545 npm start                    # site with /rpc proxied to the fork
make test-chain
```

The chain.json format is `{ "rpc": "https://rpc.xlayer.tech", "circuits": "<circuits contract>", "circuitId": <id> }` in `public/assets/chain.json` to enable the on-chain cycle check.

## Verified tournaments (`contracts/src/Tape6502Arcade.sol`)
Scores are optimistic claims that the chip itself settles:
1. `enter` gives each run a seed taken from the chain, so nobody can pick a seed in advance.
2. `claim` posts the score, the key events, a hash of the final machine (CPU state, cycle, inputs, Merkle root of the 64 KB memory) and a Merkle proof of the score bytes, plus a bond.
3. During the challenge window anyone can `challenge` with an equal bond. The claimant posts mid-point machine hashes and the challenger agrees or disagrees (`postMid`/`pickSide`), halving the range each round (about 20 rounds for a 1M-cycle game).
4. When one cycle is left, `proveStep` executes it with the taped-out circuit's `step` (about 7.2M gas) and checks the memory read and write against the Merkle root. Whoever was wrong loses the bond; a player who stops answering loses on `timeout`.
5. `finalize` pays the best unrejected score (minus a 5% platform fee) into `credit`, and `withdraw` pays it out.

`tools/watchtower.mjs` is the referee: it replays every claim gate by gate, challenges wrong ones and plays the dispute.

```
cd contracts && forge build && cd ..
make test-arcade                                # tournament, honest + cheating claims, two disputes, payout (fork)
WINDOW=120 TURN=60 node tools/deploy-arcade.mjs # deploy + open a tournament, updates chain.json
tools/fork-demo.sh                              # site (:8080, after npm run build) with demo wallets + referee + "Send a cheater"
```

Measured on the fork: claim about 2.0M gas, final one-cycle step about 7.2M gas.

## Hosting

`npm start` (`next start`, honours `PORT`) serves the site; route handlers relay read-only `/rpc` calls to `RPC_URL` (X Layer by default, one upstream request per batch item) and host the AI connector at `/mcp`. `render.yaml` deploys it on Render (`npm ci && npm run build`, then `npm start`). MCP links are derived from the wallet address and `MCP_SECRET`, so they need no storage; set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to keep queued drafts across restarts (otherwise they live in `MCP_STATE`, a local file).

## Sharing and embeds
Routes: `/` landing, `/games` and `/games/<id>` (player, controls, tournaments), `/tournaments` and `/tournaments/<id>` (entry, score claims, disputes), `/store` and `/store/<id>` (on-chain cartridges), `/studio`, and `/embed/<id>`, a compact player sized for a 480x640 iframe and X player cards. Old links (`/play.html?cart=fight`, `/studio.html`, `/embed.html?cart=fight`) redirect permanently. Set `PUBLIC_URL=https://...` so share and card tags use absolute URLs. After a game, "Share score on X" opens a prefilled post linking back to the game page.
