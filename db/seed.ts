/**
 * Demo seed. Creates demo users and two workspaces (for tenant-isolation checks), then
 * produces the sample content by running the REAL agents through the run engine with the
 * mock providers, so runs, steps, events, credits and artifacts are all authentic.
 * Idempotent: skips when the demo owner already exists. `pnpm db:reset` reseeds.
 */
process.env.MOCK_STREAM_DELAY_MS = "0";
import pg from "pg";
import { env } from "@aitherly/config";
import { closePools, pgConfig, withTx } from "@aitherly/db";
import { billing, createWorkspace, createProject, saveBrief, type Principal } from "@aitherly/core";
import { claimJobs, executeRunJob, startRun, sweep } from "@aitherly/infra";
import { ensurePlatform } from "@aitherly/platform";
import { founder } from "@aitherly/module-founder";
import { design } from "@aitherly/module-design";
import { growth } from "@aitherly/module-growth";
import { ensureTeam } from "@aitherly/module-agents";
import { createThread, addUserMessage } from "@aitherly/infra";

const USERS = [
  { key: "maya", name: "Maya Okonkwo", email: "maya@kilnandkeep.example", title: "Founder" },
  { key: "jonah", name: "Jonah Reyes", email: "jonah@kilnandkeep.example", title: "Operations lead" },
  { key: "priya", name: "Priya Raman", email: "priya@kilnandkeep.example", title: "Designer" },
  { key: "sam", name: "Sam Whitaker", email: "sam@kilnandkeep.example", title: "Advisor (read only)" },
  { key: "leo", name: "Leo Brandt", email: "leo@tidewell.example", title: "Founder" },
] as const;

async function drain(label: string) {
  let idle = 0;
  for (let i = 0; i < 400 && idle < 3; i++) {
    const jobs = await claimJobs("seed", 8);
    if (!jobs.length) { idle++; await sweep(); await new Promise((r) => setTimeout(r, 150)); continue; }
    idle = 0;
    await Promise.all(jobs.map((j) => executeRunJob(j)));
  }
  console.log(`[seed] ${label}: queue drained`);
}

async function main() {
  await ensurePlatform();
  const existing = await withTx({ role: "app_core" }, (tx) => tx.maybe("SELECT user_id FROM core.list_demo_users() WHERE email = $1", [USERS[0].email]));
  if (existing) { console.log("[seed] demo data already present (use pnpm db:reset to recreate)"); return; }

  const ids: Record<string, string> = {};
  for (const u of USERS) {
    ids[u.key] = await withTx({ role: "app_core" }, async (tx) =>
      (await tx.one("SELECT core.upsert_identity('demo', $1, $2, $3, true)", [`demo:${u.email}`, u.email, u.name])).upsert_identity);
    // Profile updates are only allowed for yourself (self_update policy), so act as that user.
    await withTx({ role: "app_core", userId: ids[u.key] }, (tx) => tx.query(`UPDATE core."user" SET title = $2 WHERE id = $1`, [ids[u.key], u.title]));
  }
  // Only these seeded accounts are offered on the demo sign-in screen. Application roles cannot
  // set this flag, so it is written with the owner connection used for migrations.
  const owner = new pg.Client(pgConfig(env().DATABASE_OWNER_URL!));
  await owner.connect();
  try { await owner.query(`UPDATE core."user" SET demo_persona = true WHERE id = ANY($1::uuid[])`, [Object.values(ids)]); }
  finally { await owner.end(); }

  // ── Workspace A: Kiln & Keep (Studio plan) ──────────────────────────────────
  const wsA = await createWorkspace(ids.maya, "Kiln & Keep", "team", "studio");
  const A = (role: Parameters<typeof withTx>[0]["role"]) => ({ role, workspaceId: wsA.id, userId: ids.maya });
  const maya: Principal = { userId: ids.maya, workspaceId: wsA.id, role: "owner" };
  await withTx(A("app_core"), async (tx) => {
    for (const [k, role] of [["jonah", "admin"], ["priya", "member"], ["sam", "viewer"]] as const) {
      await tx.query("INSERT INTO core.membership(workspace_id, user_id, role) VALUES ($1, $2, $3)", [wsA.id, ids[k], role]);
    }
    await tx.query("UPDATE core.workspace SET onboarded_at = now(), settings = settings || '{\"aiProvider\":\"platform\",\"boardLenses\":[\"economics\",\"contrarian\",\"craft\"]}'::jsonb");
    await billing.grantCredits(tx, { bucket: "topup", amount: 250, expiresAt: new Date(Date.now() + 90 * 864e5), source: "seed", sourceRef: "welcome-topup", memo: "Welcome top-up (demo)" });
  });

  const kiln = await withTx(A("app_core"), async (tx) => {
    const p = await createProject(tx, maya, { name: "Kiln & Keep", tagline: "Shared pottery studio memberships for busy adults" });
    await tx.query("UPDATE core.project SET stage = 'strategy' WHERE id = $1", [p.id]);
    await saveBrief(tx, maya, p.id, {
      problem: "Adults who want to make pottery can only book one-off classes, and wheel time at community studios is booked out weeks ahead",
      customer: "Working professionals aged 26 to 45 in Portland, Oregon who want a regular creative hobby after work",
      solution: "A members-only studio with bookable wheel slots, kiln firing included and a small monthly class",
      market: "Inner Southeast Portland, within a 20 minute bus ride",
      business_model: "Pay-as-you-go two-hour wheel sessions at $18, with monthly bundles for regulars",
      differentiation: "Guaranteed wheel time every week, firing included, and evening hours that fit a working day",
    });
    return p;
  });
  const quiet = await withTx(A("app_core"), async (tx) => {
    const p = await createProject(tx, maya, { name: "Quiet Hours", tagline: "Bookable silent co-working mornings in neighbourhood cafés" });
    await saveBrief(tx, maya, p.id, { problem: "Remote workers lose focus at home but cafés are loud and unpredictable", customer: "Remote employees and freelancers within walking distance of independent cafés", solution: "", market: "", business_model: "", differentiation: "" });
    return p;
  });

  await withTx(A("app_founder"), async (tx) => {
    const add = (category: string, statement: string, provenance: string, evidence: string, confidence: number) =>
      founder.createAssumption(tx, maya, kiln.id, { category, statement, provenance, evidence, confidence });
    await add("demand", "The studio can fill 38 wheel sessions a day within a year of opening", "assumption", "", 45);
    await add("customer", "Evening slots after 18:00 matter more than weekend slots", "verified", "11 of 14 interviewees (March) named weekday evenings", 80);
    await add("pricing", "$18 for a two-hour session is acceptable if firing is included", "assumption", "", 55);
    await add("cost", "Clay and glaze cost about $2.10 per session", "verified", "Written supplier quote, 12 March", 85);
    await add("channel", "Instagram and local makers' markets can bring the first 60 members", "assumption", "", 40);
    await founder.saveNumbers(tx, maya, kiln.id, {
      business: "Kiln & Keep", unit: "session", price: 18,
      variable: [{ label: "Clay and glaze", cost: 2.1 }, { label: "Kiln firing", cost: 1.35 }, { label: "Card fees", cost: 0.36 }],
      fixed_monthly: [{ label: "Studio rent", cost: 3150 }, { label: "Part-time technician", cost: 1820 }, { label: "Insurance and software", cost: 265 }],
      startup: [{ label: "Wheels (8)", cost: 5600 }, { label: "Kiln and wiring", cost: 6900 }, { label: "Fit-out", cost: 4200 }, { label: "Opening stock", cost: 900 }],
      days_per_month: 26, capacity_per_day: 48, plan_per_day: 38,
      ramp_per_day: [9, 13, 17, 21, 24, 27, 30, 32, 34, 36, 37, 38],
    } as any);
  });

  // Founder runs through the real engine (mock model provider).
  await withTx(A("app_runtime"), (tx) => startRun(tx, { agentKey: "founder.validation", input: {}, projectId: kiln.id, startedBy: ids.maya, via: "module", idempotencyKey: "seed:validation" }));
  await drain("validation");
  await withTx(A("app_runtime"), (tx) => startRun(tx, { agentKey: "founder.buyer_panel", input: { size: 20, price: 18 }, projectId: kiln.id, startedBy: ids.maya, via: "module", idempotencyKey: "seed:panel" }));
  await drain("buyer panel");
  await withTx(A("app_runtime"), (tx) => startRun(tx, { agentKey: "founder.board", input: { lenses: ["economics", "contrarian", "craft"] }, projectId: kiln.id, startedBy: ids.maya, via: "module", idempotencyKey: "seed:board" }));
  await drain("advisory board");
  await withTx(A("app_runtime"), (tx) => startRun(tx, { agentKey: "founder.strategy", input: { sections: ["value_proposition", "positioning", "pricing", "gtm"] }, projectId: kiln.id, startedBy: ids.jonah, via: "module", idempotencyKey: "seed:strategy" }));
  await drain("strategy");
  await withTx(A("app_runtime"), (tx) => startRun(tx, { agentKey: "founder.plan_compiler", input: {}, projectId: kiln.id, startedBy: ids.maya, via: "module", idempotencyKey: "seed:plan" }));
  await drain("plan");

  // Design: one web space generated by the Screen designer.
  const space = await withTx(A("app_design"), (tx) => design.createSpace(tx, maya, { projectId: kiln.id, name: "Member website", platform: "web", brief: "Marketing site and member sign up" }));
  await withTx(A("app_runtime"), (tx) => startRun(tx, { agentKey: "design.screen_generator", input: { spaceId: space.id, prompt: "Landing page, pricing for memberships, and a sign up screen", count: 3 }, projectId: kiln.id, startedBy: ids.priya, via: "module", idempotencyKey: "seed:design" }));
  await drain("design");

  // Agents: workspace team and a routed conversation.
  await withTx(A("app_agents"), (tx) => ensureTeam(tx));
  const thread = await withTx(A("app_runtime"), (tx) => createThread(tx, { title: "Launch week planning", projectId: kiln.id, kind: "team", userId: ids.maya }));
  await withTx(A("app_runtime"), async (tx) => {
    await addUserMessage(tx, thread.id, ids.maya, "Plan the launch week for the first 40 members");
    await startRun(tx, { agentKey: "agents.team_router", input: { text: "Plan the launch week for the first 40 members" }, projectId: kiln.id, threadId: thread.id, startedBy: ids.maya, via: "api", idempotencyKey: "seed:thread1" });
  });
  await drain("team thread");

  // Growth: a landing page and drafts. Its first publish is left waiting for approval.
  const page = await withTx(A("app_growth"), (tx) => growth.createPage(tx, maya, kiln.id, "Founding members"));
  await withTx(A("app_runtime"), (tx) => startRun(tx, { agentKey: "growth.outreach_writer", input: { audience: "Portland makers' market stallholders", channel: "email", count: 3 }, projectId: kiln.id, startedBy: ids.jonah, via: "module", idempotencyKey: "seed:outreach" }));
  await drain("outreach");
  await withTx(A("app_runtime"), (tx) => startRun(tx, { agentKey: "growth.page_publisher", input: { pageId: page.id }, projectId: kiln.id, startedBy: ids.jonah, via: "module", idempotencyKey: "seed:publish" }));
  await drain("publish request (waits for approval)");

  // ── Workspace B: Tidewell Tutoring (Builder plan), used for isolation checks ─
  const wsB = await createWorkspace(ids.leo, "Tidewell Tutoring", "team", "builder");
  const leo: Principal = { userId: ids.leo, workspaceId: wsB.id, role: "owner" };
  await withTx({ role: "app_core", workspaceId: wsB.id, userId: ids.leo }, async (tx) => {
    await tx.query("UPDATE core.workspace SET onboarded_at = now()");
    const p = await createProject(tx, leo, { name: "Tidewell Tutoring", tagline: "After-school maths tutoring in small groups of four" });
    await saveBrief(tx, leo, p.id, { problem: "Parents cannot find affordable maths help between one-to-one tutors and crowded classes", customer: "Parents of 11 to 14 year olds in Bristol, Rhode Island", solution: "Small-group tutoring twice a week with progress reports", market: "Bristol County", business_model: "Termly subscription", differentiation: "Groups of four, one tutor, weekly report" });
    await tx.as("app_founder", () => founder.createAssumption(tx, leo, p.id, { category: "pricing", statement: "Parents will pay $180 a term", provenance: "assumption", evidence: "", confidence: 50 }));
  });

  console.log(`[seed] done. Workspaces: ${wsA.slug} (Kiln & Keep), ${wsB.slug} (Tidewell Tutoring). Quiet Hours venture: ${quiet.id}`);
}

main().then(() => closePools()).catch(async (e) => { console.error(e); await closePools(); process.exit(1); });
