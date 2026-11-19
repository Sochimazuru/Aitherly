#!/usr/bin/env bash
# Forbidden marketing / product language (docs/New_version/01 §3.2, 04 legal). Exits 1 on any hit in shipped copy or code.
set -uo pipefail
cd "$(dirname "$0")/.."
PATTERNS=("clone any YouTube video" "download any YouTube video" "regenerate 90% identical")
TARGETS=(apps/web/app apps/web/components apps/web/lib worker/prompts worker/pipeline modules/blueprint docs/New_version/03-WEBSITE-COPY.md)
hits=0
for p in "${PATTERNS[@]}"; do
  if out=$(grep -rniF --exclude-dir=node_modules --exclude-dir=.next -- "$p" "${TARGETS[@]}" 2>/dev/null); then
    echo "Forbidden phrase \"$p\":"; echo "$out"; hits=$((hits + 1))
  fi
done
if (( hits )); then echo "✗ forbidden language found"; exit 1; fi
echo "✓ no forbidden language (${#PATTERNS[@]} phrases, ${#TARGETS[@]} locations)"
