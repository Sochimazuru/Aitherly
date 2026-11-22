/** The blueprint.json shape (tech spec §9) and its Markdown projection, shared by the viewer, the API and tests. */
import { z } from "zod";

const str = z.string().default("");
export const blueprintPayload = z.object({
  meta: z.object({ title: str, niche: str, duration_sec: z.number().nullable().default(null), language: str, summary: str, template_version: str }).passthrough(),
  retention: z.object({
    hook_pattern: str,
    open_loops: z.array(z.object({ at: str, setup: str, payoff: str }).passthrough()).default([]),
    pacing: z.object({ avg_shot_sec: z.number().nullable().default(null), cuts_per_minute: z.number().nullable().default(null), map: z.array(z.object({ at: str, beat: str, energy: str }).passthrough()).default([]) }).passthrough(),
  }).passthrough(),
  script_skeleton: z.array(z.object({ section: str, purpose: str, beats: z.array(z.string()).default([]) }).passthrough()).default([]),
  characters: z.array(z.object({ name: str, role: str, look: str, wardrobe: str, voice: str, consistency_prompt: str }).passthrough()).default([]),
  scenes: z.array(z.object({ id: z.union([z.string(), z.number()]).transform(String), start: str, duration: z.number().nullable().default(null), shot: str, motion: str, on_screen: str, narration_summary: str, cast: z.array(z.string()).default([]) }).passthrough()).default([]),
  platform_prompts: z.object({
    veo3_json: z.array(z.unknown()).default([]), kling: z.array(z.string()).default([]), hailuo: z.array(z.string()).default([]),
    first_frame: z.array(z.string()).default([]), motion: z.array(z.string()).default([]),
    capcut_checklist: z.array(z.string()).default([]), midjourney_char_refs: z.array(z.string()).default([]), elevenlabs: z.string().default(""),
  }).passthrough(),
  voiceover_spec: z.object({ voice: str, pace_wpm: z.number().nullable().default(null), tone: str, notes: z.array(z.string()).default([]) }).passthrough(),
  edit_notes: z.array(z.string()).default([]),
  regeneration_checklist: z.array(z.string()).default([]),
  style: z.object({ palette: z.array(z.object({ hex: str, name: str, share: z.number().default(0), role: str }).passthrough()).default([]) }).passthrough().default({ palette: [] }),
}).passthrough();
export type BlueprintPayload = z.infer<typeof blueprintPayload>;

export const BLUEPRINT_TABS = [
  { key: "overview", label: "Overview" }, { key: "retention", label: "Retention Anatomy" }, { key: "scenes", label: "Scenes & Shot List" },
  { key: "characters", label: "Character Bible" }, { key: "prompts", label: "Platform Prompts" }, { key: "voiceover", label: "Voiceover Spec" },
  { key: "edit", label: "Edit Notes" },
] as const;

export function blueprintMarkdown(raw: unknown): string {
  const b = blueprintPayload.parse(raw ?? {});
  const L: string[] = [`# ${b.meta.title || "Blueprint"}`, "", b.meta.summary, ""];
  L.push("## Retention anatomy", "", `**Hook:** ${b.retention.hook_pattern}`, "");
  for (const o of b.retention.open_loops) L.push(`- ${o.at} — opens: ${o.setup} → pays off: ${o.payoff}`);
  L.push("", "## Script skeleton", "");
  for (const s of b.script_skeleton) { L.push(`### ${s.section}`, s.purpose, ...s.beats.map((x) => `- ${x}`), ""); }
  L.push("## Character bible", "");
  for (const c of b.characters) L.push(`### ${c.name} (${c.role})`, `Look: ${c.look}`, `Wardrobe: ${c.wardrobe}`, `Voice: ${c.voice}`, "", "```", c.consistency_prompt, "```", "");
  const st = b.style as Record<string, unknown>;
  const card = ["render", "proportions", "shading", "lighting", "lens", "motion_feel"].filter((k) => typeof st[k] === "string" && st[k]);
  if (card.length) L.push("## Style card", "", ...card.map((k) => `- **${k.replace("_", " ")}:** ${String(st[k])}`), "");
  if (b.style.palette.length) L.push("## Colour palette (measured from the video)", "", ...b.style.palette.map((c) => `- ${c.name} \`${c.hex}\` · ${Math.round(c.share * 100)}%${c.role === "accent" ? " (accent)" : ""}`), "");
  type Risk = { level?: string; reasons?: string[]; tips?: string[]; tools?: string };
  const risky = b.scenes.filter((s) => ["medium", "high"].includes(((s as { risk?: Risk }).risk ?? {}).level ?? ""));
  if (b.scenes.some((s) => (s as { risk?: Risk }).risk)) {
    L.push("## Retake risk", "", `${b.scenes.length - risky.length} of ${b.scenes.length} scenes should work on the first take.`, "");
    for (const s of risky) { const r = (s as { risk?: Risk }).risk ?? {}; L.push(`- **${s.id}** (${r.level}): ${(r.reasons ?? []).join(", ")}. ${(r.tips ?? []).join(" ")} ${r.tools ?? ""}`); }
    L.push("");
  }
  L.push("## Scenes and shot list", "", "| # | Start | Length | Shot | Camera (measured) | On screen | Cast | Retake risk | Narration |", "|---|---|---|---|---|---|---|---|---|");
  for (const s of b.scenes) { const x = s as { camera_measured?: string; risk?: Risk }; L.push(`| ${s.id} | ${s.start} | ${s.duration ?? ""} | ${s.shot} | ${x.camera_measured || s.motion} | ${s.on_screen} | ${s.cast.join(", ")} | ${x.risk?.level ?? ""} | ${s.narration_summary} |`.replace(/\n/g, " ")); }
  L.push("", "## Voiceover spec", "", `Voice: ${b.voiceover_spec.voice}`, `Tone: ${b.voiceover_spec.tone}`, ...b.voiceover_spec.notes.map((n) => `- ${n}`), "");
  L.push("## Edit notes", "", ...b.edit_notes.map((n) => `- ${n}`), "", "## Regeneration checklist", "", ...b.regeneration_checklist.map((n) => `- [ ] ${n}`), "");
  return L.join("\n");
}
