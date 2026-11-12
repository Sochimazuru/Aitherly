/**
 * The single publication path (ADR-013 amended): every public page is an infra.artifact
 * with immutable, sanitised versions. The site host reads only through
 * infra.resolve_published(). Storage adapter: Postgres (local); storage_key is the key
 * an object-storage adapter would use, prefixed by workspace.
 */
import { createHash } from "node:crypto";
import type { Tx } from "@aitherly/db";
import { recordAudit } from "@aitherly/core";
import { SANITIZER_VERSION } from "./render/sanitize";

export interface StorageAdapter { readonly id: string; key(workspaceId: string, artifactId: string, version: number): string }
export const postgresStorage: StorageAdapter = { id: "postgres", key: (w, a, v) => `ws/${w}/artifacts/${a}/v${v}.html` };

export async function upsertArtifact(tx: Tx, a: { module: string; kind: "landing_page" | "design_share" | "agent_output"; title: string; slug: string; projectId: string | null; sourceRef: string; formEnabled?: boolean; userId: string | null }) {
  return tx.as("app_infra", async () => {
    const existing = await tx.maybe<{ id: string }>("SELECT id FROM infra.artifact WHERE module = $1 AND source_ref = $2", [a.module, a.sourceRef]);
    if (existing) {
      await tx.query("UPDATE infra.artifact SET title = $2, form_enabled = $3 WHERE id = $1", [existing.id, a.title, a.formEnabled ?? false]);
      return existing.id;
    }
    const row = await tx.one<{ id: string }>(
      `INSERT INTO infra.artifact(workspace_id, project_id, module, kind, title, slug, source_ref, form_enabled, created_by)
       VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [a.projectId, a.module, a.kind, a.title, a.slug, a.sourceRef, a.formEnabled ?? false, a.userId]);
    return row.id;
  });
}

/** Publish a new immutable version (body must already be sanitised / script-free). */
export async function publishVersion(tx: Tx, artifactId: string, body: string, actor: { kind: "user" | "agent"; id: string | null }) {
  return tx.as("app_infra", async () => {
    const a = await tx.one<{ workspace_id: string; slug: string }>("SELECT workspace_id, slug FROM infra.artifact WHERE id = $1 FOR UPDATE", [artifactId]);
    if (/<script|\son[a-z]+\s*=|javascript:/i.test(body)) throw new Error("Refusing to publish content containing script");
    const { v } = await tx.one<{ v: number }>("SELECT coalesce(max(version), 0)::int + 1 AS v FROM infra.artifact_version WHERE artifact_id = $1", [artifactId]);
    await tx.query(
      `INSERT INTO infra.artifact_version(workspace_id, artifact_id, version, storage_key, body, sha256, sanitizer)
       VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6)`,
      [artifactId, v, postgresStorage.key(a.workspace_id, artifactId, v), body, createHash("sha256").update(body).digest("hex"), SANITIZER_VERSION]);
    await tx.query("UPDATE infra.artifact SET published = true, published_version = $2 WHERE id = $1", [artifactId, v]);
    await recordAudit(tx, { action: "artifact.published", actorKind: actor.kind, actorId: actor.id, targetKind: "artifact", targetId: artifactId, data: { version: v, slug: a.slug } });
    return { version: v, slug: a.slug };
  });
}

export async function unpublish(tx: Tx, artifactId: string, userId: string) {
  await tx.as("app_infra", () => tx.query("UPDATE infra.artifact SET published = false WHERE id = $1", [artifactId]));
  await recordAudit(tx, { action: "artifact.unpublished", actorKind: "user", actorId: userId, targetKind: "artifact", targetId: artifactId });
}

export async function getArtifact(tx: Tx, id: string) {
  return tx.as("app_infra", () => tx.maybe("SELECT * FROM infra.artifact WHERE id = $1", [id]));
}
