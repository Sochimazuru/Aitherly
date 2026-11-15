/**
 * Regression tests for the Growth task specs after the 2026-11 model benchmark:
 *  - growth.landing_copy invented proof lines (private beta, small batches, personal invites)
 *    in every sampled reply; proof may now only come from a supplied "proof" field.
 *  - growth.outreach claimed conversations the founder never reported ("Many bakers I've
 *    spoken with ...") and sometimes dropped the given waitlist link.
 * The prompt assertions pin the instructions; the postprocess and mock assertions pin behaviour.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { getTaskSpec, type TaskSpec } from "@aitherly/infra";
import { registerGrowthResponders } from "../src/mock";

type Responder = (input: any, meta: { seed: number; tier: string; provider: string }) => { text: string; data?: any };
const responder = (task: string) => (globalThis as any).__aitherlyResponders.get(task) as Responder;

/** Claims of conversations, familiarity, feedback or users that no input supplies. */
const CLAIMS = [
  /\b(I|we)(?:'ve|’ve|\s+have)?\s+(already\s+)?(spoken|spoke|talked|chatted|interviewed|surveyed|heard from|met)\b/i,
  /\b(bakers|people|customers|users|founders)\s+(have\s+)?(told|tell|keep telling)\s+(me|us)\b/i,
  /\bfrom what (I|we)(?:'ve|\s+have)?\s+(seen|heard)\b/i,
  /\b(came to mind|noticed your|saw your|loved your|admire your)\b/i,
  /\b(testimonial|our (customers|users)|(loved|trusted|used) by)\b/i,
];
const claims = (s: string) => CLAIMS.filter((re) => re.test(s)).map(String);

let landing: TaskSpec, outreach: TaskSpec;
beforeAll(() => {
  registerGrowthResponders();
  landing = getTaskSpec("growth.landing_copy")!;
  outreach = getTaskSpec("growth.outreach")!;
});

const BRIEF = { name: "Crumbline", customer: "Home bakers who sell at weekend markets", problem: "They lose track of ingredient costs and run out of flour mid-season", solution: "Crumbline turns an order list into a costed shopping list" };
// Proof lines the models actually invented in the benchmark (Phase 2, synthetic brief, no proof supplied).
const INVENTED_PROOFS = [
  "Waitlist sign-ups are invite-only: we will message each person before any invites go out, and no one is charged while the product is in pre-launch.",
  "Invites will go out in order of sign-up, and every waitlist member gets a personal invite link before public access opens.",
  "Invites go out in the order people sign up, and every waitlist member gets a personal reply with their place in line.",
  "We are currently accepting new users in small batches to provide direct support during our launch.",
  "Currently onboarding early testers on a first-come, first-served basis.",
  "We are currently accepting users into our private beta and will grant access based on your position on the waitlist.",
];

describe("growth.landing_copy", () => {
  it("prompt: proof only from supplied data, and no invented launch, access or social-proof claims", () => {
    expect(landing.system).toContain("hero section of a waitlist landing page"); // the integration stand-in keys on this
    expect(landing.system).toMatch(/use only the "proof" field of the data/);
    expect(landing.system).toMatch(/no "proof" field or it is empty, the proof is an empty string/);
    for (const term of ["testimonials", "customer feedback", "waitlist numbers", "launch claims", "early-access availability", "invite or onboarding processes"]) expect(landing.system).toContain(term);
    expect(landing.system).not.toMatch(/how invites are handled/);
  });

  it("postprocess drops any proof the model wrote when the input supplied none (the benchmark failures)", () => {
    for (const proof of INVENTED_PROOFS) {
      const out = landing.postprocess!({ headline: "Know what every bake costs", subheadline: "For market bakers.", cta: "Join the waitlist", proof }, BRIEF);
      expect(out.proof).toBe("");
      expect(out).toMatchObject({ headline: "Know what every bake costs", subheadline: "For market bakers.", cta: "Join the waitlist" });
    }
    expect(landing.postprocess!({ headline: "h", subheadline: "s", cta: "c", proof: "x" }, { ...BRIEF, proof: "   " }).proof).toBe("");
  });

  it("postprocess keeps a proof line when the founder supplied one, within the length limit", () => {
    const out = landing.postprocess!({ headline: "h", subheadline: "s", cta: "c", proof: `Built by a baker who sold at markets for six years. ${"x".repeat(200)}` }, { ...BRIEF, proof: "Built by a baker who sold at markets for six years" });
    expect(out.proof.startsWith("Built by a baker")).toBe(true);
    expect(out.proof.length).toBe(140);
  });

  it("keeps the output schema: four strings, an empty proof is valid", () => {
    expect(landing.schema.safeParse({ headline: "h", subheadline: "s", cta: "c", proof: "" }).success).toBe(true);
    expect(landing.schema.safeParse({ headline: "h", subheadline: "s", cta: "c" }).success).toBe(false);
  });

  it("mock: no proof without supplied proof, and a call to action that promises no access", () => {
    const r = responder("growth.landing_copy")(BRIEF, { seed: 1, tier: "standard", provider: "mock" });
    expect(r.data.proof).toBe("");
    expect(r.data.cta).not.toMatch(/early access|beta|invite/i);
    expect(responder("growth.landing_copy")({ ...BRIEF, proof: "Built by a market baker" }, { seed: 1, tier: "standard", provider: "mock" }).data.proof).toBe("Built by a market baker");
  });
});

describe("growth.outreach", () => {
  it("prompt: forbids claimed conversations, familiarity, feedback and observations; link in every draft when given", () => {
    expect(outreach.system).toContain("outreach messages"); // the integration stand-in keys on this
    for (const term of ["Never claim or imply previous conversations, interviews, surveys or research", "never claim to know, have met or have noticed the recipient", "never cite customer feedback, testimonials, users", "no flattery based on assumptions"]) expect(outreach.system).toContain(term);
    expect(outreach.system).toMatch(/if "pageUrl" is given, include it once in every draft, and otherwise include no link/);
    expect(outreach.system).not.toMatch(/why this person/); // invited invented familiarity
  });

  it("the claim patterns catch the benchmark failures and pass honest wording", () => {
    for (const s of ["Many bakers I've spoken with lose track of what each bake really costs.", "Many bakers I've talked to run short mid-season.", "From what I have seen, costs are a headache.", "You came to mind while I was talking to bakers."]) expect(claims(s), s).not.toEqual([]);
    for (const s of ["I'm building Crumbline for home bakers who sell at markets.", "The problem I am working on: ingredient costs.", "Would you be open to a 15-minute call?"]) expect(claims(s), s).toEqual([]);
  });

  it("mock drafts make no such claims, keep the placeholders, and include the link exactly when given", () => {
    const input = { ...BRIEF, tagline: "Know what every bake costs", audience: "Market bakers", channel: "email", count: 3, pageUrl: "https://example.com/w" };
    for (let seed = 0; seed < 10; seed++) {
      const withLink = responder("growth.outreach")(input, { seed, tier: "standard", provider: "mock" }).data.drafts;
      const noLink = responder("growth.outreach")({ ...input, pageUrl: null }, { seed, tier: "standard", provider: "mock" }).data.drafts;
      expect(withLink).toHaveLength(3);
      for (const d of withLink) {
        expect(claims(d.body), d.body).toEqual([]);
        expect(d.body).toContain("{{first name}}");
        expect(d.body).toContain("{{your name}}");
        expect(d.body.split("https://example.com/w").length - 1).toBe(1);
      }
      for (const d of noLink) expect(d.body).not.toMatch(/https?:\/\//);
    }
  });

  it("postprocess and schema are unchanged", () => {
    const out = outreach.postprocess!({ drafts: [{ subject: "s".repeat(200), body: "a\n\n\n\nb" }, { subject: "x", body: "y" }] }, { channel: "linkedin", count: 1 });
    expect(out).toEqual({ drafts: [{ subject: "", body: "a\n\nb" }] });
  });
});
