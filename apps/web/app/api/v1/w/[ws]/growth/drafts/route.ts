import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { growth } from "@aitherly/module-growth";
import { startRunIdem } from "@/lib/server/runs";
import { OutreachCreateBody } from "@aitherly/contracts";
import { z } from "zod";
export const GET = route({ action: "project.read" }, async ({ principal, req }) => wsTx(principal, "app_growth", (tx) => growth.listDrafts(tx, req.nextUrl.searchParams.get("projectId") ?? undefined)));
export const POST = route({ action: "run.start", body: OutreachCreateBody.extend({ pageId: z.string().uuid().optional() }) }, async ({ principal, body, idempotencyKey }) => {
  const r = await startRunIdem(principal, { agentKey: "growth.outreach_writer", input: { audience: body.audience, channel: body.channel, count: body.count, pageId: body.pageId }, projectId: body.projectId, via: "module", idempotencyKey: requireIdem(idempotencyKey) });
  return json({ runId: r.runId }, 202);
});
