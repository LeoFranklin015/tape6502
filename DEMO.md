# Demo video script (3 minutes)

| Time | Screen | Voice-over |
|---|---|---|
| 0:00–0:15 | Console with Snake running, NAND counter climbing | "This is a 6502, the CPU of the NES and the Apple II. Except this one is 2,978 NAND gates, taped out as a single circuit on X Layer." |
| 0:15–0:35 | Chip panel: NAND/LATCH counts, 21 KB netlist, Klaus test pass, processor address | "We synthesized a real 6502 core down to NAND and LATCH, the only two cells TapeOut has. It passes the standard 96-million-cycle 6502 test suite, gate for gate." |
| 0:35–0:55 | Click "Check current cycle on X Layer": log shows match | "Your browser simulates every gate. At any moment, we can hand the exact chip state to the circuit on X Layer, and it computes the same next cycle, bit for bit." |
| 0:55–1:10 | Switch to Gate Rain, play a few seconds | "It's a console: any 6502 program is a cartridge. Here's a second game on the same chip." |
| 1:10–1:40 | Enter tournament (free), seed from the chain, play Snake, submit score; it appears on the leaderboard | "Tournaments are free to enter. The contract picks your random seed, you play, and you claim your score with a small bond." |
| 1:40–2:20 | Click "Send a cheater": fake 42 appears, status counts down "Disputed: N cycles left" to "Executing 1 cycle on chain", then struck out as Rejected | "Here's a bot claiming 42 when it really scored 2. Our referee replays every claim. It challenges, and the two sides halve the game until one clock cycle is left. That cycle runs on the TapeOut circuit on X Layer, and the chip decides. The cheater loses its bond." |
| 2:20–2:40 | Share on X button, embed player | "Scores are shareable on X, and the console embeds anywhere." |
| 2:40–3:00 | Slide: users, revenue, roadmap | "Projects sponsor bot-proof tournaments and pay a 5% prize-pool fee. Next: more cartridges from 6502 homebrew developers, sponsored quests, and the same chip-as-referee for any onchain game." |

**Before recording:** `anvil --fork-url https://rpc.xlayer.tech --chain-id 196` (or mainnet once live), `WINDOW=120 TURN=60 node tools/deploy-arcade.mjs`, `tools/fork-demo.sh`.
