#!/usr/bin/env bash
# Create a processor, mint the NAND/LATCH needed by the netlist, and tape out the 6502 as one circuit.
# Usage: RPC=<rpc> PRIVATE_KEY=<key> tools/tapeout.sh [netlist/cpu.tape.json]
# Writes public/assets/chain.json. Fees on X Layer are paid in BEM (8 decimals) plus the OKB tape-out fee.
set -euo pipefail
NET=${1:-netlist/cpu.tape.json}
RPC=${RPC:-https://rpc.xlayer.tech}
FACTORY=${FACTORY:-0x1f09daefa827f02cbb40967cc91b259763760761}
NAME=${NAME:-Tape6502}
SYMBOL=${SYMBOL:-T6502}
STORY=${STORY:-"MOS 6502 built from NAND gates. Runs NES-era games on X Layer."}
SUPPLY=${SUPPLY:-10000}          # factory minimum supply cap
PRICE=${PRICE:-1000}             # minimum mint price in BEM base units (0.00001 BEM)
: "${PRIVATE_KEY:?set PRIVATE_KEY}"
ME=$(cast wallet address --private-key "$PRIVATE_KEY")
GAS_PRICE=${GAS_PRICE:-$(cast gas-price -r "$RPC")}   # legacy price: X Layer's base fee + 1 wei tip, not a 1 gwei default tip
send() { cast send --rpc-url "$RPC" --private-key "$PRIVATE_KEY" --legacy --gas-price "$GAS_PRICE" --json "$@"; }
num() { awk '{print $1}'; }

HEX=$(node -e "console.log(require('./'+process.argv[1]).netlist)" "$NET")
NIN=$(node -e "console.log(require('./'+process.argv[1]).nIn)" "$NET")
NOUT=$(node -e "console.log(require('./'+process.argv[1]).nOut)" "$NET")
NNAND=$(node -e "console.log(require('./'+process.argv[1]).nand)" "$NET")
NLATCH=$(node -e "console.log(require('./'+process.argv[1]).latch)" "$NET")
BEM=$(cast call "$FACTORY" 'bem()(address)' -r "$RPC")
DEPLOY_FEE=$(cast call "$FACTORY" 'deployFee()(uint256)' -r "$RPC" | num)
echo "wallet $ME  BEM $(cast call "$BEM" 'balanceOf(address)(uint256)' "$ME" -r "$RPC" | num)  OKB $(cast balance "$ME" -e -r "$RPC")"
echo "netlist: $NNAND NAND, $NLATCH LATCH, $(( (${#HEX}-2)/2 )) bytes"

if [ -z "${CIRCUITS:-}" ]; then
  echo "1/5 approve + createCPU (fee $DEPLOY_FEE)"
  send "$BEM" 'approve(address,uint256)' "$FACTORY" "$DEPLOY_FEE" >/dev/null
  RCPT=$(send "$FACTORY" 'createCPU(string,string,string,uint256,uint256)' "$NAME" "$SYMBOL" "$STORY" "$SUPPLY" "$PRICE")
  CIRCUITS=$(echo "$RCPT" | node -e "
    const r=JSON.parse(require('fs').readFileSync(0)); const f=process.argv[1].toLowerCase();
    const l=r.logs.find(x=>x.address.toLowerCase()===f && x.topics.length===4);
    console.log('0x'+l.topics[1].slice(26));" "$FACTORY")
fi
TRANSISTORS=$(cast call "$CIRCUITS" 'transistors()(address)' -r "$RPC")
MINT_PRICE=$(cast call "$TRANSISTORS" 'mintPrice()(uint256)' -r "$RPC" | num)
PFEE=$(cast call "$TRANSISTORS" 'protocolFee()(uint256)' -r "$RPC" | num)
echo "circuits $CIRCUITS  transistors $TRANSISTORS  mintPrice $MINT_PRICE  protocolFee $PFEE"

mint() { # id need
  local have; have=$(cast call "$TRANSISTORS" 'balanceOf(address,uint256)(uint256)' "$ME" "$1" -r "$RPC" | num)
  local n=$(( $2 > have ? $2 - have : 0 ))
  [ "$n" -eq 0 ] && { echo "  token $1: have $have, nothing to mint"; return; }
  local cost=$(( MINT_PRICE * n + PFEE ))
  echo "  token $1: mint $n (cost $cost BEM units)"
  send "$BEM" 'approve(address,uint256)' "$TRANSISTORS" "$cost" >/dev/null
  send "$TRANSISTORS" 'mint(uint256,uint256)' "$1" "$n" >/dev/null
}
echo "2-3/5 mint NAND and LATCH"
mint 0 "$NNAND"
mint 1 "$NLATCH"

FEE=$(cast call "$CIRCUITS" 'TAPEOUT_FEE()(uint256)' -r "$RPC" | num)
echo "4/5 tapeout (fee $FEE wei)"
RCPT=$(send "$CIRCUITS" 'tapeout(bytes,uint32,uint32)' "$HEX" "$NIN" "$NOUT" --value "$FEE")
read -r TX GAS STATUS ID < <(echo "$RCPT" | node -e "
  const r=JSON.parse(require('fs').readFileSync(0)); const c=process.argv[1].toLowerCase();
  const l=r.logs.find(x=>x.address.toLowerCase()===c && x.topics[0]===process.argv[2]);
  console.log(r.transactionHash, String(BigInt(r.gasUsed)), r.status, String(BigInt(l.topics[1])))" "$CIRCUITS" "$(cast keccak 'TapedOut(uint256,address,uint32,uint32)')")
echo "tapeout tx $TX  gas $GAS  status $STATUS  circuitId $ID"
cast call "$CIRCUITS" 'circuitInfo(uint256)(uint32,uint32,uint32,uint32)' "$ID" -r "$RPC"

echo "5/5 write public/assets/chain.json"
CHAIN_RPC=${CHAIN_RPC:-$RPC}
printf '{ "rpc": "%s", "chainId": %s, "factory": "%s", "circuits": "%s", "transistors": "%s", "circuitId": %s }\n' \
  "$CHAIN_RPC" "$(cast chain-id -r "$RPC")" "$FACTORY" "$CIRCUITS" "$TRANSISTORS" "$ID" > public/assets/chain.json
cat public/assets/chain.json
