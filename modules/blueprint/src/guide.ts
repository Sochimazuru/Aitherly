/**
 * "Guide me": turns a blueprint into the steps a creator works through, in production order (all images, then all
 * animation, then sound and edit). Pure and client-safe; rendered by apps/web/components/blueprint/guide.tsx.
 */
type P = any; // blueprint.json

export type GuideStepId = "characters" | "frames" | "animate" | "voice" | "edit";
export type GuideItem = { key: string; title: string; prompt: string; sceneIndex?: number; attach?: string[]; checks?: string[]; list?: string[] };
export type GuideProgress = { step: number; item: number; done: string[]; review: boolean };
export type GuideStep = { id: GuideStepId; title: string; tool: "image" | "video" | "voice" | "editor"; items: GuideItem[] };

export const LOCKED_STEPS: { id: GuideStepId; title: string; what: string }[] = [
  { id: "characters", title: "Characters", what: "a prompt to make each character, and what to check" },
  { id: "frames", title: "First frames", what: "a still-image prompt for every shot, with who to attach" },
  { id: "animate", title: "Animate", what: "motion prompts and clip lengths for Kling, Veo 3 or Hailuo, and which shots risk a retake" },
  { id: "edit", title: "Edit", what: "cut-by-cut edit notes, voice and music direction" },
];

const str = (x: unknown) => (typeof x === "string" ? x.trim() : "");

export function buildGuide(b: P): GuideStep[] {
  const steps: GuideStep[] = [];
  const chars = (b?.characters ?? []) as P[];
  const scenes = (b?.scenes ?? []) as P[];
  const pp = b?.platform_prompts ?? {};
  if (chars.length) {
    steps.push({ id: "characters", title: "Make your characters", tool: "image", items: chars.map((c, i) => ({
      key: `c${i}`, title: str(c.name) || `Character ${i + 1}`, prompt: str(c.consistency_prompt) || str(c.look),
      checks: [[str(c.look), str(c.wardrobe)].filter(Boolean).join("; "), "Whole body in frame, plain background, nobody else", "Save it. You'll attach it to every shot they're in."].filter(Boolean),
    })) });
  }
  if (scenes.length) {
    steps.push({ id: "frames", title: "Make a still image for each shot", tool: "image", items: scenes.map((s, i) => ({
      key: `f${i}`, title: `Shot ${s.id}`, prompt: str(pp.first_frame?.[i]) || str(s.on_screen), sceneIndex: i, attach: (s.cast ?? []) as string[],
    })) });
    steps.push({ id: "animate", title: "Animate each shot", tool: "video", items: scenes.map((s, i) => ({ key: `a${i}`, title: `Shot ${s.id}`, prompt: "", sceneIndex: i })) });
  }
  const v = b?.voiceover_spec ?? {};
  const voiced = hasVoice(b);
  if (voiced) {
    steps.push({ id: "voice", title: "Make the voiceover", tool: "voice", items: [{ key: "v0", title: "Voiceover",
      prompt: str(pp.elevenlabs) || [str(v.voice) && `Voice: ${str(v.voice)}`, str(v.tone) && `Tone: ${str(v.tone)}`, ...((v.notes ?? []) as string[])].filter(Boolean).join("\n") }] });
  }
  const editLines = [...((b?.edit_notes ?? []) as string[]), ...(voiced ? [] : ((v.notes ?? []) as string[]))].map(str).filter(Boolean);
  const list = ((pp.capcut_checklist ?? []) as string[]).map(str).filter(Boolean);
  steps.push({ id: "edit", title: "Cut it together", tool: "editor", items: [{ key: "e0", title: "Edit", prompt: editLines.join("\n"), ...(list.length ? { list } : {}) }] });
  return steps;
}

const NO_VOICE = /^(none|no( narration| voice(over)?)?|n\/a|-|wordless)\.?$/i;
const EMPTY_EL = /^voice:\s*\.?\s*tone:\s*\.?\s*(pace:\s*\.?\s*)?$/i;
/** True when the video has narration to make: a real voice description, or an ElevenLabs prompt that isn't the empty fallback. */
export function hasVoice(b: P): boolean {
  const voice = str(b?.voiceover_spec?.voice), el = str(b?.platform_prompts?.elevenlabs);
  return (!!voice && !NO_VOICE.test(voice)) || (!!el && !EMPTY_EL.test(el));
}

/** Saved progress made safe for the current steps: numbers in range, a string list of done keys. */
export function sanitizeProgress(v: unknown, steps: GuideStep[]): GuideProgress {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const n = Math.max(1, steps.length);
  const step = typeof o.step === "number" && Number.isFinite(o.step) ? Math.min(Math.max(0, Math.floor(o.step)), n - 1) : 0;
  const items = steps[step]?.items.length ?? 1;
  const item = typeof o.item === "number" && Number.isFinite(o.item) && o.step === step ? Math.min(Math.max(0, Math.floor(o.item)), items - 1) : 0;
  const done = Array.isArray(o.done) ? o.done.filter((x): x is string => typeof x === "string") : [];
  return { step, item, done, review: o.review === true };
}

/** The next item not yet ticked after (step, item), wrapping round to the start; null when every item is done. */
export function nextOpen(steps: GuideStep[], done: string[], step: number, item: number): { step: number; item: number } | null {
  const flat = steps.flatMap((st, si) => st.items.map((it, ii) => ({ step: si, item: ii, key: it.key })));
  const at = flat.findIndex((x) => x.step === step && x.item === item);
  for (let k = 1; k <= flat.length; k++) {
    const x = flat[(at + k + flat.length) % flat.length];
    if (!done.includes(x.key)) return { step: x.step, item: x.item };
  }
  return null;
}

export function planLine(b: P): string {
  const chars = (b?.characters ?? []).length, scenes = (b?.scenes ?? []) as P[];
  const what = chars ? `${chars} character${chars === 1 ? "" : "s"} and ${scenes.length} shot${scenes.length === 1 ? "" : "s"}` : `${scenes.length} shot${scenes.length === 1 ? "" : "s"}`;
  let line = `You'll make ${what}`;
  if (scenes.some((s) => s.risk?.level)) {
    const low = scenes.filter((s) => s.risk?.level === "low").length, rest = scenes.filter((s) => s.risk?.level && s.risk.level !== "low").length;
    line += ` · ${low} should work first try, ${rest} may need a retry`;
  }
  return line;
}

/** The first sentence or two of the summary, cut at a sentence end so it stays under `max` characters. */
export function planSentence(summary: string, max = 220): string {
  const s = str(summary);
  if (s.length <= max) return s;
  // Split only where a sentence really ends (punctuation, space, then a capital or quote), so "2.5" and "e.g." stay whole.
  const parts = s.split(/(?<=[.!?])\s+(?=[A-Z"'(\[])/);
  let out = "";
  for (const p of parts) { const next = out ? `${out} ${p}` : p; if (next.length > max) break; out = next; }
  return (out.trim() || s.slice(0, max).replace(/\s+\S*$/, "") + "…");
}
