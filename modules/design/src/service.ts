/** Design module repository and services (schema `design`, role app_design). */
import { parseHTML } from "linkedom";
import { z } from "zod";
import type { DesignTokens, EditOp } from "@aitherly/contracts";
import { AppError, getProject, getBrief, notFound, notify, recordAudit, type Principal } from "@aitherly/core";
import { isUuid, type Tx } from "@aitherly/db";
import { sanitize, DEFAULT_TOKENS, buildStaticDocument, screenCss } from "@aitherly/infra/render";
import { applyOpsToHtml, OpError } from "./ops";
import type { DesignCtx } from "./mock";

const d = <T>(tx: Tx, fn: () => Promise<T>) => tx.as("app_design", fn);
export const serverParse = (html: string) => parseHTML(html).document as unknown as Document;

export async function designContext(tx: Tx, projectId: string, platform: "web" | "mobile"): Promise<DesignCtx> {
  const p = await getProject(tx, projectId);
  const b: any = (await getBrief(tx, projectId)) ?? {};
  return { name: p.name, tagline: p.tagline, customer: b.customer ?? "", problem: b.problem ?? "", solution: b.solution ?? "", differentiation: b.differentiation ?? "", market: b.market ?? "", businessModel: b.business_model ?? "", price: null, unit: null, platform };
}

// ── Design systems ─────────────────────────────────────────────────────────────
export async function listSystems(tx: Tx) {
  return d(tx, () => tx.many("SELECT * FROM design.design_system ORDER BY updated_at DESC"));
}
export async function createSystem(tx: Tx, name: string, tokens: DesignTokens = DEFAULT_TOKENS) {
  return d(tx, () => tx.one(`INSERT INTO design.design_system(workspace_id, name, tokens) VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2) RETURNING *`, [name, JSON.stringify(tokens)]));
}
export async function updateSystem(tx: Tx, p: Principal, id: string, tokens: DesignTokens) {
  if (!isUuid(id)) throw notFound("Design system");
  const row = await d(tx, () => tx.maybe("UPDATE design.design_system SET tokens = $2, version = version + 1, updated_at = now() WHERE id = $1 RETURNING *", [id, JSON.stringify(tokens)]));
  if (!row) throw notFound("Design system");
  await recordAudit(tx, { action: "design.tokens_updated", actorKind: "user", actorId: p.userId, targetKind: "design_system", targetId: id, data: { version: row.version } });
  return row;
}

// ── Spaces ─────────────────────────────────────────────────────────────────────
export async function listSpaces(tx: Tx, projectId?: string) {
  return d(tx, () => tx.many(
    `SELECT s.*, (SELECT count(*)::int FROM design.screen sc WHERE sc.space_id = s.id) AS screen_count,
            (SELECT sc.id FROM design.screen sc WHERE sc.space_id = s.id ORDER BY sc.position LIMIT 1) AS first_screen_id
     FROM design.design_space s WHERE ($1::uuid IS NULL OR s.project_id = $1) ORDER BY s.updated_at DESC`, [projectId ?? null]));
}
export async function createSpace(tx: Tx, p: Principal, i: { projectId: string; name: string; platform: "web" | "mobile"; brief: string }) {
  await getProject(tx, i.projectId);
  const systems = await listSystems(tx);
  const system = systems[0] ?? await createSystem(tx, "Workspace system");
  const space = await d(tx, () => tx.one(
    `INSERT INTO design.design_space(workspace_id, project_id, design_system_id, name, platform, brief)
     VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5) RETURNING *`, [i.projectId, system.id, i.name, i.platform, i.brief]));
  await recordAudit(tx, { action: "design.space_created", actorKind: "user", actorId: p.userId, targetKind: "design_space", targetId: space.id });
  return space;
}
export async function getSpace(tx: Tx, id: string) {
  if (!isUuid(id)) throw notFound("Design space");
  return d(tx, async () => {
    const space = await tx.maybe("SELECT * FROM design.design_space WHERE id = $1", [id]);
    if (!space) throw notFound("Design space");
    const system = await tx.one("SELECT * FROM design.design_system WHERE id = $1", [space.design_system_id]);
    const screens = await tx.many(
      `SELECT sc.id, sc.name, sc.position, sc.current_version_id, sc.updated_at, v.number AS version_number, v.html
       FROM design.screen sc LEFT JOIN design.screen_version v ON v.id = sc.current_version_id WHERE sc.space_id = $1 ORDER BY sc.position, sc.created_at`, [id]);
    return { space, system, screens };
  });
}
export async function updateSpace(tx: Tx, id: string, patch: { name?: string; brief?: string }) {
  if (!isUuid(id)) throw notFound("Design space");
  const r = await d(tx, () => tx.query("UPDATE design.design_space SET name = coalesce($2, name), brief = coalesce($3, brief), updated_at = now() WHERE id = $1", [id, patch.name ?? null, patch.brief ?? null]));
  if (!r.rowCount) throw notFound("Design space");
}

// ── Screens and versions ───────────────────────────────────────────────────────
export async function createScreenWithVersion(tx: Tx, i: { spaceId: string; name: string; html: string; source: "agent" | "seed"; runId?: string | null; userId: string | null; note?: string }) {
  const clean = sanitize(i.html, "editor");
  return d(tx, async () => {
    const { pos } = await tx.one<{ pos: number }>("SELECT coalesce(max(position), -1)::int + 1 AS pos FROM design.screen WHERE space_id = $1", [i.spaceId]);
    const screen = await tx.one<{ id: string }>(
      `INSERT INTO design.screen(workspace_id, space_id, name, position) VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3) RETURNING id`,
      [i.spaceId, i.name, pos]);
    const v = await tx.one<{ id: string }>(
      `INSERT INTO design.screen_version(workspace_id, screen_id, number, html, source, run_id, note, created_by)
       VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, 1, $2, $3, $4, $5, $6) RETURNING id`,
      [screen.id, clean.html, i.source, i.runId ?? null, i.note ?? "Generated", i.userId]);
    await tx.query("UPDATE design.screen SET current_version_id = $2, updated_at = now() WHERE id = $1", [screen.id, v.id]);
    await tx.query("UPDATE design.design_space SET updated_at = now() WHERE id = $1", [i.spaceId]);
    return { screenId: screen.id, versionId: v.id, removed: clean.removed };
  });
}

export async function getScreen(tx: Tx, id: string) {
  if (!isUuid(id)) throw notFound("Screen");
  return d(tx, async () => {
    const s = await tx.maybe(
      `SELECT sc.*, v.html, v.number AS version_number, sp.name AS space_name, sp.platform, sp.project_id, sp.design_system_id
       FROM design.screen sc JOIN design.design_space sp ON sp.id = sc.space_id LEFT JOIN design.screen_version v ON v.id = sc.current_version_id
       WHERE sc.id = $1`, [id]);
    if (!s) throw notFound("Screen");
    const system = await tx.one("SELECT * FROM design.design_system WHERE id = $1", [s.design_system_id]);
    return { screen: s, system };
  });
}

export async function versions(tx: Tx, screenId: string) {
  if (!isUuid(screenId)) throw notFound("Screen");
  return d(tx, () => tx.many(
    `SELECT v.id, v.number, v.source, v.note, v.created_at, v.run_id, v.parent_version_id, u.display_name AS author
     FROM design.screen_version v LEFT JOIN core."user" u ON u.id = v.created_by WHERE v.screen_id = $1 ORDER BY v.number DESC LIMIT 200`, [screenId]));
}
export async function getVersion(tx: Tx, screenId: string, versionId: string) {
  if (!isUuid(versionId)) throw notFound("Version");
  const v = await d(tx, () => tx.maybe("SELECT * FROM design.screen_version WHERE id = $1 AND screen_id = $2", [versionId, screenId]));
  if (!v) throw notFound("Version");
  return v;
}

async function addVersion(tx: Tx, screenId: string, parentId: string, html: string, source: "op" | "restore" | "agent", note: string, userId: string | null, runId?: string | null) {
  const { n } = await tx.one<{ n: number }>("SELECT coalesce(max(number), 0)::int + 1 AS n FROM design.screen_version WHERE screen_id = $1", [screenId]);
  const v = await tx.one<{ id: string; number: number }>(
    `INSERT INTO design.screen_version(workspace_id, screen_id, parent_version_id, number, html, source, note, created_by, run_id)
     VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, number`,
    [screenId, parentId, n, html, source, note, userId, runId ?? null]);
  await tx.query("UPDATE design.screen SET current_version_id = $2, updated_at = now() WHERE id = $1", [screenId, v.id]);
  return v;
}

/** Replay client ops on the base version in a headless DOM, sanitise, store (never stores client HTML). */
export async function applyScreenOps(tx: Tx, p: Principal, screenId: string, baseVersionId: string, ops: EditOp[]) {
  if (!isUuid(screenId)) throw notFound("Screen");
  return d(tx, async () => {
    const s = await tx.maybe<{ current_version_id: string; space_id: string }>("SELECT current_version_id, space_id FROM design.screen WHERE id = $1 FOR UPDATE", [screenId]);
    if (!s) throw notFound("Screen");
    if (s.current_version_id !== baseVersionId) {
      throw new AppError("conflict", "This screen changed since you opened it. Reload to get the latest version.", { currentVersionId: s.current_version_id });
    }
    const base = await tx.one<{ html: string }>("SELECT html FROM design.screen_version WHERE id = $1", [baseVersionId]);
    let html: string;
    try { html = applyOpsToHtml(base.html, ops, serverParse); }
    catch (e) { if (e instanceof OpError) throw new AppError("validation_failed", `Operation ${e.index + 1}: ${e.message}`); throw e; }
    const clean = sanitize(html, "editor").html;
    const summary = summarize(ops);
    const v = await addVersion(tx, screenId, baseVersionId, clean, "op", summary, p.userId);
    await tx.query(`INSERT INTO design.screen_op(workspace_id, screen_id, base_version_id, result_version_id, ops, created_by)
                    VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5)`, [screenId, baseVersionId, v.id, JSON.stringify(ops), p.userId]);
    await tx.query("UPDATE design.design_space SET updated_at = now() WHERE id = $1", [s.space_id]);
    return { versionId: v.id, number: v.number, html: clean };
  });
}

function summarize(ops: EditOp[]) {
  const counts = new Map<string, number>();
  for (const o of ops) counts.set(o.op, (counts.get(o.op) ?? 0) + 1);
  const label: Record<string, string> = { text: "text", style: "style", class: "class", icon: "icon", delete: "delete", duplicate: "duplicate", move: "reorder", insert: "insert" };
  return [...counts].map(([k, n]) => `${n} ${label[k]}${n > 1 ? " edits" : " edit"}`).join(", ");
}

export async function restoreVersion(tx: Tx, p: Principal, screenId: string, versionId: string) {
  const old = await getVersion(tx, screenId, versionId);
  return d(tx, async () => {
    const s = await tx.one<{ current_version_id: string }>("SELECT current_version_id FROM design.screen WHERE id = $1 FOR UPDATE", [screenId]);
    const v = await addVersion(tx, screenId, s.current_version_id, old.html, "restore", `Restored version ${old.number}`, p.userId);
    await recordAudit(tx, { action: "design.version_restored", actorKind: "user", actorId: p.userId, targetKind: "screen", targetId: screenId, data: { from: old.number, version: v.number } });
    return { versionId: v.id, number: v.number, html: old.html };
  });
}

export async function saveAgentVersion(tx: Tx, screenId: string, html: string, note: string, runId: string, userId: string | null) {
  const clean = sanitize(html, "editor").html;
  return d(tx, async () => {
    const s = await tx.one<{ current_version_id: string }>("SELECT current_version_id FROM design.screen WHERE id = $1 FOR UPDATE", [screenId]);
    return addVersion(tx, screenId, s.current_version_id, clean, "agent", note, userId, runId);
  });
}

export async function renameScreen(tx: Tx, id: string, name: string) {
  if (!isUuid(id)) throw notFound("Screen");
  const r = await d(tx, () => tx.query("UPDATE design.screen SET name = $2, updated_at = now() WHERE id = $1", [id, name]));
  if (!r.rowCount) throw notFound("Screen");
}
export async function deleteScreen(tx: Tx, p: Principal, id: string) {
  if (!isUuid(id)) throw notFound("Screen");
  await d(tx, async () => {
    await tx.query("SET CONSTRAINTS ALL DEFERRED");
    await tx.query("UPDATE design.screen SET current_version_id = NULL WHERE id = $1", [id]);
    await tx.query("DELETE FROM design.screen_op WHERE screen_id = $1", [id]);
    await tx.query("UPDATE design.screen_version SET parent_version_id = NULL WHERE screen_id = $1", [id]);
    const r = await tx.query("DELETE FROM design.screen WHERE id = $1", [id]);
    if (!r.rowCount) throw notFound("Screen");
  });
  await recordAudit(tx, { action: "design.screen_deleted", actorKind: "user", actorId: p.userId, targetKind: "screen", targetId: id });
}

// ── Exports ────────────────────────────────────────────────────────────────────
const Color = z.object({ r: z.number(), g: z.number(), b: z.number(), a: z.number() });
const LayerNodeSchema: z.ZodType<any> = z.lazy(() => z.object({
  type: z.enum(["FRAME", "TEXT", "IMAGE", "SVG"]), name: z.string().max(120), aid: z.string().max(20).optional(),
  x: z.number(), y: z.number(), width: z.number(), height: z.number(),
  fills: z.array(z.object({ type: z.literal("SOLID"), color: Color })).optional(),
  strokes: z.array(z.object({ color: Color, weight: z.number() })).optional(),
  radius: z.number().optional(),
  text: z.object({ characters: z.string().max(4000), fontFamily: z.string().max(80), fontSize: z.number(), fontWeight: z.number(), lineHeight: z.number(), align: z.string().max(20), color: Color }).optional(),
  layout: z.object({ mode: z.enum(["HORIZONTAL", "VERTICAL", "NONE"]), gap: z.number(), padding: z.tuple([z.number(), z.number(), z.number(), z.number()]) }).optional(),
  svg: z.string().max(8000).optional(),
  children: z.array(LayerNodeSchema).max(400).optional(),
}));
export const ExportBody = z.discriminatedUnion("format", [
  z.object({ format: z.literal("aitherly-design"), screens: z.array(z.object({ screenId: z.string().uuid(), width: z.number(), height: z.number(), tree: LayerNodeSchema })).min(1).max(30) }),
  z.object({ format: z.literal("html"), screenIds: z.array(z.string().uuid()).min(1).max(30) }),
  z.object({ format: z.literal("png"), screenId: z.string().uuid(), dataUrl: z.string().max(6_000_000).regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/) }),
]);

const fileSafe = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "design";

export async function createExport(tx: Tx, p: Principal, spaceId: string, body: z.infer<typeof ExportBody>) {
  const { space, system, screens } = await getSpace(tx, spaceId);
  const byId = new Map(screens.map((s: any) => [s.id, s]));
  let fileName: string, contentType: string, out: string, ids: string[];
  if (body.format === "aitherly-design") {
    ids = body.screens.map((s) => s.screenId);
    for (const id of ids) if (!byId.has(id)) throw notFound("Screen");
    const doc = {
      schema: "layer-tree/1", generator: "Aitherly Design (local build)", exportedAt: new Date().toISOString(),
      designSystem: { name: system.name, version: system.version, tokens: system.tokens },
      screens: body.screens.map((s) => ({ name: (byId.get(s.screenId) as any).name, platform: space.platform, width: s.width, height: s.height, tree: s.tree })),
      notes: "Coordinates are absolute (CSS pixels). A Figma importer converts them to parent-relative positions. See docs/figma-export.md.",
    };
    fileName = `${fileSafe(space.name)}.aitherly-design.json`; contentType = "application/json"; out = JSON.stringify(doc, null, 1);
  } else if (body.format === "html") {
    ids = body.screenIds;
    const parts = ids.map((id) => {
      const s: any = byId.get(id);
      if (!s) throw notFound("Screen");
      return `<!-- screen: ${s.name.replace(/--/g, "")} -->\n<section data-screen="${fileSafe(s.name)}">${s.html ?? ""}</section>`;
    });
    out = buildStaticDocument({ title: space.name, html: parts.join("\n"), tokens: system.tokens, extraCss: "section[data-screen]{border-bottom:8px solid #e9e6de}" });
    fileName = `${fileSafe(space.name)}.html`; contentType = "text/html";
  } else {
    ids = [body.screenId];
    if (!byId.has(body.screenId)) throw notFound("Screen");
    out = body.dataUrl; fileName = `${fileSafe((byId.get(body.screenId) as any).name)}.png`; contentType = "image/png";
  }
  const row = await d(tx, () => tx.one(
    `INSERT INTO design.export(workspace_id, space_id, format, screen_ids, file_name, content_type, body, created_by)
     VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6, $7) RETURNING id, format, file_name, content_type, created_at`,
    [spaceId, body.format, ids, fileName, contentType, out, p.userId]));
  await recordAudit(tx, { action: "design.exported", actorKind: "user", actorId: p.userId, targetKind: "design_space", targetId: spaceId, data: { format: body.format, screens: ids.length } });
  await notify(tx, { kind: "design.export_completed", title: "Design export ready", body: `${fileName} (${ids.length} screen${ids.length === 1 ? "" : "s"}) is ready to download.`, link: `/design/${spaceId}`, userId: p.userId }, "app_design");
  return row;
}
export async function listExports(tx: Tx, spaceId: string) {
  return d(tx, () => tx.many("SELECT id, format, file_name, content_type, created_at, array_length(screen_ids, 1) AS screens FROM design.export WHERE space_id = $1 ORDER BY created_at DESC LIMIT 30", [spaceId]));
}
export async function getExport(tx: Tx, id: string) {
  if (!isUuid(id)) throw notFound("Export");
  const r = await d(tx, () => tx.maybe("SELECT * FROM design.export WHERE id = $1", [id]));
  if (!r) throw notFound("Export");
  return r;
}

export { screenCss };
