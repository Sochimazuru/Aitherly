import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { design, ExportBody } from "@aitherly/module-design";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";
export const POST = route({ action: "run.start", body: z.object({ targetAid: z.string().regex(/^[a-z0-9]{6,16}$/), instruction: z.string().trim().min(3).max(500) }) },
  async ({ principal, params, body, idempotencyKey }) => {
    const { screen } = await wsTx(principal, "app_design", (tx) => design.getScreen(tx, params.id));
    const r = await startRunIdem(principal, { agentKey: "design.screen_editor", input: { screenId: screen.id, targetAid: body.targetAid, instruction: body.instruction }, projectId: screen.project_id, via: "module", idempotencyKey: requireIdem(idempotencyKey) });
    return json({ runId: r.runId }, 202);
  });
