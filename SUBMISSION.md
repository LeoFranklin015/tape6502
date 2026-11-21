# Tape6502: a NAND-gate 6502 console on X Layer (submission draft)

**One line:** the CPU of the NES and Apple II, rebuilt from 2,978 NAND gates and 143 LATCH cells, taped out as one TapeOut circuit, running cheat-proof game tournaments in which the chip on X Layer is the referee.

## Problem
Online skill tournaments and play-to-earn quests are overrun by bots and edited scores. Organizers either trust a game server or pay for manual review, and prize sponsors cannot audit either.

## Product
- **Console:** a browser console that runs our taped-out 6502 netlist gate by gate (about 200k cycles/s) with a homebrew cartridge, NAND Snake.
- **Fair seeds:** every tournament run starts from a seed the contract picks at entry.
- **Verified scores:** a score is a claim backed by a bond. Anyone can challenge it. A bisection game narrows the disagreement to a single clock cycle, and the TapeOut circuit executes that cycle on X Layer to decide who is right. Honest scores cost about 2M gas; cheaters lose their bond.
- **Referee bot:** replays every claim automatically and challenges wrong ones.

## How TapeOut and X Layer are used
| Piece | On chain |
|---|---|
| 6502 CPU | Own processor (createCPU), NAND/LATCH minted, netlist taped out as one circuit: `<processor address>`, circuit `<id>` |
| Dispute resolution | `Tape6502Arcade.proveStep` calls the circuit's `step` to execute the disputed cycle |
| Tournaments, bonds, prizes | `Tape6502Arcade` on X Layer: `<arcade address>` |
| Console check | "Check current cycle on X Layer" calls `step` from the browser and compares it bit for bit |

## Verification done
- Klaus Dormann 6502 functional test passes on the gate-level netlist (96M cycles).
- Browser simulator and native simulator agree on recorded games.
- On a fork of X Layer mainnet: the real TapeOut circuit matches the browser at 12 points of a game; a tournament end-to-end test rejects a faked score (claimed 52, real 2) and confirms an honest one after a wrongful challenge, then pays the winner.

## Users, acquisition, revenue, retention
- **Users:** players (free entry), sponsors who want bot-free quests and tournaments, and 6502 homebrew developers.
- **Acquisition:** sponsored tournaments with X Layer projects and the TapeOut community, plus the retro and homebrew scene.
- **Revenue:** 5% of tournament prize pools (implemented); later, sponsor tournament hosting fees and paid cartridge listings.
- **Retention:** seasonal leaderboards, new cartridges on the same chip.

## Links
- Console: `<access link>`
- Demo video: `<link>`
