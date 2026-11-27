"""Runs on the rented GPU: design a voice from a text description and speak a text file, with MOSS-VoiceGenerator.

Pinned: OpenMOSS/MOSS-TTS commit 934d6826b084c46a0d033402174d5f8ac4ed2519; model OpenMOSS-Team/MOSS-VoiceGenerator.
Entry point (docs/moss_voice_generator_model_card.md at that commit): AutoProcessor/AutoModel with trust_remote_code,
processor.build_user_message(text=..., instruction=...), model.generate, processor.decode.
Usage: moss_say.py TEXT_FILE INSTRUCTION_FILE SEED OUT_WAV"""
import sys

import torch
import torchaudio
from transformers import AutoModel, AutoProcessor

text_file, instr_file, seed, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
torch.manual_seed(seed)
torch.backends.cuda.enable_cudnn_sdp(False)
name = "OpenMOSS-Team/MOSS-VoiceGenerator"
device = "cuda" if torch.cuda.is_available() else "cpu"
dtype = torch.bfloat16 if device == "cuda" else torch.float32
processor = AutoProcessor.from_pretrained(name, trust_remote_code=True, normalize_inputs=True)
processor.audio_tokenizer = processor.audio_tokenizer.to(device)
model = AutoModel.from_pretrained(name, trust_remote_code=True, attn_implementation="sdpa" if device == "cuda" else "eager",
                                  torch_dtype=dtype).to(device).eval()
conv = [[processor.build_user_message(text=open(text_file).read(), instruction=open(instr_file).read())]]
batch = processor(conv, mode="generation")
with torch.no_grad():
    outputs = model.generate(input_ids=batch["input_ids"].to(device), attention_mask=batch["attention_mask"].to(device), max_new_tokens=4096)
audio = processor.decode(outputs)[0].audio_codes_list[0]
if audio.ndim == 1:
    audio = audio.unsqueeze(0)
torchaudio.save(out, audio.detach().cpu().to(torch.float32), processor.model_config.sampling_rate)
