import type { Tx, ModuleRole } from "@aitherly/db";

export interface NotificationInput { kind: string; title: string; body?: string; link?: string; userId?: string | null }

/** In-app notification in the current workspace context. Email delivery is a mock adapter (never sends). */
export async function notify(tx: Tx, n: NotificationInput, role: ModuleRole = "app_core") {
  await tx.as(role, () =>
    tx.query(
      `INSERT INTO core.notification(workspace_id, user_id, kind, title, body, link)
       VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5)`,
      [n.userId ?? null, n.kind, n.title, n.body ?? "", n.link ?? null],
    ),
  );
}
