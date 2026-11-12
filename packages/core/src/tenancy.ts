/** Tenancy: workspaces, memberships, invitations, projects and the project brief (ADR-020). */
import { createHash, randomBytes } from "node:crypto";
import type { Brief, WorkspaceRole } from "@aitherly/contracts";
import { withTx, type Tx, isUuid } from "@aitherly/db";
import { AppError, notFound } from "./errors";
import type { Principal } from "./authz";
import { recordAudit } from "./audit";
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
}

export async function createInvitation(tx: Tx, p: Principal, email: string, role: WorkspaceRole) {
  const token = randomBytes(24).toString("base64url");
  const inv = await tx.as("app_core", () => tx.one(
    `INSERT INTO core.invitation(workspace_id, email, role, token_hash, invited_by)
     VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4) RETURNING id, email, role, status, created_at, expires_at`,
    [email.toLowerCase(), role, createHash("sha256").update(token).digest("hex"), p.userId]));
  await recordAudit(tx, { action: "member.invited", actorKind: "user", actorId: p.userId, targetKind: "invitation", targetId: inv.id, data: { email: email.toLowerCase(), role } });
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
export async function listNotifications(tx: Tx, userId: string, limit = 50) {
  return tx.as("app_core", () => tx.many(
    "SELECT * FROM core.notification WHERE user_id IS NULL OR user_id = $1 ORDER BY created_at DESC LIMIT $2", [userId, limit]));
}
export async function unreadCount(tx: Tx, userId: string) {
  return tx.as("app_core", async () => (await tx.one<{ n: number }>(
    "SELECT count(*)::int AS n FROM core.notification WHERE read_at IS NULL AND (user_id IS NULL OR user_id = $1)", [userId])).n);
}
export async function markNotificationsRead(tx: Tx, userId: string, id?: string) {
  await tx.as("app_core", () => id
    ? tx.query("UPDATE core.notification SET read_at = now() WHERE id = $1 AND (user_id IS NULL OR user_id = $2)", [id, userId])
    : tx.query("UPDATE core.notification SET read_at = now() WHERE read_at IS NULL AND (user_id IS NULL OR user_id = $1)", [userId]));
}

export async function updateProfile(userId: string, displayName: string, title: string) {
  await withTx({ role: "app_core", userId }, (tx) =>
    tx.query(`UPDATE core."user" SET display_name = $2, title = $3 WHERE id = $1`, [userId, displayName, title || null]));
}
