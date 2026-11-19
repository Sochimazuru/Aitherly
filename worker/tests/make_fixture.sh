#!/usr/bin/env bash
# Deterministic, rights-free golden video: synthetic scenes with captions and a tone, made with ffmpeg only.
#   tests/make_fixture.sh <seconds> <out.mp4>     (default 480 s = the spec's 8-minute golden video)
set -euo pipefail
DUR=${1:-480}; OUT=${2:-tests/fixtures/golden.mp4}; mkdir -p "$(dirname "$OUT")"
SCENES=("Once upon a time in the village" "The tortoise had a plan" "But the drums began" "The feast of the birds" "And that is why" "The lesson we keep")
COLORS=(0x1d3557 0x264653 0x6fb59a 0x2a9d8f 0xe2b866 0x457b9d)
N=$(( DUR / 15 )); inputs=(); filters=""; labels=""
for ((i=0; i<N; i++)); do
  c=${COLORS[$((i % 6))]}; t=${SCENES[$((i % 6))]}
  if (( i % 3 == 1 )); then inputs+=(-f lavfi -i "testsrc2=s=1280x720:d=15:r=24"); else inputs+=(-f lavfi -i "color=c=$c:s=1280x720:d=15:r=24"); fi
  filters+="[$i]drawtext=text='$t (part $((i+1)))':fontcolor=white:fontsize=52:x=(w-tw)/2:y=h-120[v$i];"; labels+="[v$i]"
done
ffmpeg -v error -y "${inputs[@]}" -f lavfi -i "sine=frequency=220:duration=$DUR" -filter_complex "${filters}${labels}concat=n=$N:v=1:a=0[v]" \
  -map "[v]" -map "$N:a" -c:v libx264 -preset veryfast -pix_fmt yuv420p -c:a aac -shortest "$OUT"
echo "$OUT"
