"""Runs on the rented GPU: speak a text file with a Kokoro preset voice. Usage: kokoro_say.py TEXT_FILE VOICE SPEED OUT_WAV"""
import sys

import numpy as np
import soundfile as sf
from kokoro import KPipeline

text_file, voice, speed, out = sys.argv[1], sys.argv[2], float(sys.argv[3]), sys.argv[4]
lang = "b" if voice.startswith("b") else "a"  # bf_/bm_ = British English, af_/am_ = American English
pipe = KPipeline(lang_code=lang)
chunks = [audio for _, _, audio in pipe(open(text_file).read(), voice=voice, speed=speed)]
sf.write(out, np.concatenate(chunks), 24000)
