// OKX Wallet / injected wallet on X Layer; on a local fork demo, a funded in-browser burner wallet.
import { ethers } from '../vendor/ethers.min.js';

export async function connectWallet(chain) {
  if (chain.fork || !(window.okxwallet || window.ethereum)) {
    if (!chain.fork) throw new Error('Install OKX Wallet to play for prizes');
    const provider = new ethers.JsonRpcProvider(new URL(chain.rpc, location.href).href, chain.chainId, { staticNetwork: true, pollingInterval: 1000 });
    let key = localStorage.getItem('tape6502.burner');
    if (!key) { key = ethers.Wallet.createRandom().privateKey; localStorage.setItem('tape6502.burner', key); }
    const wallet = new ethers.Wallet(key, provider);
    if ((await provider.getBalance(wallet.address)) < ethers.parseEther('0.01'))
      await fetch('faucet', { method: 'POST', body: JSON.stringify({ address: wallet.address }) });
    return { signer: wallet, address: wallet.address, kind: 'demo wallet (fork)' };
  }
  const injected = window.okxwallet || window.ethereum;
  const hex = '0x' + chain.chainId.toString(16);
  try { await injected.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hex }] }); }
  catch (e) {
    if (e.code !== 4902) throw e;
    await injected.request({ method: 'wallet_addEthereumChain', params: [{ chainId: hex, chainName: 'X Layer', nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 }, rpcUrls: ['https://rpc.xlayer.tech'], blockExplorerUrls: ['https://www.oklink.com/xlayer'] }] });
  }
  const provider = new ethers.BrowserProvider(injected);
  const signer = await provider.getSigner();
  return { signer, address: await signer.getAddress(), kind: window.okxwallet ? 'OKX Wallet' : 'wallet' };
}
