import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { createThread, listThreads, addUserMessage } from "@aitherly/infra";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";
export const GET = route({ action: "project.read" }, async ({ principal, req }) => wsTx(principal, "app_runtime", (tx) => listThreads(tx, req.nextUrl.searchParams.get("projectId"))));
export const POST = route({ action: "run.start", body: z.object({ title: z.string().trim().min(1).max(120), projectId: z.string().uuid().nullable().optional(), agent: z.string().max(80), text: z.string().trim().min(1).max(4000), mention: z.string().max(100).optional() }) },
  async ({ principal, body, idempotencyKey }) => {
    const key = requireIdem(idempotencyKey);
    const t = await wsTx(principal, "app_runtime", async (tx) => {
      const th = await createThread(tx, { title: body.title, projectId: body.projectId ?? null, kind: body.agent === "agents.team_router" ? "team" : "chat", userId: principal.userId });
      await addUserMessage(tx, th.id, principal.userId, body.text);
      return th;
    });
    const r = await startRunIdem(principal, { agentKey: body.agent, input: { text: body.text, ...(body.mention ? { mention: body.mention } : {}) }, projectId: body.projectId ?? null, threadId: t.id, via: "api", idempotencyKey: key });
    return json({ threadId: t.id, runId: r.runId }, 202);
  });
