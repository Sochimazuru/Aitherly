/**
 * Growth (limited, approved subset): landing pages, first-party opt-in waitlists and
 * founder-editable outreach drafts. There is NO sending path, NO lead collection and NO
 * contact enrichment in this module (Growth decision paper, Option B as approved).
 */
import { createHash } from "node:crypto";
import type { LandingContent } from "@aitherly/contracts";
import { AppError, getBrief, getProject, notFound, recordAudit, type Principal } from "@aitherly/core";
import { isUuid, type Tx } from "@aitherly/db";
import { esc, buildStaticDocument, PUBLIC_CSP, iconSvg } from "@aitherly/infra/render";

const g = <T>(tx: Tx, fn: () => Promise<T>) => tx.as("app_growth", fn);
export const DEFAULT_CONSENT = "I agree to receive email updates about this product. I can unsubscribe at any time, and my email will not be shared.";

export function slugFor(name: string) {
  const base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "page";
  return `${base}-${Math.random().toString(36).slice(2, 6)}`;
}

export async function defaultContent(tx: Tx, projectId: string): Promise<LandingContent> {
  const p = await getProject(tx, projectId);
  const b: any = (await getBrief(tx, projectId)) ?? {};
  const who = (b.customer || "people like you").split(/,| who | in | that | aged /)[0].trim().replace(/[.\s]+$/, "");
  const problem = (b.problem || "").replace(/[.\s]+$/, "").split(/,|;| and /)[0].trim();
  return {
    headline: (p.tagline || b.solution || `${p.name}, built for ${who.toLowerCase()}`).replace(/[.\s]+$/, "").slice(0, 110),
    // Neutral waitlist wording: no access process, priority, launch date or user numbers are promised.
    // The founder adds any of those in the editor only if they are true.
    subheadline: b.solution ? `${b.solution.replace(/[.\s]+$/, "")}. Join the waitlist for email updates.`.slice(0, 290) : problem ? `For ${who.toLowerCase()}: ${problem.charAt(0).toLowerCase()}${problem.slice(1)}. There is a better way.`.slice(0, 290) : `Join the waitlist for email updates about ${p.name}.`,
    cta: "Join the waitlist",
    proof: "",
    benefits: [
      { title: "Made for one job", body: (b.differentiation || `${p.name} focuses on the problem you actually have.`).slice(0, 220) },
      { title: "Quick to start", body: "Set up in minutes, with a real person on hand if you get stuck." },
      { title: "Fair from day one", body: "Clear pricing, no lock in, and you can leave whenever you like." },
    ],
    steps: ["Join the waitlist with your email", "Receive email updates about the product", "Tell us what you need from it"],
    faq: [
      { q: "Is there a launch date?", a: "Not yet. If you join the waitlist, you will receive email updates about this product. Joining does not reserve a place or guarantee access." },
      { q: "What will you do with my email?", a: "Only send you email updates about this product. You can unsubscribe at any time, and your email will not be shared." },
    ],
    consentText: DEFAULT_CONSENT,
    accent: "#2F6B57",
  };
}

// ── Landing pages ──────────────────────────────────────────────────────────────
export async function listPages(tx: Tx, projectId?: string) {
  return g(tx, () => tx.many(
    `SELECT lp.id, lp.project_id, lp.title, lp.slug, lp.status, lp.artifact_id, lp.updated_at, lp.created_at,
            w.id AS waitlist_id, (SELECT count(*)::int FROM growth.waitlist_entry e WHERE e.waitlist_id = w.id AND e.status = 'subscribed') AS subscribers
     FROM growth.landing_page lp LEFT JOIN growth.waitlist w ON w.landing_page_id = lp.id
     WHERE ($1::uuid IS NULL OR lp.project_id = $1) ORDER BY lp.updated_at DESC`, [projectId ?? null]));
}
export async function createPage(tx: Tx, p: Principal, projectId: string, title: string) {
  const content = await defaultContent(tx, projectId);
  const page = await g(tx, async () => {
    const lp = await tx.one(`INSERT INTO growth.landing_page(workspace_id, project_id, title, slug, content, created_by)
                             VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5) RETURNING *`,
      [projectId, title, slugFor(title), JSON.stringify(content), p.userId]);
    await tx.query(`INSERT INTO growth.waitlist(workspace_id, landing_page_id, name, consent_text) VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3)`,
      [lp.id, `${title} waitlist`, content.consentText]);
    return lp;
  });
  await recordAudit(tx, { action: "growth.page_created", actorKind: "user", actorId: p.userId, targetKind: "landing_page", targetId: page.id });
  return page;
}
export async function getPage(tx: Tx, id: string) {
  if (!isUuid(id)) throw notFound("Landing page");
  const page = await g(tx, () => tx.maybe(
    `SELECT lp.*, w.id AS waitlist_id, w.consent_text AS waitlist_consent FROM growth.landing_page lp LEFT JOIN growth.waitlist w ON w.landing_page_id = lp.id WHERE lp.id = $1`, [id]));
  if (!page) throw notFound("Landing page");
  return page;
}
export async function updatePage(tx: Tx, p: Principal, id: string, title: string, content: LandingContent) {
  await getPage(tx, id);
  await g(tx, async () => {
    await tx.query("UPDATE growth.landing_page SET title = $2, content = $3, updated_at = now() WHERE id = $1", [id, title, JSON.stringify(content)]);
    await tx.query("UPDATE growth.waitlist SET consent_text = $2 WHERE landing_page_id = $1", [id, content.consentText]);
  });
  await recordAudit(tx, { action: "growth.page_updated", actorKind: "user", actorId: p.userId, targetKind: "landing_page", targetId: id });
}
export async function setPageStatus(tx: Tx, id: string, status: "draft" | "publishing" | "published", artifactId?: string | null) {
  await g(tx, () => tx.query("UPDATE growth.landing_page SET status = $2, artifact_id = coalesce($3, artifact_id), updated_at = now() WHERE id = $1", [id, status, artifactId ?? null]));
}

/** Static, script-free page served by the site host. The form posts to the site host only. */
export function renderLandingPage(projectName: string, page: { title: string; slug: string; content: LandingContent }) {
  const c = page.content;
  const accent = /^#[0-9a-fA-F]{6}$/.test(c.accent) ? c.accent : "#2F6B57";
  const html = `<div class="screen" style="--primary:${accent};--accent:${accent}">
<nav class="nav"><div class="brand"><span class="icon-sm">${iconSvg("sparkle")}</span><span>${esc(projectName)}</span></div><a class="btn btn-secondary" href="#join">${esc(c.cta)}</a></nav>
<main>
<section class="hero"><div class="container stack-lg" style="max-width:760px">
<h1 class="h1">${esc(c.headline)}</h1><p class="lead">${esc(c.subheadline)}</p>
<div class="row"><a class="btn btn-primary" href="#join">${esc(c.cta)}</a></div>
${c.proof ? `<p class="small muted">${esc(c.proof)}</p>` : ""}</div></section>
<section class="section section-alt"><div class="container"><div class="grid-3">
${c.benefits.map((b) => `<div class="card stack"><span class="icon">${iconSvg("check-circle")}</span><h2 class="h3">${esc(b.title)}</h2><p class="body">${esc(b.body)}</p></div>`).join("")}
</div></div></section>
${c.steps.length ? `<section class="section"><div class="container stack-lg"><h2 class="h2">How it works</h2><ol class="list">${c.steps.map((s, i) => `<li><span class="pill">${i + 1}</span><span class="body">${esc(s)}</span></li>`).join("")}</ol></div></section>` : ""}
<section class="section section-alt" id="join"><div class="container" style="max-width:560px"><div class="card stack">
<h2 class="h3">${esc(c.cta)}</h2>
<form method="post" action="/p/${esc(page.slug)}/join" class="stack">
<label class="field">Email<input class="input" type="email" name="email" required maxlength="200" autocomplete="email"></label>
<label class="field">Name (optional)<input class="input" type="text" name="name" maxlength="120" autocomplete="name"></label>
<input type="text" name="company_website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
<label class="row small" style="align-items:flex-start;flex-wrap:nowrap"><input type="checkbox" name="consent" value="yes" required style="margin-top:3px"><span>${esc(c.consentText)}</span></label>
<button class="btn btn-primary" type="submit">${esc(c.cta)}</button>
</form></div></div></section>
${c.faq.length ? `<section class="section"><div class="container stack-lg" style="max-width:760px"><h2 class="h2">Questions</h2>${c.faq.map((f) => `<div class="stack" style="gap:6px"><h3 class="h3">${esc(f.q)}</h3><p class="body">${esc(f.a)}</p></div>`).join("")}</div></section>` : ""}
</main>
<footer class="footer"><div class="container row" style="justify-content:space-between"><span>${esc(projectName)}</span><span>Local preview served by Aitherly</span></div></footer></div>`;
  return buildStaticDocument({ title: page.title, html, csp: PUBLIC_CSP, meta: `<meta name="robots" content="noindex"><meta name="description" content="${esc(c.subheadline.slice(0, 160))}">` });
}

// ── Waitlist ───────────────────────────────────────────────────────────────────
export async function waitlistEntries(tx: Tx, pageId: string) {
  const page = await getPage(tx, pageId);
  return g(tx, () => tx.many("SELECT id, email, name, status, consent_text, consented_at, created_at FROM growth.waitlist_entry WHERE waitlist_id = $1 ORDER BY created_at DESC", [page.waitlist_id]));
}
/** Every waitlist entry in the workspace with its page, newest first. */
export async function allWaitlistEntries(tx: Tx, limit = 500) {
  return g(tx, () => tx.many(
    `SELECT e.id, e.email, e.name, e.status, e.consent_text, e.consented_at, e.created_at, lp.id AS page_id, lp.title AS page_title, lp.project_id
     FROM growth.waitlist_entry e JOIN growth.waitlist w ON w.id = e.waitlist_id JOIN growth.landing_page lp ON lp.id = w.landing_page_id
     ORDER BY e.created_at DESC LIMIT $1`, [limit]));
}
export const contactHash = (email: string) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex");

/** Outbox handler for form.submitted (runs in the worker, in the submission's workspace). */
export async function ingestSubmission(tx: Tx, submissionId: string) {
  const sub = await tx.as("app_growth", () => tx.maybe<{ id: string; artifact_id: string; email: string; name: string | null; consent_text: string; received_at: string }>(
    "SELECT id, artifact_id, email, name, consent_text, received_at FROM infra.form_submission WHERE id = $1", [submissionId]));
  if (!sub) return "missing";
  return g(tx, async () => {
    const page = await tx.maybe<{ id: string; waitlist_id: string }>(
      "SELECT lp.id, w.id AS waitlist_id FROM growth.landing_page lp JOIN growth.waitlist w ON w.landing_page_id = lp.id WHERE lp.artifact_id = $1", [sub.artifact_id]);
    if (!page) return "no_waitlist";
    const suppressed = await tx.maybe("SELECT 1 FROM growth.suppression WHERE contact_hash = $1", [contactHash(sub.email)]);
    if (suppressed) return "suppressed";
    await tx.query(`INSERT INTO growth.waitlist_entry(workspace_id, waitlist_id, email, name, consent_text, consented_at, submission_id)
                    VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6)
                    ON CONFLICT (waitlist_id, email) DO UPDATE SET status = 'subscribed', consent_text = EXCLUDED.consent_text, consented_at = EXCLUDED.consented_at`,
      [page.waitlist_id, sub.email, sub.name, sub.consent_text, sub.received_at, sub.id]);
    return "added";
  });
}
export async function unsubscribe(tx: Tx, p: Principal, entryId: string) {
  if (!isUuid(entryId)) throw notFound("Subscriber");
  const e = await g(tx, () => tx.maybe<{ email: string }>("UPDATE growth.waitlist_entry SET status = 'unsubscribed' WHERE id = $1 RETURNING email", [entryId]));
  if (!e) throw notFound("Subscriber");
  await g(tx, () => tx.query(`INSERT INTO growth.suppression(workspace_id, contact_hash) VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1) ON CONFLICT DO NOTHING`, [contactHash(e.email)]));
  await recordAudit(tx, { action: "growth.unsubscribed", actorKind: "user", actorId: p.userId, targetKind: "waitlist_entry", targetId: entryId });
}
export async function eraseEntry(tx: Tx, p: Principal, entryId: string) {
  if (!isUuid(entryId)) throw notFound("Subscriber");
  const r = await g(tx, () => tx.query("DELETE FROM growth.waitlist_entry WHERE id = $1", [entryId]));
  if (!r.rowCount) throw notFound("Subscriber");
  await recordAudit(tx, { action: "growth.entry_erased", actorKind: "user", actorId: p.userId, targetKind: "waitlist_entry", targetId: entryId });
}

// ── Outreach drafts (no sending, ever) ─────────────────────────────────────────
export async function listDrafts(tx: Tx, projectId?: string) {
  return g(tx, () => tx.many("SELECT * FROM growth.outreach_draft WHERE ($1::uuid IS NULL OR project_id = $1) ORDER BY created_at DESC", [projectId ?? null]));
}
export async function updateDraft(tx: Tx, p: Principal, id: string, d: { subject: string; body: string; status: "draft" | "ready" }) {
  if (!isUuid(id)) throw notFound("Draft");
  const r = await g(tx, () => tx.maybe("UPDATE growth.outreach_draft SET subject = $2, body = $3, status = $4, updated_at = now() WHERE id = $1 AND status <> 'sent_manually' RETURNING id", [id, d.subject, d.body, d.status]));
  if (!r) throw new AppError("conflict", "This draft is marked as sent and can no longer be edited");
  await recordAudit(tx, { action: "growth.draft_edited", actorKind: "user", actorId: p.userId, targetKind: "outreach_draft", targetId: id });
}
/** Records that the founder sent the message themselves, outside Aitherly. Nothing is sent. */
export async function markSentManually(tx: Tx, p: Principal, id: string) {
  if (!isUuid(id)) throw notFound("Draft");
  const r = await g(tx, () => tx.maybe("UPDATE growth.outreach_draft SET status = 'sent_manually', sent_manually_at = now() WHERE id = $1 RETURNING id", [id]));
  if (!r) throw notFound("Draft");
  await recordAudit(tx, { action: "growth.draft_marked_sent_manually", actorKind: "user", actorId: p.userId, targetKind: "outreach_draft", targetId: id, data: { sentBy: "founder, outside Aitherly" } });
}
export async function deleteDraft(tx: Tx, p: Principal, id: string) {
  if (!isUuid(id)) throw notFound("Draft");
  const r = await g(tx, () => tx.query("DELETE FROM growth.outreach_draft WHERE id = $1", [id]));
  if (!r.rowCount) throw notFound("Draft");
  await recordAudit(tx, { action: "growth.draft_deleted", actorKind: "user", actorId: p.userId, targetKind: "outreach_draft", targetId: id });
}
