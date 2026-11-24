import { describe, it, expect } from "vitest";
import { buildGuide, planLine, planSentence, sanitizeProgress, nextOpen, LOCKED_STEPS } from "../src/guide";
import { reuseBlocked } from "../src/reuse";

const scene = (id: string, extra = {}) => ({ id, start: "00:00", duration: 3, on_screen: `scene ${id}`, cast: ["The girl"], ...extra });
const base = {
  meta: { summary: "A wordless fable. A dark force fills the valley. Light returns." },
  characters: [{ name: "The girl", look: "braid, red tunic", consistency_prompt: "girl prompt" }, { name: "The dog", look: "black, red collar", consistency_prompt: "dog prompt" }],
  scenes: [scene("1", { risk: { level: "low" } }), scene("2", { risk: { level: "medium" } })],
  platform_prompts: { first_frame: ["ff1", "ff2"], kling: ["k1", "k2"] }, voiceover_spec: { voice: "", notes: [] }, edit_notes: ["cut on the beat"],
};

describe("buildGuide", () => {
  it("orders steps by production and skips voice for a wordless video", () => {
    expect(buildGuide(base).map((s) => s.id)).toEqual(["characters", "frames", "animate", "edit"]);
  });
  it("one item per character and per scene, with cast to attach", () => {
    const g = buildGuide(base);
    expect(g[0].items.map((i) => i.prompt)).toEqual(["girl prompt", "dog prompt"]);
    expect(g[1].items[1]).toMatchObject({ prompt: "ff2", sceneIndex: 1, attach: ["The girl"] });
  });
  it("skips characters when there are none and falls back to the scene description", () => {
    const g = buildGuide({ ...base, characters: [], platform_prompts: {} });
    expect(g[0].id).toBe("frames");
    expect(g[0].items[0].prompt).toBe("scene 1");
  });
  it("adds a voice step when there is narration", () => {
    expect(buildGuide({ ...base, voiceover_spec: { voice: "warm female", notes: ["slow"] } }).map((s) => s.id)).toContain("voice");
  });
});

describe("plan text", () => {
  it("planLine counts characters, shots and first-try scenes", () => {
    expect(planLine(base)).toBe("You'll make 2 characters and 2 shots · 1 should work first try, 1 may need a retry");
    expect(planLine({ ...base, characters: [] })).toBe("You'll make 2 shots · 1 should work first try, 1 may need a retry");
  });
  it("planSentence cuts at a sentence boundary under the limit", () => {
    expect(planSentence("One. Two two two. Three.", 12)).toBe("One.");
    expect(planSentence("Short.", 220)).toBe("Short.");
  });
  it("no arrows anywhere in locked copy", () => {
    expect(LOCKED_STEPS).toHaveLength(4);
    expect(JSON.stringify(LOCKED_STEPS)).not.toMatch(/[→←»«]/);
  });
});

describe("review fixes", () => {
  it("I1: a placeholder ElevenLabs line does not create a Voice step", () => {
    const b = { ...base, platform_prompts: { ...base.platform_prompts, elevenlabs: "Voice: . Tone: . " }, voiceover_spec: { voice: "none", notes: [] } };
    expect(buildGuide(b).map((s) => s.id)).not.toContain("voice");
  });
  it("I2: planSentence keeps decimals and abbreviations intact", () => {
    const s = "A 2.5-minute cooking short that opens on a sizzling pan and cuts every 1.5 s to keep viewers. " + "It works because the payoff lands early. ".repeat(6);
    expect(planSentence(s, 220).startsWith("A 2.5-minute cooking short")).toBe(true);
    expect(planSentence(s, 220).length).toBeLessThanOrEqual(220);
  });
  it("I4: Edit carries the CapCut checklist and folds voice notes in when there is no Voice step", () => {
    const b = { ...base, platform_prompts: { ...base.platform_prompts, capcut_checklist: ["Add captions", "Export 1080p"] }, voiceover_spec: { voice: "", notes: ["Music swells at the reveal"] } };
    const edit = buildGuide(b).find((s) => s.id === "edit")!;
    expect(edit.items[0].list).toEqual(["Add captions", "Export 1080p"]);
    expect(edit.items[0].prompt).toContain("Music swells at the reveal");
  });
  it("M1/M2: sanitizeProgress clamps out-of-range and corrupt saved progress", () => {
    const g = buildGuide(base);
    expect(sanitizeProgress({ step: 9, item: 4, done: [] }, g)).toMatchObject({ step: g.length - 1, item: 0 });
    expect(sanitizeProgress({ step: 1, item: "x", done: "no" }, g)).toEqual({ step: 1, item: 0, done: [], review: false });
    expect(sanitizeProgress(null, g)).toEqual({ step: 0, item: 0, done: [], review: false });
  });
});

describe("C1: reusing a video for a full blueprint", () => {
  it("an upload whose file was removed after its breakdown cannot be reused; links and kept uploads can", () => {
    expect(reuseBlocked({ source_kind: "upload", upload_path: null })).toMatch(/upload the video again/i);
    expect(reuseBlocked({ source_kind: "upload", upload_path: "ws/v/upload.mp4" })).toBeNull();
    expect(reuseBlocked({ source_kind: "link", upload_path: null })).toBeNull();
  });
});

describe("nextOpen", () => {
  it("moves to the next unticked item, wrapping round, and returns null when everything is done", () => {
    const g = buildGuide(base); // characters(2), frames(2), animate(2), edit(1)
    const all = g.flatMap((s) => s.items.map((i) => i.key));
    expect(nextOpen(g, ["c0"], 0, 0)).toEqual({ step: 0, item: 1 });
    expect(nextOpen(g, all.filter((k) => k !== "c1"), 3, 0)).toEqual({ step: 0, item: 1 });
    expect(nextOpen(g, all, 3, 0)).toBeNull();
  });
});
