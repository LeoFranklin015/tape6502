// Deploy Tape6502Arcade and open a tournament. Updates web/assets/chain.json.
// RPC=<rpc> [PRIVATE_KEY=<key>] [DAYS=7 WINDOW=600 TURN=300 BOND=0.0002 PRIZE=0.01 NAME=...] node tools/deploy-arcade.mjs
import fs from 'fs';
import { ethers } from 'ethers';

const env = process.env;
const provider = new ethers.JsonRpcProvider(env.RPC || 'http://localhost:8545');
const signer = env.PRIVATE_KEY ? new ethers.Wallet(env.PRIVATE_KEY, provider) : await provider.getSigner(0);
const chainPath = 'web/assets/chain.json';
const chain = JSON.parse(fs.readFileSync(chainPath));
const art = JSON.parse(fs.readFileSync('contracts/out/Tape6502Arcade.sol/Tape6502Arcade.json'));
fs.writeFileSync('web/assets/arcade.abi.json', JSON.stringify(art.abi));

let arcade;
if (chain.arcade && !env.REDEPLOY) arcade = new ethers.Contract(chain.arcade, art.abi, signer);
else {
  arcade = await (await new ethers.ContractFactory(art.abi, art.bytecode.object, signer).deploy(chain.circuits, chain.circuitId)).waitForDeployment();
  chain.arcade = await arcade.getAddress();
  console.log('deployed arcade', chain.arcade);
}
const now = (await provider.getBlock('latest')).timestamp;
const cart = fs.readFileSync(`games/build/${env.CART || 'fight'}.bin`);
const rc = await (await arcade.createTournament(env.NAME || 'NAND Fighter Cup #1', cart, now - 5, now + Math.round(+(env.DAYS || 7) * 86400),
  +(env.WINDOW || 600), +(env.TURN || 300), ethers.parseEther(env.BOND || '0.0002'), { value: ethers.parseEther(env.PRIZE || '0.01') })).wait();
chain.tournamentId = Number(arcade.interface.parseLog(rc.logs.find((l) => l.address.toLowerCase() === chain.arcade.toLowerCase())).args.tid);
chain.arcadeBlock = chain.arcadeBlock || rc.blockNumber;
fs.writeFileSync(chainPath, JSON.stringify(chain, null, 2) + '\n');
console.log('tournament', chain.tournamentId, 'created; chain.json updated');
