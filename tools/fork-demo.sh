#!/usr/bin/env bash
# Local demo on a fork of X Layer mainnet: production Next.js build (:8080, run npm run build first) with /rpc, /faucet, /demo/cheat, plus the referee.
cd "$(dirname "$0")/.."
kill $(ss -ltnp "sport = :8080" | grep -o "pid=[0-9]*" | cut -d= -f2) 2>/dev/null; pkill -f "tools/watchtowe[r].mjs"; sleep 1
FORK_DEMO=1 RPC_URL=${RPC_URL:-http://localhost:8545} setsid nohup npx next start -p 8080 > /tmp/web8080.log 2>&1 &
FORK_DEMO=1 RPC=${RPC_URL:-http://localhost:8545} setsid nohup node tools/watchtower.mjs > /tmp/watchtower.log 2>&1 &
sleep 4; cat /tmp/web8080.log /tmp/watchtower.log
