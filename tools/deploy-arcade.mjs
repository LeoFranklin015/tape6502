// Deploy Tape6502Arcade and the Tape6502Cartridges store, publish the built-in cartridges, and open a tournament
// on a store cartridge. Updates public/assets/chain.json.
// RPC=<rpc> [PRIVATE_KEY=<key>] [REDEPLOY=1] [CART=fight DAYS=7 WINDOW=600 TURN=300 BOND=0.0002 PRIZE=0.001 NAME=...] node tools/deploy-arcade.mjs
import fs from 'fs';
import { ethers } from 'ethers';

const env = process.env;
const provider = new ethers.JsonRpcProvider(env.RPC || 'http://localhost:8545');
// Legacy gas price (X Layer: base fee + 1 wei); ethers would otherwise add a 1 gwei tip, 50x the fee.
const gasPrice = BigInt(env.GAS_PRICE || await provider.send('eth_gasPrice', []));
provider.getFeeData = async () => new ethers.FeeData(gasPrice, null, null);
const signer = env.PRIVATE_KEY ? new ethers.Wallet(env.PRIVATE_KEY, provider) : await provider.getSigner(0);
const chainPath = 'public/assets/chain.json';
const chain = JSON.parse(fs.readFileSync(chainPath));
const load = (n) => JSON.parse(fs.readFileSync(`contracts/out/${n}.sol/${n}.json`));
const art = load('Tape6502Arcade'), storeArt = load('Tape6502Cartridges');
fs.writeFileSync('public/assets/arcade.abi.json', JSON.stringify(art.abi));
fs.writeFileSync('public/assets/store.abi.json', JSON.stringify(storeArt.abi));
const deploy = async (a, ...args) => (await new ethers.ContractFactory(a.abi, a.bytecode.object, signer).deploy(...args)).waitForDeployment();

// the built-in catalog, as published by the Tape6502 team: [cartridge file, store name, price in OKB, supply (0 = unlimited)]
const CATALOG = [['fight', 'NAND Fighter', '0.002', 1000], ['stack', 'Gate Stack', '0.001', 0], ['snake', 'Snake', '0', 0],
  ['rain', 'Gate Rain', '0', 0], ['template', 'Gem Dash', '0', 0],
  ['breaker', 'Gate Breaker', '0', 0], ['invaders', 'Gate Invaders', '0.001', 0], ['maze', 'Gate Chase', '0.001', 0],
  ['volley', 'Gate Volley', '0', 0], ['tanks', 'Gate Tanks', '0.001', 0],
  ['climber', 'Gate Climber', '0.001', 0], ['four', 'Gate Four', '0', 0], ['reversi', 'Gate Reversi', '0', 0]];

let arcade, store;
if (chain.arcade && !env.REDEPLOY) arcade = new ethers.Contract(chain.arcade, art.abi, signer);
else {
  arcade = await deploy(art, chain.circuits, chain.circuitId);
  chain.arcade = await arcade.getAddress();
  chain.arcadeBlock = await provider.getBlockNumber();
  console.log('deployed arcade', chain.arcade);
}
if (chain.store && !env.REDEPLOY) {
  store = new ethers.Contract(chain.store, storeArt.abi, signer);
  for (const [file, name, price, supply] of CATALOG.slice(Number(await store.cartCount()))) {
    await (await store.publish(name, fs.readFileSync(`games/build/${file}.bin`), ethers.parseEther(price), supply)).wait();
    console.log(`published ${name} at ${price} OKB`);
  }
} else {
  store = await deploy(storeArt);
  chain.store = await store.getAddress();
  chain.storeBlock = await provider.getBlockNumber();
  console.log('deployed cartridge store', chain.store);
  for (const [file, name, price, supply] of CATALOG) {
    await (await store.publish(name, fs.readFileSync(`games/build/${file}.bin`), ethers.parseEther(price), supply)).wait();
    console.log(`published ${name} at ${price} OKB`);
  }
}
const cartId = CATALOG.findIndex(([f]) => f === (env.CART || 'fight'));
const now = (await provider.getBlock('latest')).timestamp;
const rc = await (await arcade.createTournamentFromStore(env.NAME || 'NAND Fighter Cup #1', chain.store, cartId, now - 5,
  now + Math.round(+(env.DAYS || 7) * 86400), +(env.WINDOW || 600), +(env.TURN || 300), ethers.parseEther(env.BOND || '0.0002'),
  { value: ethers.parseEther(env.PRIZE || '0.001') })).wait();
chain.tournamentId = Number(arcade.interface.parseLog(rc.logs.find((l) => l.address.toLowerCase() === chain.arcade.toLowerCase())).args.tid);
fs.writeFileSync(chainPath, JSON.stringify(chain, null, 2) + '\n');
console.log('tournament', chain.tournamentId, 'created on store cartridge', cartId, '; chain.json updated');
