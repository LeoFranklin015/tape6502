#!/usr/bin/env bash
# Game-only public mirror (no RPC, no wallet) on :8081, for link previews and embeds. PUBLIC_URL=https://... tools/public-demo.sh
cd "$(dirname "$0")/.."
kill $(ss -ltnp "sport = :8081" | grep -o "pid=[0-9]*" | cut -d= -f2) 2>/dev/null; sleep 1
STATIC_ONLY=1 PORT=8081 PUBLIC_URL=$PUBLIC_URL setsid nohup node web/server.mjs > /tmp/web8081.log 2>&1 &
sleep 2; cat /tmp/web8081.log
