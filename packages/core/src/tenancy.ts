/** Tenancy: workspaces, memberships, invitations, projects and the project brief (ADR-020). */
import { createHash, randomBytes } from "node:crypto";
import type { Brief, WorkspaceRole } from "@aitherly/contracts";
import { withTx, type Tx, isUuid } from "@aitherly/db";
import { AppError, notFound } from "./errors";
import { ROLE_LABEL, type Principal } from "./authz";
import { recordAudit } from "./audit";
import { notify } from "./notify";
import { ensureBalanceRow, grantCredits } from "./billing";

export interface WorkspaceSummary { workspace_id: string; name: string; slug: string; kind: string; plan_key: string; role: WorkspaceRole; onboarded_at: string | null }

export async function listUserWorkspaces(userId: string): Promise<WorkspaceSummary[]> {
  return withTx({ role: "app_core", userId }, (tx) => tx.many("SELECT * FROM core.list_user_workspaces($1)", [userId]));
}

/**
 * Resolve the request principal: the workspace is looked up by slug or id among the
 * user's own memberships (server-side). A workspace the user does not belong to is
 * reported as not found, so its existence is not disclosed.
 */
export async function resolvePrincipal(userId: string, workspaceRef: string): Promise<{ principal: Principal; workspace: WorkspaceSummary }> {
  const all = await listUserWorkspaces(userId);
  const ws = all.find((w) => w.slug === workspaceRef || w.workspace_id === workspaceRef);
  if (!ws) throw notFound("Workspace");
  return { principal: { userId, workspaceId: ws.workspace_id, role: ws.role }, workspace: ws };
}

export function slugify(s: string) {
  return s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 36) || "workspace";
}

/** Create a workspace, its owner membership, subscription, balance row and first allowance. */
export async function createWorkspace(userId: string, name: string, kind: "personal" | "team", planKey = "starter"): Promise<{ id: string; slug: string }> {
  const slug = `${slugify(name)}-${randomBytes(2).toString("hex")}`;
  return withTx({ role: "app_core", userId }, async (tx) => {
    const { create_workspace: id } = await tx.one("SELECT core.create_workspace($1,$2,$3,$4,$5)", [userId, name, slug, kind, planKey]);
    await tx.setWorkspace(id);
    await tx.as("app_billing", async () => {
      await tx.query("INSERT INTO billing.subscription(workspace_id, plan_key) VALUES ($1, $2)", [id, planKey]);
    });
    await ensureBalanceRow(tx);
    const plan = await tx.as("app_billing", () => tx.one<{ monthly_credits: number; name: string }>("SELECT monthly_credits, name FROM billing.plan WHERE key = $1", [planKey]));
    await grantCredits(tx, { bucket: "monthly", amount: plan.monthly_credits, expiresAt: new Date(Date.now() + 31 * 864e5),
      source: "allowance", sourceRef: `${id}:initial`, memo: `${plan.name} plan allowance` });
    await recordAudit(tx, { action: "workspace.created", actorKind: "user", actorId: userId, targetKind: "workspace", targetId: id, data: { name, kind } });
    return { id, slug };
  });
}

export async function getWorkspace(tx: Tx) {
  return tx.as("app_core", () => tx.one("SELECT id, name, slug, kind, plan_key, settings, onboarded_at, created_at FROM core.workspace"));
}

export async function updateWorkspace(tx: Tx, p: Principal, patch: { name?: string; onboarded?: boolean; settings?: Record<string, unknown> }) {
  await tx.as("app_core", async () => {
    if (patch.name) await tx.query("UPDATE core.workspace SET name = $1", [patch.name]);
    if (patch.onboarded) await tx.query("UPDATE core.workspace SET onboarded_at = coalesce(onboarded_at, now())");
    if (patch.settings) await tx.query("UPDATE core.workspace SET settings = settings || $1::jsonb", [JSON.stringify(patch.settings)]);
  });
  await recordAudit(tx, { action: "workspace.updated", actorKind: "user", actorId: p.userId, data: { fields: Object.keys(patch) } });
}

// ── Members & invitations ──────────────────────────────────────────────────────
export async function listMembers(tx: Tx) {
  return tx.as("app_core", () => tx.many(
    `SELECT m.user_id, m.role, m.created_at, u.display_name, u.email, u.title
     FROM core.membership m JOIN core."user" u ON u.id = m.user_id ORDER BY m.created_at`));
}

export async function changeMemberRole(tx: Tx, p: Principal, userId: string, role: WorkspaceRole) {
  if (!isUuid(userId)) throw notFound("Member");
  await tx.as("app_core", async () => {
    const m = await tx.maybe<{ role: string }>("SELECT role FROM core.membership WHERE user_id = $1 FOR UPDATE", [userId]);
    if (!m) throw notFound("Member");
    if (m.role === "owner") {
      const { n } = await tx.one<{ n: number }>("SELECT count(*)::int AS n FROM core.membership WHERE role = 'owner'");
      if (n <= 1) throw new AppError("conflict", "The last owner cannot be demoted");
    }
    await tx.query("UPDATE core.membership SET role = $2 WHERE user_id = $1", [userId, role]);
  });
  await recordAudit(tx, { action: "member.role_changed", actorKind: "user", actorId: p.userId, targetKind: "user", targetId: userId, data: { role } });
  await notify(tx, { kind: "member.role_changed", title: "Your workspace role changed", body: `You are now ${ROLE_LABEL[role] ?? role} in this workspace.`, link: "/settings", userId });
}

export async function removeMember(tx: Tx, p: Principal, userId: string) {
  if (!isUuid(userId)) throw notFound("Member");
  await tx.as("app_core", async () => {
    const m = await tx.maybe<{ role: string }>("SELECT role FROM core.membership WHERE user_id = $1 FOR UPDATE", [userId]);
    if (!m) throw notFound("Member");
    if (m.role === "owner") {
      const { n } = await tx.one<{ n: number }>("SELECT count(*)::int AS n FROM core.membership WHERE role = 'owner'");
      if (n <= 1) throw new AppError("conflict", "The last owner cannot leave the workspace");
    }
    await tx.query("DELETE FROM core.membership WHERE user_id = $1", [userId]);
  });
  await recordAudit(tx, { action: "member.removed", actorKind: "user", actorId: p.userId, targetKind: "user", targetId: userId });
  await notify(tx, { kind: "member.removed", title: "A member left the workspace", body: "Their access was removed. Work they created stays in the workspace.", link: "/settings" });
}

export async function createInvitation(tx: Tx, p: Principal, email: string, role: WorkspaceRole) {
  const token = randomBytes(24).toString("base64url");
  const inv = await tx.as("app_core", () => tx.one(
    `INSERT INTO core.invitation(workspace_id, email, role, token_hash, invited_by)
     VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4) RETURNING id, email, role, status, created_at, expires_at`,
    [email.toLowerCase(), role, createHash("sha256").update(token).digest("hex"), p.userId]));
  await recordAudit(tx, { action: "member.invited", actorKind: "user", actorId: p.userId, targetKind: "invitation", targetId: inv.id, data: { email: email.toLowerCase(), role } });
  await notify(tx, { kind: "member.invited", title: "Invitation created", body: `${email.toLowerCase()} was invited as ${ROLE_LABEL[role] ?? role}. No email is sent in this build; share the invitation link yourself.`, link: "/settings" });
  return inv;
}

export async function listInvitations(tx: Tx) {
  return tx.as("app_core", () => tx.many("SELECT id, email, role, status, created_at, expires_at FROM core.invitation WHERE status = 'pending' ORDER BY created_at DESC"));
}

export async function revokeInvitation(tx: Tx, p: Principal, id: string) {
  if (!isUuid(id)) throw notFound("Invitation");
  const r = await tx.as("app_core", () => tx.query("UPDATE core.invitation SET status = 'revoked' WHERE id = $1 AND status = 'pending'", [id]));
  if (!r.rowCount) throw notFound("Invitation");
  await recordAudit(tx, { action: "member.invitation_revoked", actorKind: "user", actorId: p.userId, targetKind: "invitation", targetId: id });
}

// ── Projects & brief ───────────────────────────────────────────────────────────
export interface Project { id: string; workspace_id: string; name: string; tagline: string; stage: string; archived: boolean; created_at: string; updated_at: string }

export async function listProjects(tx: Tx, includeArchived = false): Promise<Project[]> {
  return tx.as("app_core", () => tx.many(`SELECT * FROM core.project ${includeArchived ? "" : "WHERE NOT archived"} ORDER BY updated_at DESC`));
}

export async function getProject(tx: Tx, id: string): Promise<Project> {
  if (!isUuid(id)) throw notFound("Venture");
  const p = await tx.as("app_core", () => tx.maybe<Project>("SELECT * FROM core.project WHERE id = $1", [id]));
  if (!p) throw notFound("Venture");
  return p;
}

export async function createProject(tx: Tx, p: Principal, input: { name: string; tagline: string }): Promise<Project> {
  const proj = await tx.as("app_core", () => tx.one<Project>(
    `INSERT INTO core.project(workspace_id, name, tagline, created_by)
     VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3) RETURNING *`, [input.name, input.tagline, p.userId]));
  await recordAudit(tx, { action: "project.created", actorKind: "user", actorId: p.userId, targetKind: "project", targetId: proj.id, data: { name: input.name } });
  return proj;
}

export async function updateProject(tx: Tx, p: Principal, id: string, patch: { name?: string; tagline?: string; stage?: string; archived?: boolean }) {
  await getProject(tx, id);
  await tx.as("app_core", () => tx.query(
    `UPDATE core.project SET name = coalesce($2, name), tagline = coalesce($3, tagline), stage = coalesce($4, stage), archived = coalesce($5, archived) WHERE id = $1`,
    [id, patch.name ?? null, patch.tagline ?? null, patch.stage ?? null, patch.archived ?? null]));
  await recordAudit(tx, { action: "project.updated", actorKind: "user", actorId: p.userId, targetKind: "project", targetId: id, data: patch });
}

export async function getBrief(tx: Tx, projectId: string) {
  return tx.as("app_core", () => tx.maybe(
    "SELECT * FROM core.project_brief WHERE project_id = $1 ORDER BY version DESC LIMIT 1", [projectId]));
}

export async function saveBrief(tx: Tx, p: Principal | { userId: string | null }, projectId: string, brief: Brief) {
  await getProject(tx, projectId);
  const row = await tx.as("app_core", async () => {
    const { v } = await tx.one<{ v: number }>("SELECT coalesce(max(version), 0)::int + 1 AS v FROM core.project_brief WHERE project_id = $1", [projectId]);
    return tx.one(
      `INSERT INTO core.project_brief(workspace_id, project_id, version, problem, customer, solution, market, business_model, differentiation, created_by)
       VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [projectId, v, brief.problem, brief.customer, brief.solution, brief.market, brief.business_model, brief.differentiation, p.userId]);
  });
  await tx.as("app_core", () => tx.query("UPDATE core.project SET updated_at = now() WHERE id = $1", [projectId]));
  await recordAudit(tx, { action: "brief.saved", actorKind: "user", actorId: p.userId, targetKind: "project", targetId: projectId, data: { version: row.version } });
  return row;
}

export async function briefHistory(tx: Tx, projectId: string) {
  return tx.as("app_core", () => tx.many("SELECT id, version, created_at FROM core.project_brief WHERE project_id = $1 ORDER BY version DESC", [projectId]));
}

// ── Notifications ──────────────────────────────────────────────────────────────
export const NOTIFICATION_CATEGORIES = ["runs", "approvals", "founder", "design", "growth", "projects", "billing", "team", "system"] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];
export interface NotificationRow { id: string; kind: string; category: NotificationCategory; title: string; body: string; link: string | null; created_at: string; read_at: string | null }
export interface NotificationPreference { category: NotificationCategory; in_app: boolean; email: boolean }

// Visible to a user: addressed to them or to the whole workspace, not dismissed, and its category not muted in-app.
const VISIBLE = `FROM core.notification n
  LEFT JOIN core.notification_state s ON s.notification_id = n.id AND s.user_id = $1
  LEFT JOIN core.notification_preference p ON p.workspace_id = n.workspace_id AND p.user_id = $1 AND p.category = n.category
  WHERE (n.user_id IS NULL OR n.user_id = $1) AND s.dismissed_at IS NULL AND coalesce(p.in_app, true)`;

export async function listNotifications(tx: Tx, userId: string, opts: number | { limit?: number; category?: NotificationCategory | null; unread?: boolean } = 50): Promise<NotificationRow[]> {
  const o = typeof opts === "number" ? { limit: opts } : opts;
  return tx.as("app_core", () => tx.many<NotificationRow>(
    `SELECT n.id, n.kind, n.category, n.title, n.body, n.link, n.created_at, s.read_at ${VISIBLE}
       AND ($2::text IS NULL OR n.category = $2) AND (NOT $3 OR s.read_at IS NULL)
     ORDER BY n.created_at DESC LIMIT $4`, [userId, o.category ?? null, !!o.unread, Math.min(o.limit ?? 50, 200)]));
}
export async function unreadCount(tx: Tx, userId: string) {
  return tx.as("app_core", async () => (await tx.one<{ n: number }>(`SELECT count(*)::int AS n ${VISIBLE} AND s.read_at IS NULL`, [userId])).n);
}
export async function unreadByCategory(tx: Tx, userId: string): Promise<Record<string, number>> {
  const rows = await tx.as("app_core", () => tx.many<{ category: string; n: number }>(
    `SELECT n.category, count(*)::int AS n ${VISIBLE} AND s.read_at IS NULL GROUP BY n.category`, [userId]));
  return Object.fromEntries(rows.map((r) => [r.category, r.n]));
}
async function upsertState(tx: Tx, userId: string, ids: string[] | "all", set: "read" | "unread" | "dismiss") {
  const col = set === "dismiss" ? "dismissed_at = now(), read_at = coalesce(core.notification_state.read_at, now())" : set === "read" ? "read_at = now()" : "read_at = NULL";
  const ins = set === "unread" ? "NULL, NULL" : set === "dismiss" ? "now(), now()" : "now(), NULL";
  const filter = ids === "all" ? "AND s.read_at IS NULL" : "AND n.id = ANY($2::uuid[])";
  return tx.as("app_core", () => tx.query(
    `INSERT INTO core.notification_state(workspace_id, notification_id, user_id, read_at, dismissed_at)
     SELECT n.workspace_id, n.id, $1, ${ins} ${VISIBLE} ${filter}
     ON CONFLICT (notification_id, user_id) DO UPDATE SET ${col}`, ids === "all" ? [userId] : [userId, ids]));
}
export async function markNotificationsRead(tx: Tx, userId: string, id?: string) {
  if (id && !isUuid(id)) throw notFound("Notification");
  await upsertState(tx, userId, id ? [id] : "all", "read");
}
export async function markNotificationUnread(tx: Tx, userId: string, id: string) {
  if (!isUuid(id)) throw notFound("Notification");
  await upsertState(tx, userId, [id], "unread");
}
export async function dismissNotification(tx: Tx, userId: string, id: string) {
  if (!isUuid(id)) throw notFound("Notification");
  const r = await upsertState(tx, userId, [id], "dismiss");
  if (!r.rowCount) throw notFound("Notification");
}
export async function notificationPreferences(tx: Tx, userId: string): Promise<NotificationPreference[]> {
  const rows = await tx.as("app_core", () => tx.many<NotificationPreference>(
    "SELECT category, in_app, email FROM core.notification_preference WHERE user_id = $1", [userId]));
  const by = new Map(rows.map((r) => [r.category, r]));
  return NOTIFICATION_CATEGORIES.map((c) => by.get(c) ?? { category: c, in_app: true, email: false });
}
export async function setNotificationPreference(tx: Tx, userId: string, pref: NotificationPreference) {
  // Approvals stay on in-app: a pending decision must never be invisible to the people who can make it.
  const inApp = pref.category === "approvals" || pref.category === "system" ? true : pref.in_app;
  await tx.as("app_core", () => tx.query(
    `INSERT INTO core.notification_preference(workspace_id, user_id, category, in_app, email)
     VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4)
     ON CONFLICT (workspace_id, user_id, category) DO UPDATE SET in_app = $3, email = $4, updated_at = now()`,
    [userId, pref.category, inApp, pref.email]));
}

export async function updateProfile(userId: string, displayName: string, title: string) {
  await withTx({ role: "app_core", userId }, (tx) =>
    tx.query(`UPDATE core."user" SET display_name = $2, title = $3 WHERE id = $1`, [userId, displayName, title || null]));
}
