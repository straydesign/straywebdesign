#!/bin/zsh
# Waits for free memory >= 45% on two checks 20 s apart, then renders. Log: render-wait.log
cd "$(dirname "$0")"
ok=0; t=0
while [ $ok -lt 2 ] && [ $t -lt 3600 ]; do
  f=$(memory_pressure | tail -1 | grep -o -E "[0-9]+" | tail -1)
  echo "$(date +%H:%M:%S) free ${f}%" >> render-wait.log
  if [ "$f" -ge 45 ]; then ok=$((ok+1)); else ok=0; fi
  sleep 20; t=$((t+20))
done
if [ $ok -ge 2 ]; then
  echo "$(date +%H:%M:%S) rendering" >> render-wait.log
  ~/.claude/tools/memslot.sh ad-render -- /opt/homebrew/opt/node@22/bin/node render.mjs >> render-wait.log 2>&1
  echo "$(date +%H:%M:%S) exit $?" >> render-wait.log
else
  echo "$(date +%H:%M:%S) gave up: memory never cleared in 60 min" >> render-wait.log; exit 2
fi
