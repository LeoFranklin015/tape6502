# Tape6502 dev kit: make a game for the NAND-gate console

A cartridge is a raw 6502 binary that loads and starts at `$0900`. It runs on the same NAND/LATCH netlist that is taped out on X Layer, so any score your game writes can be verified on chain.

## Fastest path: no install
1. Open the **Studio** (`/studio`). It starts with the template game, Gem Dash.
2. Edit, press **Run** (Ctrl+Enter). Errors are listed with line numbers; click one to jump to it.
3. **Play on the game page** opens your build at `/games/local`; **Publish to the store** in the Studio lists it on chain.

## With an AI coding agent
The Studio's "Build with an AI agent" panel has a `SKILL.md` download (this guide in agent-skill format) and, once you connect a wallet, your own MCP link (`/mcp/u/<key>`, Streamable HTTP) for Claude, ChatGPT, Claude Code or Cursor. Tools: `get_devkit`, `assemble`, `run_cartridge` (score, game over and a screenshot from the gate-level chip) and `publish_cartridge`, which sends the game to your Studio; it goes on sale only when you sign the listing with your wallet. Server: `src/lib/server/mcp.ts` (route `src/app/mcp/[...path]/route.ts`), tested by `test/mcp.mjs`.

## Local path
```
cp games/template.s games/mygame.s
node tools/run-cart.mjs games/mygame.s --cycles 900000 --keys 200000:d,250000:s --out mygame.bin
```
`tools/run-cart.mjs` assembles with the same assembler as the Studio (`src/lib/engine/asm.ts`, no cc65 needed), runs the cartridge on the gate-level CPU, and prints the screen, display-chip registers, score and game-over flag. `--keys cycle:key` presses keys (`w a s d space`) at given cycles; `--seed` sets the seed.
cc65 also works: `make games/build/mygame.bin` (uses `games/console.cfg`). Then drop the `.bin` (or the `.s`) on the screen at `/games/local`, or open it in the Studio.

## Memory map (`games/console.inc`)
| Address | Use |
|---|---|
| `$0900` | cartridge entry point (reset vector), up to 62,720 bytes |
| `$0200-$05FF` | 32x32 framebuffer, one byte per pixel, colour 0-15 |
| `$0600-$060F` | display chip (below) |
| `$F0-$F3` | random seed, written by the console or picked by the tournament contract |
| `$F8/$F9` | score, low/high byte. **This is what tournaments verify** |
| `$FA` | game over: non-zero ends a tournament run |
| `$FD` | frame counter (reads `cycle >> 12`, about 36/s at 150 kHz) |
| `$FE` | key press counter (+1 per press; compare to detect a new press) |
| `$FF` | last key: `'w' 'a' 's' 'd' ' '` (arrows and the D-pad map to WASD) |

Palette: 0 black, 1 white, 2 red, 3 cyan, 4 purple, 5 green, 6 blue, 7 yellow, 8 orange, 9 brown, 10 pink, 11 dark grey, 12 grey, 13 light green, 14 light blue, 15 light grey.
The console runs at a fixed 150 kHz. Runs are deterministic from (cartridge, seed, key presses by cycle), which is what makes replays and disputes possible: don't read anything else as input.

## Display chip (`src/lib/engine/vdp.ts`)
Write `1` to `VMODE` (`$0600`) to switch from the framebuffer to the 256x256 sprite renderer (currently the NAND Fighter scene). It only reads these bytes, so it never affects scores.
| Address | Meaning |
|---|---|
| `VMODE $0600` | 0 framebuffer, 1 sprite mode |
| `VTEXT $0602` | banner: 0 none, 1 `ROUND n`, 2 `FIGHT!`, 3 `K.O.` |
| `VROUND $0603` | round number shown in the HUD |
| `VHP $0604/5` | health of fighter 0 and 1, 0-12 |
| `VSPR $0608` | 2 sprites x 4 bytes: pose (0 stand/walk, 1 punch, 2 kick, 3 block, 4 hit, 5 K.O.), x (8 px units), lift (jump height, 16 px units), timer (animation phase) |

## Publish and run tournaments
- **Publish:** in the console, insert your cartridge and use *Publish the inserted cartridge* (name, price in OKB, supply; 0 = unlimited). The ROM is stored on chain in `Tape6502Cartridges`; you get a copy and **85% of every sale** (15% to Tape6502), withdrawable with `withdraw()`.
- **Tournament:** anyone can pick a published cartridge under *Sponsor a tournament* and fund a prize. `Tape6502Arcade.createTournamentFromStore` copies that exact ROM into the tournament, so every claim and dispute is checked against it. Entry is always free.
- **Template rules worth keeping:** read only `$F0-$F3`, `$FD-$FF` as inputs; keep the score at `$F8/$F9`; set `$FA` when the run ends.
