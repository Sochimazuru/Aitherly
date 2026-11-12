import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { design, ExportBody } from "@aitherly/module-design";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";
export const POST = route({ action: "run.start", body: z.object({ prompt: z.string().trim().min(3).max(2000), count: z.number().int().min(1).max(5).optional() }) },
  async ({ principal, params, body, idempotencyKey }) => {
    const { space } = await wsTx(principal, "app_design", (tx) => design.getSpace(tx, params.id));
    const r = await startRunIdem(principal, { agentKey: "design.screen_generator", input: { spaceId: space.id, prompt: body.prompt, count: body.count }, projectId: space.project_id, via: "module", idempotencyKey: requireIdem(idempotencyKey) });
    return json({ runId: r.runId }, 202);
  });
