#!/usr/bin/env bash
# Local demo on a fork of X Layer mainnet: console server (:8080) with /rpc, /faucet, /demo/cheat, plus the referee.
cd "$(dirname "$0")/.."
pkill -f "node web/serve[r].mjs"; pkill -f "tools/watchtowe[r].mjs"; sleep 1
FORK_DEMO=1 RPC_URL=${RPC_URL:-http://localhost:8545} setsid nohup node web/server.mjs > /tmp/web8080.log 2>&1 &
FORK_DEMO=1 RPC=${RPC_URL:-http://localhost:8545} setsid nohup node tools/watchtower.mjs > /tmp/watchtower.log 2>&1 &
sleep 4; cat /tmp/web8080.log /tmp/watchtower.log
