#!/usr/bin/env bash
# Runs on the rented GPU. Installs Kokoro (Apache-2.0) and MOSS-TTS (Apache-2.0) at a pinned commit.
set -euo pipefail
MOSS_COMMIT=934d6826b084c46a0d033402174d5f8ac4ed2519   # OpenMOSS/MOSS-TTS main, 2026-09-06
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq && apt-get install -y -qq espeak-ng ffmpeg git > /dev/null
python3 -m venv /root/venv && . /root/venv/bin/activate
pip install -q --upgrade pip
pip install -q "kokoro>=0.9" soundfile
if [ ! -d /root/MOSS-TTS ]; then git clone -q https://github.com/OpenMOSS/MOSS-TTS.git /root/MOSS-TTS; fi
git -C /root/MOSS-TTS checkout -q "$MOSS_COMMIT"
pip install -q --extra-index-url https://download.pytorch.org/whl/cu128 -e "/root/MOSS-TTS[torch-runtime]"
echo SETUP_OK
