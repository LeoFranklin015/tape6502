// A plain-text guide to the site for AI assistants and crawlers (llmstxt.org format).
import { CARTS } from '@/lib/engine/carts';
import { HELP } from '@/lib/games';
import { CHAIN, CHIP_FACTS, SITE_URL, TAPEOUT_TX, addressUrl, txUrl } from '@/lib/site';

export const dynamic = 'force-static';

const body = (): string => `# Tape6502

> A 6502 CPU built from ${CHIP_FACTS.nand.toLocaleString('en-US')} TapeOut NAND gates and ${CHIP_FACTS.latch} latches, taped out on X Layer mainnet (chain ${CHAIN.chainId}). Visitors play original games on the gate-level chip in the browser, enter free on-chain tournaments, and any disputed score is settled by running the disputed CPU cycle on the taped-out circuit on chain.

## How it works
- The browser simulates the same NAND/LATCH netlist that is taped out on X Layer, at a fixed clock of 150 kHz.
- Tournament entry is free (gas only). The chain picks the random seed at entry, so runs cannot be practised in advance.
- Every input is recorded by CPU cycle. A score is claimed with a bond and can be challenged during the challenge window.
- A challenge is narrowed by bisection to one CPU cycle, which the TapeOut circuit executes on X Layer. The losing side forfeits its bond.
- Cartridges are sold in an on-chain store. ROMs are stored on chain and 85% of every sale goes to the developer.

## Pages
- [Home](${SITE_URL}/): what the chip is, the mainnet contracts and a recorded dispute.
- [Games](${SITE_URL}/games): all ${CARTS.length} cartridges, playable in the browser.
- [Tournaments](${SITE_URL}/tournaments): open tournaments with prizes, entry and leaderboards.
- [Store](${SITE_URL}/store): cartridges published on X Layer.
- [Studio](${SITE_URL}/studio): write 6502 assembly, run it on the gate-level chip, publish it or sponsor a tournament.

## Games
${CARTS.map((c) => `- [${c.title}](${SITE_URL}/games/${c.id}): ${c.genre}${c.two ? ', 1 or 2 players' : ''}. ${HELP[c.id]?.hint ?? ''}`).join('\n')}

## For developers and AI agents
- [Cartridge guide (SKILL.md)](${SITE_URL}/assets/devkit/SKILL.md): memory map, input, display modes and the rules for verifiable scores.
- MCP server: a developer connects a wallet in the Studio to get a personal Streamable HTTP link at ${SITE_URL}/mcp/u/<key>. Tools: get_devkit, assemble, run_cartridge (runs on the gate-level chip and returns score, game-over flag and a screenshot) and publish_cartridge (sends a draft to the developer, who signs the store listing with their wallet).
- Read-only JSON-RPC relay to X Layer: POST ${SITE_URL}/rpc (eth_, net_ and web3_ methods only).

## Mainnet contracts (X Layer, chain ${CHAIN.chainId})
- TapeOut processor (circuit id ${CHAIN.circuitId}): [${CHAIN.circuits}](${addressUrl(CHAIN.circuits!)})
- Arcade (tournaments and disputes): [${CHAIN.arcade}](${addressUrl(CHAIN.arcade!)})
- Cartridge store: [${CHAIN.store}](${addressUrl(CHAIN.store!)})
- Tape-out transaction: [${TAPEOUT_TX}](${txUrl(TAPEOUT_TX)})
`;

export function GET(): Response {
  return new Response(body(), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
