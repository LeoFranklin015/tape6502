# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: Vite multi-page build over the existing vanilla ES modules (no UI framework runtime). Chosen because the console, Studio and gate-level simulator are already plain ESM + canvas, and Vite outputs static files that can be hosted on X Layer DeWEB or any static host.

## Users

- **Hackathon judges (X Layer + TapeOut team), primary.** Evaluating ~32 Build X entries on user value, innovation, ecosystem integration, readiness and a ≤3 min demo. They know TapeOut circuits and X Layer deeply, have little time per entry, and need to see the TapeOut integration working, not described.
- **Game developers, secondary.** People who might write a 6502 cartridge, publish it on chain, and earn from sales and sponsored tournaments.

## Product Purpose

Tape6502 is a game console whose CPU is a real 6502 synthesised into TapeOut NAND/LATCH gates and taped out as one circuit on X Layer. The browser runs that exact netlist. Tournament scores are optimistic claims with a bond; any challenger can dispute, a bisection game narrows the disagreement to one CPU cycle, and the TapeOut circuit executes that cycle on chain to decide who lied. Success: a visitor plays NAND Fighter within seconds and understands that every tournament score can be proven by the chip.

## Positioning

"TapeOut proved a CPU can run on chain. We turned it into a console and a cheat-proof tournament platform." Not a CPU demo and not a retro emulator: the only console where the referee is the chip itself. Proves deterministic rule-following execution, never that a human played.

## Operating Context

Judges open a public link from the submission form or an X post, often on a laptop, sometimes a phone. Players arrive from X posts / player cards. Developers use Cartridge Studio (in-browser assembler) or ca65 + the dev kit, then publish to the cartridge store.

## Capabilities and Constraints

- Built: 6502 netlist (2,978 NAND + 143 LATCH, 21.4 KB), passes Klaus Dormann functional test; browser gate-level sim at ~150 kHz; 5 original cartridges (NAND Fighter, Gate Stack, NAND Snake, Gate Rain, Gem Dash starter); browser-only display chip (256×256 sprites, score logic stays CPU-authoritative); Tape6502Arcade (tournaments, bonds, bisection disputes settled by the TapeOut circuit, entry cap 3, real-time limit, 5% prize fee); Tape6502Cartridges store (85% dev / 15% platform, owned balances, not ERC-721/1155); Cartridge Studio; embed/X player.
- Deployment state: live on X Layer mainnet (chain 196). Processor 0x7fb561c16e62d0135e366e2a0e38351979af1b0d, circuit ID 1; arcade 0x852dd106E3c8e8e64c55F31CB52426cf5863896a; store 0x547C38A4F6BE450E61632C566E8DBCAc30BA83E6 (13 cartridges); tournament #0 open. Disputes were exercised on a local fork; don't claim mainnet disputes until one happens.
- Routes (Next.js on Render): `/` landing, `/games`, `/games/[id]`, `/tournaments`, `/tournaments/[id]`, `/store`, `/store/[id]`, `/studio`, `/embed/[id]`; old `.html` links redirect.
- Games are original; no Nintendo/Capcom or other third-party IP.

## Brand Commitments

Name "Tape6502". Game names NAND Fighter, Gate Stack, NAND Snake, Gate Rain, Gem Dash. NAND-gate moon motif inside NAND Fighter. Must not copy EmberWorld's (or any other entry's) art, palette, or text.

## Evidence on Hand

- Live gate-level simulation running in the page (real cycle and NAND-evaluation counts).
- NAND Fighter display-chip renders (`src/lib/engine/vdp.ts`), thumbnails in `public/assets/thumbs/`.
- Fork dispute test results: cheater claims 52 (real 2) → 19 bisection rounds → TapeOut executes 1 cycle (~7.2M gas) → rejected; honest claim survives 21 rounds and is paid.
- Absent, never fabricate: users, sponsors, partners, revenue, mainnet addresses, press, testimonials.

## Product Principles

1. Show the chip working; never just describe it.
2. Play first, explain second: the first action is a game.
3. Every claim on the page is true today or labelled as next.
4. The platform (store, Studio, tournaments) is the product; the console is its demo.
