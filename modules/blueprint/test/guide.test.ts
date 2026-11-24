import { describe, it, expect } from "vitest";
import { buildGuide, planLine, planSentence, LOCKED_STEPS } from "../src/guide";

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
