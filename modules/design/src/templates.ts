/**
 * Screen templates v2: archetype-aware layouts in the extended class vocabulary. Used for mock-mode
 * generation and as the reference shape for model output. All copy comes from the venture brief;
 * every figure, person or review is visibly labelled as a placeholder.
 */
import { esc } from "@aitherly/infra/render";
import type { Archetype, DesignBrief, Discovery, ScreenKindV2, ScreenPlan } from "./archetypes";

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const low = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const clause = (s: string, n: number) => {
  const c = (s || "").trim().replace(/[.\s]+$/, "");
  if (c.length <= n) return c;
  const cut = c.slice(0, n);
  const at = Math.max(cut.lastIndexOf(","), cut.lastIndexOf(";"), cut.lastIndexOf(" and "), cut.lastIndexOf(" who "));
  return (at > n * 0.5 ? cut.slice(0, at) : cut.replace(/\s+\S*$/, "")).trim();
};
const e = (s: string) => esc(s);

interface Copy { features: [string, string, string][]; steps: [string, string][]; kpis: [string, string, string][]; items: string[]; faq: [string, string][] }
const COPY: Record<Archetype, Copy> = {
  saas: {
    features: [["bolt", "Set up in minutes", "Connect what you already use and see the first result the same day."], ["layers", "One shared workspace", "Everyone works from the same up-to-date view."], ["shield", "Secure by default", "Permissions, audit trail and backups without extra work."]],
    steps: [["Connect", "Bring in your existing data in a few clicks."], ["Configure", "Pick the workflow that matches how you work."], ["Run", "Track progress and act on what needs attention."]],
    kpis: [["Active projects", "12", "+3 this week"], ["Tasks completed", "148", "+18%"], ["Hours saved", "26", "this month"], ["Team members", "8", "2 invited"]],
    items: ["Onboarding checklist", "Quarterly report", "Client renewal", "Data import"],
    faq: [["Is there a free trial?", "Yes. Try every feature before you decide."], ["Can I cancel any time?", "Yes, from your account settings."]],
  },
  marketplace: {
    features: [["search", "Find the right match", "Search and filters that surface what fits, fast."], ["shield", "Verified listings", "Every listing is reviewed before it goes live."], ["check-circle", "Pay safely", "Payment is held until both sides confirm."]],
    steps: [["Search", "Filter by location, price and availability."], ["Compare", "See details, photos and terms side by side."], ["Book", "Confirm and pay securely in one step."]],
    kpis: [["New listings", "42", "this week"], ["Bookings", "17", "+5"], ["Response time", "2 h", "median"], ["Repeat users", "31%", "of buyers"]],
    items: ["Bright studio near the centre", "Weekend equipment hire", "Shared workspace desk", "Garden room for events"],
    faq: [["How are listings checked?", "Each listing is reviewed before it is published."], ["When am I charged?", "Only when the booking is confirmed."]],
  },
  food: {
    features: [["clock", "Ready when you are", "Order ahead and collect without the queue."], ["heart", "Made fresh daily", "Small batches, seasonal ingredients."], ["map-pin", "Pickup or delivery", "Choose what suits your day."]],
    steps: [["Choose", "Browse today's menu."], ["Order", "Pay online in seconds."], ["Enjoy", "Collect or have it delivered."]],
    kpis: [["Orders today", "64", "+12 vs last week"], ["Average ticket", "$18", "sample"], ["Pickup share", "58%", "of orders"], ["Top item", "Seasonal bowl", "sample"]],
    items: ["Seasonal bowl", "Sourdough sandwich", "House salad", "Daily soup"],
    faq: [["Do you cater events?", "Yes, ask us for a catering quote."], ["Are allergens listed?", "Every item lists its allergens."]],
  },
  health: {
    features: [["calendar", "Book in minutes", "Choose a time that works and get a reminder."], ["shield", "Private and secure", "Your information is protected and only shared with your care team."], ["user", "Real professionals", "Qualified practitioners, not chatbots."]],
    steps: [["Tell us what you need", "A few short questions to find the right care."], ["Book a time", "In person or online."], ["Get support", "Follow-ups and notes in one place."]],
    kpis: [["Appointments today", "9", "2 online"], ["Waiting list", "4", "people"], ["Follow-ups due", "6", "this week"], ["No-show rate", "5%", "sample"]],
    items: ["Initial consultation", "Follow-up session", "Online check-in", "Care plan review"],
    faq: [["Do I need a referral?", "Not for most services."], ["Can I book online?", "Yes, any time of day."]],
  },
  education: {
    features: [["play", "Learn by doing", "Short lessons with practice built in."], ["chart", "See your progress", "Know exactly what to learn next."], ["users", "Learn with others", "Cohorts, feedback and real projects."]],
    steps: [["Pick a course", "Start from your level."], ["Learn weekly", "Short lessons that fit your schedule."], ["Show your work", "Finish with a real project."]],
    kpis: [["Active learners", "214", "sample"], ["Lessons completed", "1,280", "+9%"], ["Completion rate", "63%", "sample"], ["Average rating", "4.6", "sample"]],
    items: ["Foundations", "Practical projects", "Advanced techniques", "Capstone"],
    faq: [["How long does a course take?", "Most take four to six weeks."], ["Is there a certificate?", "Yes, when you finish the project."]],
  },
  finance: {
    features: [["chart", "See every number", "Balances, cash flow and what is due, always current."], ["shield", "Bank-grade security", "Encryption, approvals and a full audit trail."], ["check-circle", "Close faster", "Reconcile and report in a fraction of the time."]],
    steps: [["Connect accounts", "Read-only connections to your banks."], ["Categorise", "Rules do most of the work."], ["Report", "Share clean numbers with your accountant."]],
    kpis: [["Cash balance", "$84,200", "sample"], ["Invoices due", "$12,450", "7 open"], ["Runway", "14 months", "sample"], ["Spend this month", "$9,870", "-6%"]],
    items: ["Invoice #1042", "Supplier payment", "Card spend review", "Payroll run"],
    faq: [["Is my data safe?", "Read-only access, encrypted at rest and in transit."], ["Do you replace my accountant?", "No, we make their work faster."]],
  },
  commerce: {
    features: [["star", "Made to last", "Materials chosen for quality, not trends."], ["map-pin", "Fast, tracked delivery", "Clear delivery dates at checkout."], ["arrow-right", "Easy returns", "Thirty days to change your mind."]],
    steps: [["Browse", "Find the piece you love."], ["Order", "Secure checkout in seconds."], ["Receive", "Tracked delivery to your door."]],
    kpis: [["Orders", "38", "today"], ["Conversion", "2.4%", "sample"], ["Average order", "$56", "sample"], ["Returns", "3%", "sample"]],
    items: ["Signature piece", "Everyday essential", "Limited edition", "Gift set"],
    faq: [["How long is delivery?", "Usually two to four working days."], ["Can I return items?", "Yes, within thirty days."]],
  },
  services: {
    features: [["target", "Focused on outcomes", "Clear goals agreed before work starts."], ["users", "Senior attention", "You work directly with experienced people."], ["calendar", "Predictable delivery", "Fixed scopes, clear timelines."]],
    steps: [["Discovery call", "We understand your goal and constraints."], ["Proposal", "A fixed scope and price."], ["Delivery", "Regular check-ins until it is done."]],
    kpis: [["Active clients", "6", "sample"], ["Proposals out", "3", "this month"], ["Utilisation", "72%", "sample"], ["Pipeline", "$48k", "sample"]],
    items: ["Strategy workshop", "Implementation sprint", "Ongoing support", "Audit"],
    faq: [["How do you price work?", "Fixed scopes agreed up front."], ["How soon can you start?", "Usually within two weeks."]],
  },
  community: {
    features: [["users", "Meet your people", "A welcoming space with others who share your goals."], ["calendar", "Regular events", "Online and in-person sessions every month."], ["book", "Shared knowledge", "Guides and answers from members."]],
    steps: [["Join", "Create your profile in a minute."], ["Introduce yourself", "Say hello and find your groups."], ["Take part", "Join events and conversations."]],
    kpis: [["Members", "1,240", "sample"], ["New this week", "36", "sample"], ["Events this month", "5", "sample"], ["Active threads", "88", "sample"]],
    items: ["Monthly meetup", "Beginners' circle", "Ask-me-anything", "Project showcase"],
    faq: [["Is it free to join?", "There is a free tier and a supporter membership."], ["Are events online?", "Both online and in person."]],
  },
  consumer: {
    features: [["bolt", "Two minutes a day", "Small steps that fit any routine."], ["chart", "See your progress", "Streaks and milestones that keep you going."], ["heart", "Made for you", "Suggestions adapt to how you use it."]],
    steps: [["Set a goal", "Pick what you want to change."], ["Show up daily", "One small action at a time."], ["Celebrate progress", "Milestones as you go."]],
    kpis: [["This week", "5", "sessions"], ["Streak", "3 days", "keep going"], ["Goal progress", "60%", "sample"], ["Minutes", "42", "this week"]],
    items: ["Quick win", "Plan the week", "Reflect", "Challenge"],
    faq: [["Is there a free version?", "Yes, the core features are free."], ["Can I use it offline?", "Most features work offline."]],
  },
};

const nav = (b: DesignBrief, d: Discovery) => `<nav class="nav"><div class="brand"><span class="icon-sm"><i data-icon="sparkle"></i></span><span>${e(b.name)}</span></div><div class="nav-links">${d.nav.map((n) => `<span>${e(n)}</span>`).join("")}</div><a class="btn btn-primary" href="#">${e(d.primaryAction)}</a></nav>`;
const footer = (b: DesignBrief, d: Discovery) => `<footer class="footer"><div class="container stack"><div class="row" style="justify-content: space-between"><div class="brand"><span>${e(b.name)}</span></div><div class="nav-links">${d.nav.map((n) => `<span>${e(n)}</span>`).join("")}</div></div><p class="small muted">© ${e(b.name)} · Privacy · Terms · Contact</p></div></footer>`;
const icon = (n: string) => `<i data-icon="${n}"></i>`;
const price = (b: DesignBrief) => (b.price ? `$${b.price.toFixed(b.price % 1 ? 2 : 0)}` : "{{price}}");

function heroVisual(b: DesignBrief, d: Discovery, c: Copy) {
  if (d.archetype === "food") return `<div class="card-raised stack"><span class="eyebrow">Today's menu</span>${c.items.map((it, i) => `<div class="menu-item"><span><strong>${e(it)}</strong><br><span class="small muted">Seasonal, made this morning</span></span><span class="small"><strong>${i === 0 ? price(b) : "{{price}}"}</strong></span></div>`).join("")}<p class="placeholder-note">Sample menu items, replace with your own</p></div>`;
  if (d.archetype === "marketplace" || d.archetype === "commerce") return `<div class="grid-2">${c.items.slice(0, 4).map((it) => `<div class="listing"><div class="media">${icon(d.archetype === "commerce" ? "star" : "image")}</div><strong class="small">${e(it)}</strong><span class="meta"><span>{{price}}</span><span>Sample listing</span></span></div>`).join("")}</div>`;
  return `<div class="window"><div class="window-bar"><span></span><span></span><span></span></div><div class="main"><div class="toolbar"><strong>${e(b.name)}</strong><span class="pill">Sample data</span></div><div class="grid-2">${c.kpis.slice(0, 2).map(([l, v, t]) => `<div class="kpi"><span class="stat-label">${e(l)}</span><span class="kpi-value">${e(v)}</span><span class="trend-up">${e(t)}</span></div>`).join("")}</div><div class="chart">${[38, 52, 46, 61, 58, 72, 80].map((h, i) => `<span class="bar${i < 5 ? " bar-muted" : ""}" style="height: ${h}%"></span>`).join("")}</div></div></div>`;
}

export function screenHtmlV2(kind: ScreenKindV2, b: DesignBrief, d: Discovery, plan: ScreenPlan): string {
  const c = COPY[d.archetype];
  const promise = cap(clause(b.tagline || b.solution || `A better way for ${low(d.audience)}`, 72));
  const pain = clause(b.problem || "the problem you described", 120);
  const diff = clause(b.differentiation || "Built for one job and done properly", 140);
  const sub = b.solution ? `${cap(clause(b.solution, 160))}.` : `${b.name} takes care of ${low(pain)}.`;
  const heroClass = d.personality.hero === "ink" ? "hero section-ink" : "hero";
  switch (kind) {
    case "landing": {
      const center = d.personality.hero === "center";
      const heroInner = center
        ? `<div class="container hero-center stack-lg"><span class="badge">${icon("sparkle")} For ${e(low(d.audience))}</span><h1 class="display">${e(promise)}</h1><p class="lead">${e(sub)}</p><div class="row" style="justify-content: center"><a class="btn btn-primary" href="#">${e(plan.primaryAction)} ${icon("arrow-right")}</a><a class="btn btn-secondary" href="#">${e(plan.secondaryAction)}</a></div>${d.archetype === "marketplace" ? `<div class="row" style="justify-content: center">${c.items.map((x, i) => `<span class="chip${i === 0 ? " active" : ""}">${e(x)}</span>`).join("")}</div>` : ""}</div>`
        : `<div class="container split"><div class="stack-lg"><span class="eyebrow">${icon("sparkle")} For ${e(low(d.audience))}</span><h1 class="display">${e(promise)}</h1><p class="lead">${e(sub)}</p><div class="row"><a class="btn btn-primary" href="#">${e(plan.primaryAction)} ${icon("arrow-right")}</a><a class="btn btn-secondary" href="#">${e(plan.secondaryAction)}</a></div><p class="small muted">${d.archetype === "food" ? "Order ahead, collect in minutes." : "No card needed to start."}</p></div>${heroVisual(b, d, c)}</div>`;
      return `<div class="screen">${nav(b, d)}
<section class="${heroClass}">${heroInner}</section>
${center ? `<section class="section-tight"><div class="container">${heroVisual(b, d, c)}</div></section>` : ""}
<section class="section section-alt"><div class="container stack-lg"><div class="stack"><span class="eyebrow">Why ${e(b.name)}</span><h2 class="h2">${e(cap(clause(`Stop losing time to ${low(pain)}`, 80)))}</h2></div>
<div class="grid-3">${c.features.map(([i, t, x]) => `<div class="card card-feature"><span class="icon">${icon(i)}</span><h3 class="h3">${e(t)}</h3><p class="body">${e(x)}</p></div>`).join("")}</div></div></section>
<section class="section"><div class="container stack-lg"><div class="stack"><span class="eyebrow">How it works</span><h2 class="h2">${e(cap(clause(diff, 80)))}</h2></div><div class="steps">${c.steps.map(([t, x], i) => `<div class="step"><span class="step-num">${i + 1}</span><h3 class="h3">${e(t)}</h3><p class="body">${e(x)}</p></div>`).join("")}</div></div></section>
<section class="section section-accent"><div class="container split"><div class="quote"><span class="placeholder-note">Sample testimonial, replace with a real one</span><p class="lead">"${e(cap(clause(`We finally stopped worrying about ${low(pain)}`, 110)))}."</p><div class="row"><span class="avatar">AB</span><span class="small muted">Early customer · placeholder</span></div></div>
<div class="stack"><h2 class="h3">Questions</h2>${c.faq.map(([q, a]) => `<div class="faq-item"><strong>${e(q)}</strong><span class="body">${e(a)}</span></div>`).join("")}</div></div></section>
<section class="section"><div class="container"><div class="cta-band"><div class="stack" style="gap: 6px"><h2 class="h2">${e(cap(clause(`Ready to try ${b.name}?`, 60)))}</h2><p class="body">Join the first ${e(low(d.audience))} and shape what comes next.</p></div><a class="btn btn-primary" href="#">${e(plan.primaryAction)}</a></div></div></section>
${footer(b, d)}</div>`;
    }
    case "pricing":
      return `<div class="screen">${nav(b, d)}
<section class="section"><div class="container stack-lg"><div class="hero-center stack"><span class="eyebrow">Pricing</span><h1 class="h1">Plans for every stage</h1><p class="lead">Start small and upgrade when ${e(b.name)} is part of how you work.</p></div>
<div class="grid-3">
<div class="tier"><h3 class="h3">Starter</h3><p class="body">Try ${e(b.name)} on one real problem.</p><p class="price">Free</p>${["Core features", "Email support"].map((x) => `<span class="check">${icon("check")}${e(x)}</span>`).join("")}<a class="btn btn-secondary" href="#">Start free</a></div>
<div class="tier tier-featured"><div class="row" style="justify-content: space-between"><h3 class="h3">Standard</h3><span class="badge">Recommended</span></div><p class="body">For ${e(low(d.audience))} who use it every week.</p><p class="price">${e(price(b))}<span class="small muted"> / ${e(b.unit ?? "month")}</span></p>${["Everything in Starter", "Priority support", "History and exports"].map((x) => `<span class="check">${icon("check")}${e(x)}</span>`).join("")}<a class="btn btn-primary" href="#">Choose Standard</a></div>
<div class="tier"><h3 class="h3">Team</h3><p class="body">Share ${e(b.name)} across a small team.</p><p class="price">Custom</p>${["Shared workspace", "Onboarding call"].map((x) => `<span class="check">${icon("check")}${e(x)}</span>`).join("")}<a class="btn btn-secondary" href="#">Talk to us</a></div>
</div><p class="placeholder-note" style="text-align: center">Prices come from your Numbers page; {{price}} means none is saved yet.</p>
<div class="grid-2">${c.faq.map(([q, a]) => `<div class="faq-item"><strong>${e(q)}</strong><span class="body">${e(a)}</span></div>`).join("")}</div></div></section>${footer(b, d)}</div>`;
    case "signup":
      return `<div class="screen"><section class="section"><div class="container split"><div class="stack-lg"><div class="brand"><span class="icon-sm">${icon("sparkle")}</span><span>${e(b.name)}</span></div>
<h1 class="h2">Create your account</h1><p class="lead">${e(promise)}. It takes about a minute.</p>
<div class="stack"><div class="form-grid"><label class="field">First name<input class="input" type="text" placeholder="Alex"></label><label class="field">Last name<input class="input" type="text" placeholder="Rivera"></label></div><label class="field">Email<input class="input" type="email" placeholder="alex@example.com"></label>
<a class="btn btn-primary" href="#">Create account</a><p class="small muted">By continuing you agree to the terms and privacy policy.</p></div></div>
<div class="card-raised stack"><span class="eyebrow">What you get</span>${c.features.map(([i, t]) => `<span class="check">${icon(i)}${e(t)}</span>`).join("")}<div class="alert">${icon("shield")}<span>Your data stays private and is never sold.</span></div></div></div></section></div>`;
    case "dashboard":
      return `<div class="screen"><div class="app-shell"><aside class="sidebar"><div class="brand" style="padding: 6px 10px 14px">${e(b.name)}</div>${["Overview", ...d.nav.slice(0, 3), "Settings"].map((n, i) => `<span class="sidebar-link${i === 0 ? " active" : ""}">${icon(["home", "layers", "chart", "users", "settings"][i] ?? "layers")}${e(n)}</span>`).join("")}</aside>
<main class="main"><div class="toolbar"><div class="stack" style="gap: 2px"><h1 class="h2">Overview</h1><span class="kicker">What needs your attention today</span></div><a class="btn btn-primary" href="#">${icon("plus")} ${e(d.archetype === "food" ? "New order" : d.archetype === "health" ? "New appointment" : d.archetype === "finance" ? "New invoice" : "New item")}</a></div>
<p class="placeholder-note">Sample data for layout only</p>
<div class="grid-4">${c.kpis.map(([l, v, t]) => `<div class="kpi"><span class="stat-label">${e(l)}</span><span class="kpi-value">${e(v)}</span><span class="${/^-/.test(t) ? "trend-down" : "trend-up"}">${e(t)}</span></div>`).join("")}</div>
<div class="bento"><div class="card span-4 stack"><div class="toolbar"><h2 class="h3">Last 8 weeks</h2><span class="pill">Sample data</span></div><div class="chart">${[30, 44, 40, 55, 52, 63, 70, 78].map((h, i) => `<span class="bar${i < 6 ? " bar-muted" : ""}" style="height: ${h}%"></span>`).join("")}</div></div>
<div class="card span-2 stack"><h2 class="h3">Next steps</h2>${c.steps.map(([t], i) => `<div class="stack" style="gap: 6px"><span class="small">${e(t)}</span><div class="progress"><div class="progress-fill" style="width: ${[80, 45, 15][i]}%"></div></div></div>`).join("")}</div></div>
<div class="table-wrap"><table class="table"><thead><tr><th>Item</th><th>Status</th><th>Owner</th><th>Updated</th></tr></thead><tbody>${c.items.map((it, i) => `<tr><td>${e(it)}</td><td><span class="status ${["status-ok", "status-wait", "status-ok", "status-off"][i]}">${["Done", "Waiting", "In progress", "Draft"][i]}</span></td><td>${["You", "Sam", "You", "Alex"][i]}</td><td>${["Today", "Yesterday", "Mon", "Last week"][i]}</td></tr>`).join("")}</tbody></table></div></main></div></div>`;
    case "features":
      return `<div class="screen">${nav(b, d)}<section class="section"><div class="container stack-lg"><div class="stack"><span class="eyebrow">How it works</span><h1 class="h1">${e(cap(clause(`From ${low(pain)} to done`, 70)))}</h1><p class="lead">${e(cap(diff))}.</p></div>
<div class="steps">${c.steps.map(([t, x], i) => `<div class="step"><span class="step-num">${i + 1}</span><h3 class="h3">${e(t)}</h3><p class="body">${e(x)}</p></div>`).join("")}</div>
<div class="bento"><div class="card-raised span-4 stack"><span class="icon">${icon(c.features[0][0])}</span><h3 class="h3">${e(c.features[0][1])}</h3><p class="body">${e(c.features[0][2])}</p></div><div class="card span-2 stack"><span class="icon">${icon(c.features[1][0])}</span><h3 class="h3">${e(c.features[1][1])}</h3><p class="body">${e(c.features[1][2])}</p></div><div class="card span-6 row"><span class="icon">${icon(c.features[2][0])}</span><div class="stack" style="gap: 4px"><h3 class="h3">${e(c.features[2][1])}</h3><p class="body">${e(c.features[2][2])}</p></div></div></div>
<div class="cta-band"><h2 class="h3">${e(cap(clause(promise, 60)))}</h2><a class="btn btn-primary" href="#">${e(d.primaryAction)}</a></div></div></section>${footer(b, d)}</div>`;
    case "mobile-home":
      return `<div class="screen"><div class="app-bar"><div class="brand">${e(b.name)}</div>${icon("bell")}</div>
<section class="section-tight"><div class="container stack-lg"><div class="stack" style="gap: 4px"><span class="kicker">Today</span><h1 class="h2">Welcome back</h1></div>
<div class="card-raised stack"><span class="eyebrow">Next up</span><h2 class="h3">${e(cap(clause(promise, 60)))}</h2><a class="btn btn-primary" href="#">${e(d.primaryAction)}</a></div>
<p class="placeholder-note">Sample data for layout only</p><div class="grid-2">${c.kpis.slice(0, 2).map(([l, v]) => `<div class="kpi"><span class="stat-label">${e(l)}</span><span class="kpi-value">${e(v)}</span></div>`).join("")}</div>
<div class="stack"><h3 class="h3">Suggested</h3>${c.items.slice(0, 3).map((it, i) => `<div class="card row"><span class="icon">${icon(["star", "calendar", "target"][i])}</span><div class="stack" style="gap: 2px"><strong class="small">${e(it)}</strong><span class="small muted">${e(c.steps[i][1])}</span></div></div>`).join("")}</div></div></section>
<div class="tab-bar"><span>${icon("home")}Home</span><span>${icon("search")}Explore</span><span>${icon("chart")}Progress</span><span>${icon("user")}You</span></div></div>`;
    case "mobile-detail":
      return `<div class="screen"><div class="app-bar">${icon("arrow-right")}<strong class="small">Details</strong>${icon("heart")}</div><div class="media media-wide">${icon("image")}</div>
<section class="section-tight"><div class="container stack-lg"><div class="stack" style="gap: 6px"><span class="badge">${e(c.items[0])}</span><h1 class="h2">${e(cap(clause(promise, 50)))}</h1><p class="body">${e(cap(diff))}.</p></div>
<div class="meta"><span>${icon("clock")} About 10 minutes</span><span>${icon("check-circle")} For ${e(low(clause(d.audience, 40)))}</span></div><a class="btn btn-primary" href="#">${e(d.primaryAction)} · ${e(price(b))}</a></div></section></div>`;
    case "mobile-signup":
      return `<div class="screen"><section class="section"><div class="container hero-center stack-lg"><span class="icon">${icon("sparkle")}</span><h1 class="h2">Welcome to ${e(b.name)}</h1><p class="lead">${e(promise)}.</p>
<div class="stack" style="width: 100%"><label class="field">Email<input class="input" type="email" placeholder="you@example.com"></label><a class="btn btn-primary" href="#">Create account</a><a class="btn btn-ghost" href="#">I already have an account</a></div></div></section></div>`;
  }
}
