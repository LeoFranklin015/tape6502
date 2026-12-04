#!/usr/bin/env bash
# One-shot X Layer deployment from an OKB-only wallet: buy the BEM the tape-out needs on Uniswap v3 (BEM/WOKB 1%),
# tape out the 6502, then deploy the arcade and store, publish the catalog and open the first tournament.
# Usage: RPC=<rpc> PRIVATE_KEY=<key> tools/mainnet.sh
set -euo pipefail
RPC=${RPC:-https://rpc.xlayer.tech}
: "${PRIVATE_KEY:?set PRIVATE_KEY}"
BEM=0x60e62Efa9405d6873C5deaBD4E6CC91c25363952
WOKB=0xe538905cf8410324e03A5A23C1c177a474D59b2b
ROUTER=0x4f0c28f5926afda16bf2506d5d9e57ea190f9bca   # Uniswap SwapRouter02 on X Layer (@uniswap/sdk-core)
QUOTER=0x976183ac3d09840d243a88c0268badb3b3e3259f   # Uniswap QuoterV2 on X Layer
NEED=${NEED:-15200000}                              # BEM base units: 0.1 deploy fee + NAND/LATCH mints (0.15121) + margin
ME=$(cast wallet address --private-key "$PRIVATE_KEY")
export GAS_PRICE=${GAS_PRICE:-$(cast gas-price -r "$RPC")}
num() { awk '{print $1}'; }
HAVE=$(cast call "$BEM" 'balanceOf(address)(uint256)' "$ME" -r "$RPC" | num)
if [ "$HAVE" -lt "$NEED" ]; then
  OUT=$(( NEED - HAVE ))
  IN=$(cast call "$QUOTER" 'quoteExactOutputSingle((address,address,uint256,uint24,uint160))(uint256,uint160,uint32,uint256)' \
    "($WOKB,$BEM,$OUT,10000,0)" -r "$RPC" | head -1 | num)
  IN=$(( IN + IN / 200 ))                           # 0.5% slippage room; any extra BEM stays in the wallet
  echo "swap $(cast from-wei "$IN") OKB for at least $OUT BEM units"
  cast send "$ROUTER" 'exactInputSingle((address,address,uint24,address,uint256,uint256,uint160))' \
    "($WOKB,$BEM,10000,$ME,$IN,$OUT,0)" --value "$IN" --legacy --gas-price "$GAS_PRICE" --private-key "$PRIVATE_KEY" -r "$RPC" --json | node -e "const r=JSON.parse(require('fs').readFileSync(0));console.log('swap tx',r.transactionHash,'status',r.status);if(r.status!=='0x1')process.exit(1)"
fi
RPC=$RPC PRIVATE_KEY=$PRIVATE_KEY tools/tapeout.sh
RPC=$RPC PRIVATE_KEY=$PRIVATE_KEY REDEPLOY=1 node tools/deploy-arcade.mjs
echo "left: OKB $(cast balance "$ME" -e -r "$RPC")  BEM units $(cast call "$BEM" 'balanceOf(address)(uint256)' "$ME" -r "$RPC" | num)"
