import { z } from "zod";
import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { agentsService, directoryRows, enabledSpecialists } from "@aitherly/module-agents";

/** Specialist directory with this workspace's enabled state (no instructions are sent to the browser list). */
export const GET = route({ action: "project.read" }, async ({ principal }) => {
  const enabled = await wsTx(principal, "app_agents", (tx) => enabledSpecialists(tx));
  return directoryRows().map((r) => ({ ...r, enabled: enabled.has(r.id) }));
});

/** Switch one specialist on or off for the workspace (audited). */
export const PATCH = route({ action: "workspace.update", body: z.object({ id: z.string().max(80), enabled: z.boolean() }) },
  async ({ principal, body }) => wsTx(principal, "app_agents", (tx) => agentsService.setSpecialistEnabled(tx, principal, body.id, body.enabled)));
