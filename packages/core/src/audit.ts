import type { Tx } from "@aitherly/db";

export interface AuditEvent {
  action: string;
  actorKind: "user" | "agent" | "system";
  actorId?: string | null;
  targetKind?: string;
  targetId?: string;
  data?: Record<string, unknown>;
}

/** Insert-only audit record in the current workspace context (role app_audit). */
export async function recordAudit(tx: Tx, e: AuditEvent) {
  await tx.as("app_audit", () =>
    tx.query(
      `INSERT INTO audit.events(workspace_id, actor_kind, actor_id, action, target_kind, target_id, data)
       VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6)`,
      [e.actorKind, e.actorId ?? null, e.action, e.targetKind ?? null, e.targetId ?? null, JSON.stringify(e.data ?? {})],
    ),
  );
}

export async function listAudit(tx: Tx, limit = 50) {
  return tx.as("app_core", () =>
    tx.many(`SELECT id, actor_kind, actor_id, action, target_kind, target_id, data, at FROM audit.events ORDER BY at DESC LIMIT $1`, [limit]),
  );
}
