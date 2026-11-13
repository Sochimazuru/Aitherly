#!/usr/bin/env bash
# Lightweight WSL health log (evidence for VM crashes): every 20 s, memory, swap, load and the
# five largest processes. Survives VM restarts on the Linux disk; capped at ~5 MB.
# Start: setsid nohup bash scripts/wsl-health.sh >/dev/null 2>&1 &   Log: ~/.cache/aitherly/health.log
LOG="$HOME/.cache/aitherly/health.log"
mkdir -p "$(dirname "$LOG")"
exec 9>"$HOME/.cache/aitherly/health.lock"; flock -n 9 || exit 0   # one logger per boot
echo "=== boot $(uptime -s) logger start $(date -Is)" >> "$LOG"
while true; do
  [ "$(stat -c %s "$LOG" 2>/dev/null || echo 0)" -gt 5000000 ] && mv "$LOG" "$LOG.1"
  m=$(awk '/MemAvailable|SwapFree|MemTotal/{printf "%s=%dMB ", $1, $2/1024}' /proc/meminfo)
  top=$(ps -eo rss=,comm= --sort=-rss | head -5 | awk '{printf "%s:%dMB ", $2, $1/1024}')
  echo "$(date +%H:%M:%S) load=$(cut -d' ' -f1 /proc/loadavg) $m| $top" >> "$LOG"
  sleep 20
done
