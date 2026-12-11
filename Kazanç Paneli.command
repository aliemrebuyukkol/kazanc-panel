#!/bin/zsh -l
cd "${0:A:h}"
if ! curl -sf -o /dev/null http://127.0.0.1:4780/; then
  node server.mjs & PID=$!
  for i in {1..20}; do curl -sf -o /dev/null http://127.0.0.1:4780/ && break; sleep 0.25; done
fi
open http://127.0.0.1:4780/
[[ -n "$PID" ]] && wait $PID
