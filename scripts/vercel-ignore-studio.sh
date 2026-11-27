#!/usr/bin/env bash
# Vercel "ignored build step" for apps/web: exit 0 skips the build, exit 1 builds.
# Skip only when every file changed since the last deployed commit is under studio/ or docs/superpowers/
# (Aitherly Studio work must never rebuild or redeploy the live web app). Anything unknown builds.
set -u
root=$(git rev-parse --show-toplevel 2>/dev/null) || exit 1
prev=${VERCEL_GIT_PREVIOUS_SHA:-}
[ -n "$prev" ] || exit 1
git -C "$root" cat-file -e "${prev}^{commit}" 2>/dev/null || exit 1
changed=$(git -C "$root" diff --no-renames --name-only "$prev" HEAD) || exit 1
[ -n "$changed" ] || exit 1
while IFS= read -r f; do
  case "$f" in
    studio/*|docs/superpowers/*) ;;
    *) exit 1 ;;
  esac
done <<< "$changed"
exit 0
