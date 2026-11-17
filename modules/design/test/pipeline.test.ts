import { describe, expect, it } from "vitest";
import { sanitize, DEFAULT_TOKENS } from "@aitherly/infra/render";
import { chooseKinds, contrast, discover, refineScreen, reviewScreen, uxArchitecture, visualDirection, type DesignBrief, type ScreenKindV2 } from "../src/archetypes";
import { screenHtmlV2 } from "../src/templates";

const brief = (o: Partial<DesignBrief>): DesignBrief => ({ name: "Acme", tagline: "", customer: "", problem: "", solution: "", differentiation: "", price: null, unit: null, platform: "web", ...o });
const ALL: ScreenKindV2[] = ["landing", "pricing", "signup", "dashboard", "features", "mobile-home", "mobile-detail", "mobile-signup"];

describe("discovery", () => {
  it("does not apply one template to every industry", () => {
    expect(discover(brief({ solution: "Online pre-orders for our bakery with pickup slots" })).archetype).toBe("food");
    expect(discover(brief({ customer: "Patients of small physiotherapy clinics", solution: "Appointment booking" })).archetype).toBe("health");
    expect(discover(brief({ solution: "Invoice and cash flow tracking for freelancers" })).archetype).toBe("finance");
    expect(discover(brief({ solution: "A marketplace where hosts list garden rooms for rent" })).archetype).toBe("marketplace");
    expect(discover(brief({ solution: "Short courses for nurses moving into management" })).archetype).toBe("education");
    expect(discover(brief({ solution: "Workflow automation for operations teams" })).archetype).toBe("saas");
  });

  it("reads the design-space brief first", () => {
    const d = discover(brief({ solution: "Workflow software for teams", spaceBrief: "Booking page for our dental clinic patients" }));
    expect(d.archetype).toBe("health");
    expect(d.primaryAction).toMatch(/appointment/i);
  });

  it("plans UX before drawing and keeps tokens as the source of truth", () => {
    const d = discover(brief({ solution: "Invoice tracking" }));
    const kinds = chooseKinds(d, "landing and dashboard", "web", 3);
    expect(kinds).toContain("dashboard");
    const plans = uxArchitecture(d, kinds);
    expect(plans.every((p) => p.sections.length >= 3 && p.primaryAction)).toBe(true);
    expect(visualDirection(DEFAULT_TOKENS, d).tokens).toMatch(/only the token/);
  });
});

describe("screens", () => {
  const ventures = [
    brief({ name: "Crumb & Co", solution: "online pre-orders for our bakery", customer: "Busy office workers near the shop", problem: "Long lunchtime queues" }),
    brief({ name: "Ledgerly", solution: "invoice and cash flow tracking", customer: "Freelance designers", problem: "Late payments and messy spreadsheets", price: 12, unit: "month" }),
    brief({ name: "Roomly", solution: "a marketplace where hosts list garden rooms for rent", customer: "Remote workers" }),
    brief({ name: "Careline", solution: "appointment booking for physiotherapy clinics", customer: "Patients" }),
  ];

  it("look different by archetype and use the venture's own words", () => {
    const html = ventures.map((v) => { const d = discover(v); return screenHtmlV2("landing", v, d, uxArchitecture(d, ["landing"])[0]); });
    expect(html[0]).toContain("menu-item");
    expect(html[1]).toContain("section-ink");
    expect(html[2]).toContain("listing");
    expect(new Set(html.map((h) => h.slice(0, 600))).size).toBe(4);
    expect(html[0]).toContain("Crumb &amp; Co");
    expect(html.every((h) => !/lorem ipsum/i.test(h))).toBe(true);
  });

  it("are honest, survive the sanitiser unchanged in structure, and pass review", () => {
    for (const v of ventures) for (const kind of ALL) {
      const d = discover({ ...v, platform: kind.startsWith("mobile") ? "mobile" : "web" });
      const html = screenHtmlV2(kind, v, d, uxArchitecture(d, [kind])[0]);
      if (/kpi-value|stat-value/.test(html)) expect(html, `${kind} figures`).toMatch(/sample data/i);
      if (/class="quote"/.test(html)) expect(html, `${kind} testimonial`).toMatch(/Sample testimonial/);
      const clean = sanitize(html).html;
      expect(clean).not.toMatch(/<script|on[a-z]+=|javascript:/i);
      expect(clean).toContain('class="screen"');
      const r = reviewScreen(html, kind, DEFAULT_TOKENS, kind.startsWith("mobile") ? "mobile" : "web");
      expect(r.score, `${v.name} ${kind}: ${JSON.stringify(r.issues)}`).toBeGreaterThanOrEqual(80);
    }
  });
});

describe("review and refinement", () => {
  it("flags unlabelled figures and long headings, and refinement fixes them", () => {
    const bad = `<div class="screen"><nav class="nav"></nav><h1 class="h1">${"A very long heading that keeps going ".repeat(4)}</h1><div class="grid-4"><div class="kpi"><span class="kpi-value">4,812</span></div></div><a class="btn btn-primary">Go</a></div>`;
    const r = reviewScreen(bad, "dashboard", DEFAULT_TOKENS, "web");
    expect(r.issues.map((i) => i.code)).toEqual(expect.arrayContaining(["honesty", "copy"]));
    const fixed = refineScreen(bad, r, "dashboard", "Acme");
    const after = reviewScreen(fixed, "dashboard", DEFAULT_TOKENS, "web");
    expect(after.score).toBeGreaterThan(r.score);
    expect(fixed).toMatch(/Sample data/);
  });

  it("checks colour contrast from the tokens", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
    const low = { ...DEFAULT_TOKENS, colors: { ...DEFAULT_TOKENS.colors, primary: "#DDDDDD", primaryText: "#FFFFFF" } };
    const r = reviewScreen(`<div class="screen"><nav class="nav"></nav><h1 class="h1">Hi</h1><a class="btn btn-primary">Go</a><footer class="footer"></footer></div>`, "landing", low, "web");
    expect(r.issues.some((i) => i.code === "accessibility")).toBe(true);
  });
});
