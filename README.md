<p align="center">
  <img src="docs/img/wordmark.png" alt="Tape6502" width="640">
</p>

<p align="center">
  <b>Unruggable arcade games, from the gates up.</b><br>
  A real MOS 6502 built from 2,978 TapeOut NAND gates, taped out on X Layer mainnet, refereeing cheat-proof game tournaments.
</p>

<p align="center">
  <a href="https://tape6502.leofranklin.me"><b>Live app</b></a> ·
  <a href="https://youtu.be/0WVdeu97tyw"><b>Demo video</b></a> ·
  <a href="https://www.oklink.com/x-layer/address/0x7fb561c16e62d0135e366e2a0e38351979af1b0d"><b>Processor on X Layer</b></a> ·
  <a href="DEVKIT.md"><b>Developer kit</b></a>
</p>

<p align="center">
  <img alt="X Layer mainnet" src="https://img.shields.io/badge/X%20Layer-mainnet%20(196)-e3b341?style=flat-square">
  <img alt="TapeOut circuit #1" src="https://img.shields.io/badge/TapeOut-circuit%20%231-e3b341?style=flat-square">
  <img alt="Gates" src="https://img.shields.io/badge/netlist-2%2C978%20NAND%20%2B%20143%20LATCH-2d2b31?style=flat-square">
  <img alt="Klaus test" src="https://img.shields.io/badge/Klaus%206502%20test-passing-2fb3a6?style=flat-square">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-black?style=flat-square">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square">
</p>

<p align="center">
  <img src="docs/img/home.png" alt="Tape6502 Pocket landing page" width="900">
</p>

---

## Table of contents

- [Why Tape6502](#why-tape6502)
- [What it does](#what-it-does)
- [How a score is proven](#how-a-score-is-proven)
- [Deployed on X Layer mainnet](#deployed-on-x-layer-mainnet)
  - [A real rejected cheat on mainnet](#a-real-rejected-cheat-on-mainnet)
- [How it uses TapeOut](#how-it-uses-tapeout)
- [Architecture](#architecture)
- [The chip](#the-chip)
- [The console](#the-console)
- [Build with an AI agent (MCP)](#build-with-an-ai-agent-mcp)
- [Getting started](#getting-started)
- [Testing and verification](#testing-and-verification)
- [Repository layout](#repository-layout)
- [Business model](#business-model)
- [Roadmap](#roadmap)

---

## Why Tape6502

Every online game with prize money has the same flaw: **the server decides the score, and nobody else can check it.** Studios can change the rules, edit the leaderboard, or let bots win, and players have no way to prove anything.

Tape6502 moves the referee into hardware that lives on chain. The console's CPU is a real 6502, synthesized to NAND gates and **taped out on X Layer as a single TapeOut circuit**. The browser runs games on that exact netlist, gate by gate. When a score is disputed, the disagreement is narrowed down to **one clock cycle**, and X Layer executes that cycle on the taped-out circuit to decide who is right.

No server, operator or admin key decides the result. The circuit decides, and anyone can check it.

> This 8-bit arcade is the floor, not the ceiling. Any game whose rules run on a verifiable chip can be settled the same way: prize games, esports and skill-based competitions.

## What it does

| | |
|---|---|
| **Play** | 13 original cartridges (fighting, paddle and tank duels, Connect Four, Reversi, a platform climber, brick breaker, invaders, maze chase, falling blocks, Snake and more), five of them two-player, all running on the gate-level CPU in the browser. |
| **Tournaments** | Free entry with a chain-chosen seed, bonded score claims, a 10-minute challenge window, bisection disputes settled by one on-chain cycle, and OKB prizes paid by the contract. |
| **Sponsor** | Anyone can open a prize cup on any published cartridge and fund it in OKB. |
| **Store** | Cartridge ROMs are stored on chain and sold with a fixed price and supply; 85% of every sale goes to the developer. |
| **Studio** | Write 6502 assembly in the browser, assemble it (byte-identical to ca65), run it on the gate-level chip, and publish it to the store with your wallet. |
| **AI agents** | A per-wallet MCP server lets Claude, ChatGPT, Cursor or Claude Code write, test and submit cartridges. The developer signs every listing. |
| **Pocket** | A 3D handheld on the landing page. Flip it over to watch the NAND gates switch live. |
| **Share** | Game pages, X player cards and a compact `/embed/<id>` player for iframes. |

<table>
  <tr>
    <td width="50%"><img src="docs/img/games.png" alt="Games"></td>
    <td width="50%"><img src="docs/img/tournament.png" alt="NAND Fighter Cup #1"></td>
  </tr>
  <tr>
    <td align="center"><sub>13 cartridges, all running on the taped-out netlist</sub></td>
    <td align="center"><sub>NAND Fighter Cup #1, live on X Layer mainnet</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/img/store.png" alt="On-chain cartridge store"></td>
    <td width="50%"><img src="docs/img/studio.png" alt="Studio"></td>
  </tr>
  <tr>
    <td align="center"><sub>On-chain cartridge store</sub></td>
    <td align="center"><sub>Studio: write, assemble and run 6502 code in the browser</sub></td>
  </tr>
</table>

## How a score is proven

A run is fully deterministic from `(cartridge, seed, key events by cycle)`, so any score can be replayed by anyone. Scores are **optimistic claims** that the chip itself settles:

```mermaid
sequenceDiagram
    autonumber
    participant P as Player
    participant A as Tape6502Arcade
    participant R as Challenger / referee bot
    participant C as TapeOut circuit #1
    P->>A: enter(tournament)
    A-->>P: seed from chain state (cannot be chosen in advance)
    Note over P: plays in the browser on the same netlist
    P->>A: claim(score, key events, final machine hash, Merkle proof) + bond
    R->>R: replays the run gate by gate
    alt score is wrong
        R->>A: challenge(claim) + equal bond
        loop about 20 rounds for a 1M-cycle game
            P->>A: postMid(mid-point machine hash)
            R->>A: pickSide(agree / disagree)
        end
        R->>A: proveStep(pre-state, events, memory proof)
        A->>C: step(state, inputs): one CPU cycle on chain
        C-->>A: next state
        A->>A: loser forfeits bond
    end
    P->>A: finalize, then withdraw prize and bond
```

1. **`enter`** gives each run a seed taken from the chain, so nobody can practise a seed in advance.
2. **`claim`** posts the score, the key events, a hash of the final machine (CPU state, cycle, inputs, Merkle root of the 64 KB memory) and a Merkle proof of the score bytes, plus a bond.
3. During the challenge window anyone can **`challenge`** with an equal bond. The claimant posts mid-point machine hashes and the challenger agrees or disagrees (`postMid` / `pickSide`), halving the range each round.
4. With one cycle left, **`proveStep`** executes it on the taped-out circuit's `step` and checks the memory read and write against the Merkle root. Whoever was wrong loses the bond. A party that stops answering loses on `timeout`.
5. **`finalize`** pays the best unrejected score (minus a 5% platform fee) into `credit`, and **`withdraw`** pays it out.

`tools/watchtower.mjs` is the referee bot: it replays every claim gate by gate, challenges wrong ones and plays out the dispute. Any player can also click **Verify this run** to replay their own run in the browser, and **Check this cycle on X Layer** to have the TapeOut circuit compute a cycle and compare it bit for bit.

| Measured cost | Gas |
|---|---|
| Honest score claim | ~2.0M |
| Final one-cycle `proveStep` | ~7.2M |

## Deployed on X Layer mainnet

Chain ID `196`. All addresses link to OKLink.

| Component | Address |
|---|---|
| **Processor (TapeOut circuits contract)** | [`0x7fb561c16e62d0135e366e2a0e38351979af1b0d`](https://www.oklink.com/x-layer/address/0x7fb561c16e62d0135e366e2a0e38351979af1b0d) |
| **Circuit ID** | `1` |
| NAND / LATCH gate tokens | [`0xC828632530BD8dc20E4159FF79A13F2b418F7b9D`](https://www.oklink.com/x-layer/address/0xC828632530BD8dc20E4159FF79A13F2b418F7b9D) |
| TapeOut factory | [`0x1f09daefa827f02cbb40967cc91b259763760761`](https://www.oklink.com/x-layer/address/0x1f09daefa827f02cbb40967cc91b259763760761) |
| `Tape6502Arcade` (tournaments, disputes, prizes) | [`0x852dd106E3c8e8e64c55F31CB52426cf5863896a`](https://www.oklink.com/x-layer/address/0x852dd106E3c8e8e64c55F31CB52426cf5863896a) |
| `Tape6502Cartridges` (on-chain store) | [`0x547C38A4F6BE450E61632C566E8DBCAc30BA83E6`](https://www.oklink.com/x-layer/address/0x547C38A4F6BE450E61632C566E8DBCAc30BA83E6) |
| Tape-out transaction | [`0xf1a0229c…4402e56`](https://www.oklink.com/x-layer/tx/0xf1a0229cef3e793ba33764f205caf08416684225edb65660614957f5c4402e56) |

The app reads these from [`public/assets/chain.json`](public/assets/chain.json).

### A real rejected cheat on mainnet

Every step of the protocol has run on X Layer mainnet. In the **Snake Referee Cup** (tournament #2), a scripted cheater played Snake to a real score of **2** and then claimed **52** by patching the score bytes in its final machine state. A second wallet challenged the claim. The two sides then bisected the 655,361-cycle run in 20 rounds of `postMid` / `pickSide` until one cycle was left, and `proveStep` made TapeOut circuit #1 execute cycle 655,360 on chain. The circuit's result did not match the cheater's hash, so the claim was rejected (`StepExecuted.claimantRight = false`, `DisputeResolved.claimValid = false`) and the cheater's bond went to the challenger.

| Step | Call | Event(s) | Gas | Transaction |
|---|---|---|---|---|
| Buy the Snake cartridge (free) | `buy` | `Bought`, `Transfer` | 62,304 | [`0xaaebe39d…c988`](https://www.oklink.com/x-layer/tx/0xaaebe39dab3402fcf807efbf50a31a317abc63fe588e477efc30d1023c88c988) |
| Create the Snake Referee Cup | `createTournamentFromStore` | `TournamentCreated` | 568,085 | [`0x9129d420…5a4b`](https://www.oklink.com/x-layer/tx/0x9129d420a968d778e79401d37e1f3c08efc4738d6fa9abdfa95e227d5b885a4b) |
| Cheater enters | `enter` | `Entered` | 103,225 | [`0x76c00915…44cf`](https://www.oklink.com/x-layer/tx/0x76c00915d875234bdb42831cef238a4e84a2230f1d246850511825cb2fd644cf) |
| Cheater claims 52 (real score 2) | `claim` | `Claimed` | 2,033,241 | [`0xb8f42eb5…a13a`](https://www.oklink.com/x-layer/tx/0xb8f42eb5caf1265d90c0a2e76176f8d8b6f53eb22cc110e296150c996488a13a) |
| Challenger disputes it | `challenge` | `Challenged` | 159,205 | [`0xd6079650…e5e5`](https://www.oklink.com/x-layer/tx/0xd6079650a81d35fc42b9ce2604e29181e987e58104737f679a767f39cc58e5e5) |
| Bisection round 1: range [0, 655,361] | `postMid` | `MidPosted` | 71,322 | [`0x6a702848…cc93`](https://www.oklink.com/x-layer/tx/0x6a702848e43a9773f1a989b64e36cffd6de0eee8ccfe8ad7d263945dc5afcc93) |
| Challenger answers round 1 | `pickSide` | `SidePicked` | 60,069 | [`0x082ef823…dfcd`](https://www.oklink.com/x-layer/tx/0x082ef8230f5689b271d78a6170f599afb884adf19b2c922c82b89ddfaaacdfcd) |
| … 18 more rounds … | `postMid` / `pickSide` | | ~54k / ~60k each | [Arcade contract](https://www.oklink.com/x-layer/address/0x852dd106E3c8e8e64c55F31CB52426cf5863896a) |
| Bisection round 20: range [655,359, 655,361] | `postMid` | `MidPosted` | 54,222 | [`0x1fa0d73f…ba9b`](https://www.oklink.com/x-layer/tx/0x1fa0d73f4ea44ebf64325a879fa58e8b3bd7e4c65a37678379cbd93dfb63ba9b) |
| Challenger answers round 20: one cycle left | `pickSide` | `SidePicked` | 60,058 | [`0x911fcd43…e271`](https://www.oklink.com/x-layer/tx/0x911fcd43665beb6dcc607298f80bee5abd49d6b91a021318014bdbc2f3b3e271) |
| **TapeOut circuit runs cycle 655,360; claim rejected** | `proveStep` | `StepExecuted`, `DisputeResolved` | 7,240,707 | [`0xf3b4fa40…a298`](https://www.oklink.com/x-layer/tx/0xf3b4fa4047b06d0cc92d4e0d93f8508d20a2b55daf317d5ab8720780056ca298) |
| Finalize the Referee Cup: no valid score, so the cup closes with no winner | `finalize` | `Finalized` | 63,527 | [`0x08ac1016…b4b2`](https://www.oklink.com/x-layer/tx/0x08ac1016c492c52cb37219fa62928225f986e8c775af55de8217a5fb9adfb4b2) |
| Challenger withdraws the cheater's bond plus its own | `withdraw` | | 28,540 | [`0xf29a141a…026a`](https://www.oklink.com/x-layer/tx/0xf29a141a86e95423003085f80260242609f26ea5c80f8c127d5b7ff1dbf5026a) |

This cup used a 1-wei bond so the whole dispute could run cheaply. The flow is the same at any bond size.

### Other mainnet transactions

| Step | Call | Transaction |
|---|---|---|
| Tape out the 6502 as circuit #1 | TapeOut factory | [`0xf1a0229c…2e56`](https://www.oklink.com/x-layer/tx/0xf1a0229cef3e793ba33764f205caf08416684225edb65660614957f5c4402e56) |
| Publish a cartridge (14 published) | `publish` | [`0xd70a151a…8232`](https://www.oklink.com/x-layer/tx/0xd70a151ac881838b65e31e3b3149d23608d2f83272916319af0cd3490b778232) |
| Create NAND Fighter Cup #1 | `createTournamentFromStore` | [`0xac6cdd30…f28c`](https://www.oklink.com/x-layer/tx/0xac6cdd30993de25f7f94c4920cd69b15282e8ab212bffb16ab76b5f145d5f28c) |
| Create Demo Cup from a store cartridge | `createTournamentFromStore` | [`0x4a55895e…8bf5`](https://www.oklink.com/x-layer/tx/0x4a55895e1134fabb7ce7dcc516fb4e17a6617fb3e2860ba661599ebcd8778bf5) |
| Enter Cup #1 | `enter` | [`0x609b34a0…1abc4`](https://www.oklink.com/x-layer/tx/0x609b34a018f0039a3bb94f0b51b3087baeb283d79ce9d9c70031f63ace51abc4) |
| Claim a score in Cup #1 with a 0.0002 OKB bond | `claim` | [`0x7414e8ce…66e3`](https://www.oklink.com/x-layer/tx/0x7414e8ce70e346fc552786df3723b36f75bf37242bda0f832a3129c0171966e3) |
| Finalize Demo Cup | `finalize` | [`0xd2e9e4f6…f46e`](https://www.oklink.com/x-layer/tx/0xd2e9e4f697bc500e3b635f1d092f0d4804cca8b353be485a35bee561856bf46e) |
| Withdraw credit | `withdraw` | [`0xe1216c8e…03aa`](https://www.oklink.com/x-layer/tx/0xe1216c8ed733f3517a0d1166d78befa3d6bd68ef331ffa6b1d5b9d18c98503aa) |

## How it uses TapeOut

| TapeOut capability | Used for |
|---|---|
| **Processor + circuit tape-out** | The entire 6502 is one circuit (#1) on our own processor, created with `createCPU`, with the NAND and LATCH cells minted and the netlist taped out. |
| **On-chain `step` execution** | `Tape6502Arcade.proveStep` calls the circuit's `step` to execute the single disputed cycle and settle the tournament claim. |
| **NAND / LATCH transistors** | The netlist uses only TapeOut's two primitives: 2,978 NAND gates and 143 latches. |
| **On-chain data in the browser** | "Check this cycle on X Layer" calls `step` from the player's browser through the `/rpc` relay and compares the result bit for bit with the local simulator. |

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI[Next.js app<br/>games · tournaments · store · studio]
        SIM[tapecpu.ts<br/>gate-level netlist simulator]
        VDP[display chip<br/>read-only renderer]
        W[OKX Wallet / EIP-1193]
        UI --> SIM --> VDP
        UI --> W
    end
    subgraph Server[Render · Next.js route handlers]
        RPC["/rpc relay (read-only)"]
        MCP["/mcp/u/:key MCP server"]
    end
    subgraph XLayer[X Layer mainnet]
        ARC[Tape6502Arcade]
        STORE[Tape6502Cartridges]
        CIR[TapeOut circuit #1<br/>6502 netlist]
    end
    WT[watchtower.mjs<br/>referee bot]
    UI --> RPC --> XLayer
    W -->|signed txs| ARC & STORE
    ARC -->|proveStep → step| CIR
    ARC -->|createTournamentFromStore| STORE
    AI[Claude · ChatGPT · Cursor] --> MCP
    WT --> ARC
```

- **Frontend:** Next.js 16 App Router, React 19, strict TypeScript, ethers v6. Pages are server-rendered with on-chain data and hydrate into the live console.
- **Simulator:** `src/lib/engine/tapecpu.ts` evaluates the exact taped-out netlist, about 150k CPU cycles per second in a browser tab.
- **Server:** stateless route handlers. `/rpc` relays read-only JSON-RPC to X Layer, and `/mcp` hosts the AI connector. MCP links are derived from the wallet address and `MCP_SECRET`, so no database is needed.
- **Contracts:** Solidity (Foundry). Wallets sign every state change; the server never holds keys.

## The chip

| | |
|---|---|
| Source core | [Arlet/verilog-6502](https://github.com/Arlet/verilog-6502) (submodule `hw/verilog-6502`) |
| Synthesis | Yosys + ABC to NAND and DFF (`hw/synth.ys`), then `tools/blif2tape.mjs` to TapeOut's netlist format |
| Netlist | 2,978 NAND + 143 LATCH, about 21.4 KB on chain ([`netlist/cpu.tape.json`](netlist/cpu.tape.json)) |
| Interface | 12 inputs (reset, `DI[0..7]`, IRQ, NMI, RDY), 25 outputs (`AB[0..15]`, `DO[0..7]`, WE). One `step` = one clock |
| Verification | Passes [Klaus Dormann's 6502 functional test](https://github.com/Klaus2m5/6502_65C02_functional_tests) (96M cycles) on the gate-level netlist |
| Tape-out cost (measured on a fork) | 0.1512 BEM (0.1 processor + 0.0312 transistors + 2 × 0.01 mint fee) and 0.0014 OKB (fee + 9.0M gas) |

## The console

| Address | Purpose |
|---|---|
| `$0200–$05FF` | 32×32 screen, one byte per pixel, 16 colours |
| `$0600–$060F` | Display chip. Writing `1` to `$0600` switches to sprite mode (256×256, drawn by `src/lib/engine/vdp.ts`). It only reads memory, so verification is unaffected |
| `$0900` | Cartridge entry point (up to 62,720 bytes) |
| `$F0–$F3` | Seed |
| `$F8/$F9` | Score |
| `$FA` | Game-over flag |
| `$FD` | Frame counter |
| `$FE` / `$FF` | Key press count / last key |

Cartridges are written in 6502 assembly against [`games/console.inc`](games/console.inc). See [DEVKIT.md](DEVKIT.md) for the full guide and [`games/template.s`](games/template.s) (Gem Dash) for the starter cartridge.

## Build with an AI agent (MCP)

Connect a wallet in **Studio → Build with an AI agent** to get a personal Streamable HTTP endpoint at `https://tape6502.leofranklin.me/mcp/u/<key>`. Add it to Claude, ChatGPT, Claude Code or Cursor.

| Tool | What it does |
|---|---|
| `get_devkit` | Memory map, input, display chip modes, rules for verifiable scores, and the starter cartridge |
| `assemble` | Assembles 6502 source (ca65-compatible) and returns the size or errors with line numbers |
| `run_cartridge` | Runs the cartridge on the gate-level chip and returns the score, game-over flag and a PNG of the screen |
| `publish_cartridge` | Sends the game to the developer's Studio as a draft. Nothing is listed until the developer signs with their own wallet |

A `SKILL.md` agent skill and [`/llms.txt`](https://tape6502.leofranklin.me/llms.txt) are also provided.

## Getting started

**Prerequisites:** Node 18+. To rebuild the chip and cartridges: `pip install yowasp-yosys`, `cc65`, `gcc` and [Foundry](https://getfoundry.sh).

```bash
git clone --recurse-submodules https://github.com/LeoFranklin015/tape6502.git
cd tape6502
npm ci
npm run dev                 # http://localhost:3000, reads X Layer mainnet through /rpc
```

The netlist, cartridge binaries and ABIs are committed under `public/assets/`, so the app runs without the hardware toolchain. To rebuild everything from the Verilog:

```bash
git submodule update --init
make all                    # synthesize, build netlist, assemble cartridges, build contracts, copy web assets
npm run build && npm start  # production server (honours PORT)
```

### Environment

| Variable | Default | Purpose |
|---|---|---|
| `RPC_URL` | `https://rpc.xlayer.tech` | Upstream for the `/rpc` relay |
| `PUBLIC_URL` | — | Absolute URL for share links and X cards |
| `MCP_SECRET` | — | Derives per-wallet MCP links |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | — | Optional: keep queued MCP drafts across restarts |

### Deploy

[`render.yaml`](render.yaml) deploys the app to Render (`npm ci && npm run build`, then `npm start`).

### Run on a local fork

```bash
anvil --fork-url https://rpc.xlayer.tech --chain-id 196                      # local X Layer fork
RPC=http://localhost:8545 CHAIN_RPC=/rpc PRIVATE_KEY=... tools/tapeout.sh     # tape out the CPU
WINDOW=120 TURN=60 node tools/deploy-arcade.mjs                                # deploy arcade + open a tournament
RPC_URL=http://localhost:8545 npm start                                        # site proxied to the fork
tools/fork-demo.sh                                                             # demo wallets, referee bot, "Send a cheater"
```

## Testing and verification

| Command | What it checks |
|---|---|
| `make test` | Browser simulator vs native C simulator, in-browser assembler vs ca65 on every cartridge, gameplay bots for every cartridge, two-player and board modes, and the MCP server |
| `make test-klaus` | Klaus Dormann's full 6502 functional test on the gate-level netlist (96M cycles, about 2 min) |
| `make test-chain` | Asks the taped-out circuit to compute cycles and compares them bit for bit with the simulator |
| `make test-arcade` | End to end on a fork: tournament, honest and cheating claims, two disputes settled by one on-chain cycle, payout, plus the store |
| `npm run lint` / `npm run typecheck` | ESLint and `tsc --noEmit` |

Results from a mainnet-fork run: the TapeOut circuit matches the browser at 12 points of a game, a faked score (claimed 52, real 2) is rejected on chain, and an honest score survives a wrongful challenge and is paid out.

## Repository layout

```
contracts/src/       Tape6502Arcade.sol (tournaments, disputes, prizes) · Tape6502Cartridges.sol (store)
hw/                  Yosys synthesis script and the verilog-6502 submodule
netlist/             cpu.tape.json, the netlist taped out on X Layer
games/               13 cartridges in 6502 assembly + console.inc memory map
src/app/             Next.js pages and route handlers (/rpc, /mcp, /llms.txt, /embed)
src/lib/engine/      netlist simulator, console bus and replay, assembler, display chip, on-chain cycle check
src/lib/server/      RPC relay, chain reads, MCP server
src/components/      UI: Pocket, player, tournaments, store, studio
tools/               blif2tape, tape2c, tape-out and deploy scripts, watchtower referee
test/                native runners, cross-checks, gameplay bots, end-to-end fork tests
```

## Business model

| Who | Value | Revenue |
|---|---|---|
| **Players** | Win OKB on skill in tournaments that bots can't steal | Free entry, gas only |
| **Sponsors** | Bot-free prize cups and quests to promote a game or community | 5% platform fee on prize pools |
| **Developers** | Publish games to an on-chain store from Studio or an AI agent | 85% of each sale to the developer, 15% to the platform |

## Roadmap

- Seasonal leaderboards and recurring sponsored cups with X Layer ecosystem partners
- Larger cartridges and richer display-chip modes on the same taped-out CPU
- Hosted referee network so every tournament has independent watchtowers
- Bringing the same verify-by-cycle model to other circuits beyond the 6502

---

<p align="center">
  <img src="docs/img/icon.svg" alt="" width="48"><br>
  <sub>Built for the OKX X Layer Build X Series · TapeOut Accelerate</sub>
</p>
