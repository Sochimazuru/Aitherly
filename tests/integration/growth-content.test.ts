/**
 * Default landing page content makes no claims the founder has not made: no early-access
 * groups, invitations, priority, launch dates, access guarantees or user numbers (2026-11 review).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { saveBrief } from "@aitherly/core";
import { growth } from "@aitherly/module-growth";
import { boot, newTenant, as, type Tenant } from "./helpers";

const CLAIMS = /early access|small groups?|invit|be first|first in|priority|private beta|launch(es|ing)? (on|in)|guaranteed|we guarantee|\b\d[\d,]*\+?\s+(users|people|founders|customers|members)\b|one click/i;
const all = (c: any) => [c.headline, c.subheadline, c.cta, c.proof, ...c.steps, ...c.benefits.flatMap((b: any) => [b.title, b.body]), ...c.faq.flatMap((f: any) => [f.q, f.a])].join("\n");

let t: Tenant;
beforeAll(async () => { await boot(); t = await newTenant(); });

describe("default landing page content", () => {
  it("without a brief: neutral waitlist wording, no proof line", async () => {
    const page = await as(t, "app_growth", (tx) => growth.createPage(tx, t.p, t.projectId, "Waitlist A"));
    const c = page.content ?? (await as(t, "app_growth", (tx) => growth.getPage(tx, page.id))).content;
    expect(c.proof).toBe("");
    expect(all(c)).not.toMatch(CLAIMS);
    expect(c.faq.map((f: any) => f.q)).toEqual(["Is there a launch date?", "What will you do with my email?"]);
    expect(c.faq[0].a).toMatch(/does not reserve a place or guarantee access/);
  });

  it("with a brief: still no access, priority or launch claims", async () => {
    await as(t, "app_core", (tx) => saveBrief(tx, t.p, t.projectId, { problem: "Market bakers lose track of costs", customer: "Home bakers who sell at markets", solution: "A costed weekly shopping list", market: "UK", business_model: "Subscription", differentiation: "Built for market days" }));
    const page = await as(t, "app_growth", (tx) => growth.createPage(tx, t.p, t.projectId, "Waitlist B"));
    const c = page.content ?? (await as(t, "app_growth", (tx) => growth.getPage(tx, page.id))).content;
    expect(c.subheadline).toBe("A costed weekly shopping list. Join the waitlist for email updates.");
    expect(all(c)).not.toMatch(CLAIMS);
    // The FAQ matches the consent text the visitor agrees to.
    expect(c.consentText).toMatch(/unsubscribe at any time/);
    expect(c.faq[1].a).toMatch(/unsubscribe at any time, and your email will not be shared/);
  });
});
