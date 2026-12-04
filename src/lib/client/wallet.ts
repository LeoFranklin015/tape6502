// OKX Wallet / injected wallet on X Layer; on a local fork demo, a funded in-browser burner wallet.
import { ethers } from 'ethers';
import { isFork, type ChainConfig } from '../engine/chain.ts';

export interface Wallet { signer: ethers.Signer; address: string; kind: string }

interface Injected extends ethers.Eip1193Provider { request(args: { method: string; params?: unknown[] }): Promise<unknown> }
declare global { interface Window { okxwallet?: Injected; ethereum?: Injected } }

export async function connectWallet(chain: ChainConfig): Promise<Wallet> {
  const fork = isFork(chain), injected = window.okxwallet || window.ethereum;
  if (fork || !injected) {
    if (!fork) throw new Error('Install OKX Wallet to play for prizes');
    const provider = new ethers.JsonRpcProvider(new URL(chain.rpc ?? '/rpc', location.href).href, chain.chainId, { staticNetwork: true, pollingInterval: 1000 });
    let key = localStorage.getItem('tape6502.burner');
    if (!key) { key = ethers.Wallet.createRandom().privateKey; localStorage.setItem('tape6502.burner', key); }
    const wallet = new ethers.Wallet(key, provider);
    if ((await provider.getBalance(wallet.address)) < ethers.parseEther('0.01'))
      await fetch('/faucet', { method: 'POST', body: JSON.stringify({ address: wallet.address }) });
    return { signer: wallet, address: wallet.address, kind: 'demo wallet (fork)' };
  }
  const hex = '0x' + (chain.chainId ?? 196).toString(16);
  try { await injected.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hex }] }); }
  catch (e) {
    if ((e as { code?: number }).code !== 4902) throw e;
    await injected.request({ method: 'wallet_addEthereumChain', params: [{ chainId: hex, chainName: 'X Layer', nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 }, rpcUrls: ['https://rpc.xlayer.tech'], blockExplorerUrls: ['https://www.oklink.com/xlayer'] }] });
  }
  const signer = await new ethers.BrowserProvider(injected).getSigner();
  return { signer, address: await signer.getAddress(), kind: window.okxwallet ? 'OKX Wallet' : 'wallet' };
}
