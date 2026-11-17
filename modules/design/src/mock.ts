/**
 * Deterministic MOCK responses for design generation. Screens are assembled from the
 * venture's own name, audience and promise into the screen class vocabulary. The output
 * still passes through render.sanitize like any model output would.
 */
import { registerMockResponder } from "@aitherly/infra";
import { registerDesignSpecs } from "./prompts";
import { esc } from "@aitherly/infra/render";
import type { DesignTokens } from "@aitherly/contracts";
import { discover, refineScreen, reviewScreen, uxArchitecture, type DesignBrief, type Discovery, type Review, type ScreenKindV2, type ScreenPlan } from "./archetypes";
import { screenHtmlV2 } from "./templates";

export interface DesignCtx {
  name: string; tagline: string; customer: string; problem: string; solution: string; differentiation: string;
  price: number | null; unit: string | null; platform: "web" | "mobile";
  market?: string; businessModel?: string; spaceBrief?: string; competitors?: string[];
}

export const SCREEN_KINDS = {
  landing: "Landing page", pricing: "Pricing", signup: "Sign up", dashboard: "Dashboard", features: "How it works",
  "mobile-home": "Home", "mobile-detail": "Detail", "mobile-signup": "Welcome",
} as const;
export type ScreenKind = keyof typeof SCREEN_KINDS;

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const low = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
/** Shorten to a whole clause (never mid-phrase): cut at a clause boundary before n chars. */
const trim = (s: string, n: number) => {
  const clean = s.trim().replace(/[.\s]+$/, "");
  if (clean.length <= n) return clean;
  const parts = clean.split(/,|;| who | that | with | so | because | and /);
  let out = parts[0];
  for (const p of parts.slice(1)) { if ((out + p).length > n) break; out = clean.slice(0, clean.indexOf(p) + p.length); }
  return out.length <= n + 20 ? out.trim() : out.slice(0, n).replace(/\s+\S*$/, "");
};
/** A short audience label: the noun phrase before "who", "in", "that" or a comma. */
const audience = (s: string) => (s || "people like you").split(/,| who | in | that | across /)[0].trim().replace(/[.\s]+$/, "");
const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

export function planScreens(prompt: string, platform: "web" | "mobile", count?: number): ScreenKind[] {
  const p = prompt.toLowerCase();
  if (platform === "mobile") {
    const k: ScreenKind[] = ["mobile-home", "mobile-detail", "mobile-signup"];
    return k.slice(0, count ?? 3);
  }
  const wanted: ScreenKind[] = [];
  if (/landing|home|marketing|hero/.test(p) || !wanted.length) wanted.push("landing");
  if (/pric|plan|subscription|checkout/.test(p)) wanted.push("pricing");
  if (/dashboard|admin|app|analytics|account/.test(p)) wanted.push("dashboard");
  if (/how it works|feature|about/.test(p)) wanted.push("features");
  if (/sign ?up|onboard|register|login|waitlist/.test(p)) wanted.push("signup");
  for (const k of ["pricing", "signup", "dashboard"] as ScreenKind[]) if (wanted.length < (count ?? 3) && !wanted.includes(k)) wanted.push(k);
  return [...new Set(wanted)].slice(0, count ?? 3);
}

function nav(c: DesignCtx) {
  return `<nav class="nav" data-role="nav"><div class="brand"><span class="icon-sm"><i data-icon="sparkle"></i></span><span>${esc(c.name)}</span></div>
<div class="nav-links"><span>How it works</span><span>Pricing</span><span>Stories</span></div>
<a class="btn btn-primary" href="#">Get started</a></nav>`;
}

function footer(c: DesignCtx) {
  return `<footer class="footer" data-role="footer"><div class="container row" style="justify-content: space-between"><span>${esc(c.name)}</span><span>Privacy · Terms · Contact</span></div></footer>`;
}

export function screenHtml(kind: ScreenKind, c: DesignCtx, seed: number): string {
  const price = c.price ? `$${c.price.toFixed(c.price % 1 ? 2 : 0)}` : "{{price}}";
  const unit = c.unit ?? "month";
  const promise = trim(c.tagline || c.solution || `A better way for ${low(audience(c.customer))}`, 70);
  const pain = trim(c.problem || "the problem you described", 110);
  const who = audience(c.customer);
  const diff = trim(c.differentiation || "Built for one job and done properly", 120);
  const benefits = [
    { icon: "bolt", title: "Faster first result", body: `Get to the outcome in your first session instead of after weeks of setup.` },
    { icon: "target", title: `Made for ${low(trim(who, 40))}`, body: cap(diff) + "." },
    { icon: "shield", title: "No risk to try", body: "Start small, see the value, and only then commit." },
  ];
  const quoteNames = ["Dana Whitfield", "Ravi Menon", "Ines Okafor", "Tomas Lindqvist"];
  switch (kind) {
    case "landing":
      return `<div class="screen">${nav(c)}
<section class="hero" data-role="hero"><div class="container split"><div class="stack-lg">
<span class="eyebrow"><i data-icon="sparkle"></i> For ${esc(low(trim(who, 50)))}</span>
<h1 class="h1">${esc(cap(promise))}</h1>
<p class="lead">${esc(c.solution ? cap(trim(c.solution, 150)) + "." : `${c.name} takes care of ${low(pain)}.`)}</p>
<div class="row"><a class="btn btn-primary" href="#">Start free <i data-icon="arrow-right"></i></a><a class="btn btn-secondary" href="#">See how it works</a></div>
<p class="small muted">No card needed. Cancel any time.</p></div>
<div class="media" data-role="hero-visual"><i data-icon="layers"></i></div></div></section>
<section class="section section-alt"><div class="container stack-lg"><div class="stack"><span class="eyebrow">Why ${esc(c.name)}</span><h2 class="h2">Everything you need for the first win, nothing you do not</h2></div>
<div class="grid-3">${benefits.map((b) => `<div class="card stack"><span class="icon"><i data-icon="${b.icon}"></i></span><h3 class="h3">${esc(b.title)}</h3><p class="body">${esc(b.body)}</p></div>`).join("")}</div></div></section>
<section class="section"><div class="container split"><div class="stack"><span class="eyebrow">How it works</span><h2 class="h2">Three steps from sign up to result</h2>
<ul class="list"><li><span class="icon-sm"><i data-icon="check-circle"></i></span><span class="body">Tell us about your situation in two minutes.</span></li><li><span class="icon-sm"><i data-icon="check-circle"></i></span><span class="body">${esc(c.name)} sets up the first version for you.</span></li><li><span class="icon-sm"><i data-icon="check-circle"></i></span><span class="body">Review, adjust and keep going at your pace.</span></li></ul></div>
<div class="card stack"><p class="body">"We stopped losing time to ${esc(low(trim(pain, 50)))}. The first week paid for itself."</p><div class="row"><span class="avatar">${initials(quoteNames[seed % 4])}</span><div><p class="small"><strong>${quoteNames[seed % 4]}</strong></p><p class="small muted">Sample testimonial, replace with a real one</p></div></div></div></div></section>
<section class="section section-alt"><div class="container stack" style="align-items: center; text-align: center"><h2 class="h2">Ready to try ${esc(c.name)}?</h2><p class="lead">Join the first group of ${esc(low(trim(who, 40)))} and shape what we build next.</p><a class="btn btn-primary" href="#">Start free</a></div></section>
${footer(c)}</div>`;
    case "pricing":
      return `<div class="screen">${nav(c)}
<section class="section"><div class="container stack-lg"><div class="stack" style="align-items: center; text-align: center"><span class="eyebrow">Pricing</span><h1 class="h2">Simple plans that grow with you</h1><p class="lead">Start with what you need today. Change plans whenever you like.</p></div>
<div class="grid-3">
<div class="card stack"><h3 class="h3">Starter</h3><p class="body">Try ${esc(c.name)} on one real problem.</p><p class="price">Free</p><ul class="list"><li><i data-icon="check"></i><span class="body">Core features</span></li><li><i data-icon="check"></i><span class="body">Email support</span></li></ul><a class="btn btn-secondary" href="#">Start free</a></div>
<div class="card stack" style="border-color: var(--primary); border-width: 2px"><div class="row" style="justify-content: space-between"><h3 class="h3">Standard</h3><span class="badge">Most chosen</span></div><p class="body">For ${esc(low(trim(who, 40)))} who use it every week.</p><p class="price">${esc(price)}<span class="small muted"> per ${esc(unit)}</span></p><ul class="list"><li><i data-icon="check"></i><span class="body">Everything in Starter</span></li><li><i data-icon="check"></i><span class="body">Priority support</span></li><li><i data-icon="check"></i><span class="body">Saved history</span></li></ul><a class="btn btn-primary" href="#">Choose Standard</a></div>
<div class="card stack"><h3 class="h3">Team</h3><p class="body">Share ${esc(c.name)} across a small team.</p><p class="price">Talk to us</p><ul class="list"><li><i data-icon="check"></i><span class="body">Shared workspace</span></li><li><i data-icon="check"></i><span class="body">Onboarding call</span></li></ul><a class="btn btn-secondary" href="#">Contact sales</a></div>
</div><p class="small muted" style="text-align: center">Prices are placeholders from your Numbers page until you confirm them.</p></div></section>${footer(c)}</div>`;
    case "signup":
      return `<div class="screen"><section class="section"><div class="container split"><div class="stack-lg"><div class="brand"><span class="icon-sm"><i data-icon="sparkle"></i></span><span>${esc(c.name)}</span></div>
<h1 class="h2">Create your account</h1><p class="lead">It takes about a minute. You can invite your team later.</p>
<div class="stack"><label class="field">Full name<input class="input" type="text" placeholder="Alex Rivera"></label><label class="field">Work email<input class="input" type="email" placeholder="alex@company.com"></label>
<label class="field">What do you want to solve first?<input class="input" type="text" placeholder="${esc(trim(pain, 60))}"></label>
<a class="btn btn-primary" href="#">Create account</a><p class="small muted">By continuing you agree to the terms and privacy policy.</p></div></div>
<div class="card-flat stack"><span class="eyebrow">What you get</span><ul class="list"><li><i data-icon="check-circle"></i><span class="body">${esc(cap(promise))}</span></li><li><i data-icon="check-circle"></i><span class="body">Your data stays yours</span></li><li><i data-icon="check-circle"></i><span class="body">Help from a real person when you need it</span></li></ul></div></div></section></div>`;
    case "dashboard":
      return `<div class="screen"><nav class="nav"><div class="brand"><span class="icon-sm"><i data-icon="sparkle"></i></span><span>${esc(c.name)}</span></div><div class="nav-links"><span>Overview</span><span>Activity</span><span>Settings</span></div><span class="avatar">AR</span></nav>
<section class="section-tight"><div class="container stack-lg"><div class="row" style="justify-content: space-between"><div class="stack" style="gap: 4px"><h1 class="h2">Good morning, Alex</h1><p class="body">Here is what changed since yesterday.</p></div><a class="btn btn-primary" href="#"><i data-icon="plus"></i> New request</a></div>
<div class="grid-4"><div class="card stat"><span class="stat-label">Open items</span><span class="stat-value">14</span></div><div class="card stat"><span class="stat-label">Completed this week</span><span class="stat-value">37</span></div><div class="card stat"><span class="stat-label">Time saved</span><span class="stat-value">6.5 h</span></div><div class="card stat"><span class="stat-label">Satisfaction</span><span class="stat-value">4.7</span></div></div>
<div class="card stack"><div class="row" style="justify-content: space-between"><h2 class="h3">Recent activity</h2><span class="pill">Sample data</span></div>
<table class="table"><thead><tr><th>Item</th><th>Status</th><th>Updated</th></tr></thead><tbody><tr><td>Weekly summary</td><td><span class="badge">Done</span></td><td>9:42</td></tr><tr><td>Follow up with supplier</td><td><span class="pill">In progress</span></td><td>Yesterday</td></tr><tr><td>Review new sign ups</td><td><span class="pill">Waiting</span></td><td>Mon</td></tr></tbody></table></div></div></section></div>`;
    case "features":
      return `<div class="screen">${nav(c)}<section class="section"><div class="container stack-lg"><div class="stack"><span class="eyebrow">How it works</span><h1 class="h2">From ${esc(low(trim(pain, 50)))} to done</h1><p class="lead">${esc(cap(diff))}.</p></div>
<div class="grid-3">${["Tell us what you need", "We set it up", "You stay in control"].map((t, i) => `<div class="card stack"><span class="pill">Step ${i + 1}</span><h3 class="h3">${t}</h3><p class="body">${["A short guided start captures what matters to you.", `${esc(c.name)} prepares a first version you can use the same day.`, "Change anything, any time. Nothing happens without your say."][i]}</p></div>`).join("")}</div></div></section>${footer(c)}</div>`;
    case "mobile-home":
      return `<div class="screen"><div class="app-bar"><div class="brand">${esc(c.name)}</div><i data-icon="bell"></i></div>
<section class="section-tight"><div class="container stack-lg"><div class="stack" style="gap: 6px"><p class="small muted">Today</p><h1 class="h2">Hi Alex</h1></div>
<div class="card stack"><span class="eyebrow">Next up</span><h2 class="h3">${esc(cap(trim(promise, 60)))}</h2><p class="body">Ready in about ten minutes.</p><a class="btn btn-primary" href="#">Start</a></div>
<div class="grid-2"><div class="card stat"><span class="stat-label">This week</span><span class="stat-value">5</span></div><div class="card stat"><span class="stat-label">Streak</span><span class="stat-value">3 days</span></div></div>
<div class="stack"><h3 class="h3">Suggested</h3><div class="card row"><span class="icon"><i data-icon="star"></i></span><div class="stack" style="gap: 2px"><strong class="small">Quick win</strong><span class="small muted">Two minutes, fits any day</span></div></div><div class="card row"><span class="icon"><i data-icon="calendar"></i></span><div class="stack" style="gap: 2px"><strong class="small">Plan the week</strong><span class="small muted">Set three priorities</span></div></div></div></div></section>
<div class="tab-bar"><span><i data-icon="home"></i>Home</span><span><i data-icon="search"></i>Explore</span><span><i data-icon="chart"></i>Progress</span><span><i data-icon="user"></i>You</span></div></div>`;
    case "mobile-detail":
      return `<div class="screen"><div class="app-bar"><i data-icon="arrow-right" style="transform: rotate(180deg)"></i><strong class="small">Details</strong><i data-icon="heart"></i></div>
<div class="media media-wide"><i data-icon="image"></i></div><section class="section-tight"><div class="container stack-lg"><div class="stack" style="gap: 6px"><span class="badge">Recommended</span><h1 class="h2">${esc(cap(trim(promise, 50)))}</h1><p class="body">${esc(cap(diff))}.</p></div>
<ul class="list"><li><i data-icon="clock"></i><span class="body">About 10 minutes</span></li><li><i data-icon="check-circle"></i><span class="body">Works for ${esc(low(trim(who, 40)))}</span></li></ul>
<a class="btn btn-primary" href="#">Continue for ${esc(price)}</a></div></section></div>`;
    case "mobile-signup":
      return `<div class="screen"><section class="section"><div class="container stack-lg" style="text-align: center; align-items: center"><span class="icon"><i data-icon="sparkle"></i></span><h1 class="h2">Welcome to ${esc(c.name)}</h1><p class="lead">${esc(cap(promise))}.</p>
<div class="stack" style="width: 100%"><input class="input" type="email" placeholder="Email address"><a class="btn btn-primary" href="#">Continue</a><a class="btn btn-ghost" href="#">I already have an account</a></div></div></section></div>`;
  }
}

export function registerDesignResponders() {
  registerDesignSpecs();
  registerMockResponder("design.plan_screens", (input: { prompt: string; platform: "web" | "mobile"; count?: number; ctx: DesignCtx }) => {
    const kinds = planScreens(input.prompt, input.platform, input.count);
    return { text: `Planned ${kinds.length} screens: ${kinds.map((k) => SCREEN_KINDS[k]).join(", ")}. Visual direction: calm, high contrast, one primary action per screen.`, data: { kinds } };
  });
  registerMockResponder("design.discovery", (input: { brief: DesignBrief; prompt: string }) => {
    const d = discover(input.brief, input.prompt);
    return { text: `${d.industry} product for ${d.audience}: ${d.personality.tone}; main goal is to ${d.conversionGoal}.`, data: d };
  });
  registerMockResponder("design.ux_architecture", (input: { discovery: Discovery; kinds: ScreenKindV2[] }) => {
    const screens = uxArchitecture(input.discovery, input.kinds);
    return { text: `Planned ${screens.length} screens: ${screens.map((x) => `${SCREEN_KINDS[x.kind as ScreenKind] ?? x.kind} (${x.sections.length} sections)`).join(", ")}.`, data: { screens } };
  });
  registerMockResponder("design.review", (input: { kind: ScreenKindV2; html: string; tokens: DesignTokens; platform: "web" | "mobile" }) => {
    const r = reviewScreen(input.html, input.kind, input.tokens, input.platform);
    return { text: `Scored ${r.score}/100${r.issues.length ? `; ${r.issues.length} issue${r.issues.length === 1 ? "" : "s"} to fix` : ""}.`, data: r };
  });
  registerMockResponder("design.refine", (input: { kind: ScreenKindV2; html: string; issues: Review["issues"]; name: string }) => {
    const html = refineScreen(input.html, { score: 0, issues: input.issues, strengths: [] }, input.kind, input.name);
    return { text: `Fixed: ${input.issues.map((x) => x.code).join(", ")}.`, data: { html, score: Math.min(100, 100 - Math.max(0, input.issues.length - 1) * 8) } };
  });
  registerMockResponder("design.screen", (input: { kind: ScreenKind; ctx: DesignCtx; discovery?: Discovery; plan?: ScreenPlan }, { seed }) => {
    const html = input.discovery && input.plan
      ? screenHtmlV2(input.kind as ScreenKindV2, input.ctx as DesignBrief, input.discovery, input.plan)
      : screenHtml(input.kind, input.ctx, seed);
    return { text: `Drew the ${SCREEN_KINDS[input.kind].toLowerCase()} screen with one primary action and real copy from your brief.`, data: { html } };
  });
  registerMockResponder("design.edit", (input: { instruction: string; text: string; tag: string }) => {
    const ins = input.instruction.toLowerCase();
    let value = input.text;
    if (/short|concise|tight/.test(ins)) value = value.split(/[.,:;]/)[0].split(" ").slice(0, 8).join(" ");
    else if (/friendl|warm/.test(ins)) value = value.replace(/^./, (c) => c.toUpperCase()).replace(/\.?$/, "") + ", with you every step";
    else if (/urgent|action|cta/.test(ins)) value = /^(start|get|try|join)/i.test(value) ? value : `Start ${value.charAt(0).toLowerCase()}${value.slice(1)}`;
    else if (/benefit|outcome/.test(ins)) value = `Get ${value.charAt(0).toLowerCase()}${value.slice(1)} without the busywork`;
    else value = value.replace(/\.?$/, "") + (input.tag.startsWith("h") ? "" : ".");
    return { text: `Rewrote the ${input.tag} following "${input.instruction}".`, data: { value: value.slice(0, 300) } };
  });
}
