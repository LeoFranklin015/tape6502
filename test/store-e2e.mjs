// Cartridge store on the X Layer mainnet fork: publish, buy with the 85/15 split, supply cap, transfers, withdrawals,
// and a tournament created from a store cartridge that verifies against the exact published ROM.
import fs from 'fs';
import { ethers } from 'ethers';

const provider = new ethers.JsonRpcProvider(process.env.RPC || 'http://localhost:8545');
const chain = JSON.parse(fs.readFileSync('public/assets/chain.json'));
const load = (n) => JSON.parse(fs.readFileSync(`contracts/out/${n}.sol/${n}.json`));
const [owner, dev, alice, bob] = await Promise.all([0, 1, 2, 3].map((i) => provider.getSigner(i)));
// Anvil's well-known keys carry EIP-7702 sweeper delegations on mainnet; clear them so payouts stay put.
for (const s of [owner, dev, alice, bob]) await provider.send('anvil_setCode', [await s.getAddress(), '0x']);
const deploy = async (a, s, ...args) => (await new ethers.ContractFactory(a.abi, a.bytecode.object, s).deploy(...args)).waitForDeployment();
const expectRevert = async (p, why) => { try { await (await p).wait(); } catch (e) { if (!String(e.shortMessage || e.message).includes(why)) throw e; return; } throw new Error(`expected revert: ${why}`); };
const ok = (c, msg) => { if (!c) throw new Error(msg); console.log('  ok', msg); };

const store = await deploy(load('Tape6502Cartridges'), owner);
const arcade = await deploy(load('Tape6502Arcade'), owner, chain.circuits, chain.circuitId);
const rom = fs.readFileSync('games/build/template.bin');
const price = ethers.parseEther('0.01');

await expectRevert(store.connect(dev).publish('', rom, price, 2), 'bad name');
await expectRevert(store.connect(dev).publish('Huge', new Uint8Array(0xF600), price, 2), 'bad rom');
await (await store.connect(dev).publish('Gem Dash', rom, price, 2)).wait();
const c = await store.cart(0);
ok(c.dev === (await dev.getAddress()) && c.name === 'Gem Dash' && c.romHash === ethers.keccak256(rom) && Number(c.romSize) === rom.length, 'published with ROM hash and size');
ok(ethers.getBytes(await store.romOf(0)).length === rom.length && (await store.balanceOf(0, dev)) === 1n, 'ROM readable on chain; developer holds a copy');

await expectRevert(store.connect(alice).buy(0, { value: price - 1n }), 'wrong price');
await (await store.connect(alice).buy(0, { value: price })).wait();
await (await store.connect(bob).buy(0, { value: price })).wait();
await expectRevert(store.connect(bob).buy(0, { value: price }), 'sold out');
ok((await store.balanceOf(0, alice)) === 1n && (await store.cart(0)).sold === 2n, 'two sales, supply cap of 2 enforced');
const devCredit = await store.credit(dev), feeCredit = await store.credit(owner);
ok(devCredit === price * 2n * 85n / 100n && feeCredit === price * 2n * 15n / 100n, `split ${ethers.formatEther(devCredit)} OKB developer / ${ethers.formatEther(feeCredit)} OKB platform`);
const before = await provider.getBalance(dev);
const wr = await (await store.connect(dev).withdraw()).wait();
ok((await provider.getBalance(dev)) - before + wr.gasUsed * wr.gasPrice === devCredit && (await store.credit(dev)) === 0n, 'developer withdrew earnings');

await (await store.connect(alice).transfer(0, await bob.getAddress(), 1)).wait();
ok((await store.balanceOf(0, alice)) === 0n && (await store.balanceOf(0, bob)) === 2n, 'cartridge resold / transferred');
await expectRevert(store.connect(alice).transfer(0, await bob.getAddress(), 1), 'revert');

const now = (await provider.getBlock('latest')).timestamp;
const rc = await (await arcade.connect(bob).createTournamentFromStore('Gem Dash Open', await store.getAddress(), 0, now - 5, now + 3600, 600, 300,
  ethers.parseEther('0.0002'), { value: ethers.parseEther('0.01') })).wait();
const tid = arcade.interface.parseLog(rc.logs.find((l) => l.address === arcade.target)).args.tid;
ok(ethers.hexlify(await arcade.cartOf(tid)) === ethers.hexlify(rom), 'tournament runs the exact published ROM');
ok((await arcade.cartStore(tid)) === store.target && (await arcade.storeCartId(tid)) === 1n, 'tournament records store and cartridge id');
await expectRevert(arcade.createTournamentFromStore('x', await store.getAddress(), 9, now, now + 60, 600, 300, 1, { value: 1 }), 'revert');
const er = await (await arcade.connect(alice).enter(tid)).wait();
ok(arcade.interface.parseLog(er.logs[0]).name === 'Entered', 'players can enter the store tournament for free');
console.log('STORE E2E PASS');
