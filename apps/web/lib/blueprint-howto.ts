// Shown as the last tab ("How to use") in every blueprint. Same steps as HOW_TO in worker/pipeline/package.py (keep the two in sync).
export const HOW_TO = [
  "Pick a reference: a video in your niche that performs well. Run a blueprint on it.",
  "Make one reference image per character, using the character prompts.",
  "Fill in the script skeleton with your own topic.",
  "For each scene, make its first frame from the first-frame prompt, using the reference image of every character in that scene's cast. Then animate it in Veo, Kling or Hailuo with the motion prompt (or use the full scene prompt for text-to-video).",
  "Generate the voiceover in ElevenLabs, following the voiceover spec.",
  "Cut it together in CapCut using the edit notes.",
] as const;
