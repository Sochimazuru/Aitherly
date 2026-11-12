import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { createThread, listThreads, getThread, addUserMessage } from "@aitherly/infra";
import { agentsService } from "@aitherly/module-agents";
import { startRunIdem } from "@/lib/server/runs";
import { ThreadMessageBody } from "@aitherly/contracts";
import { getAgent } from "@aitherly/infra";
export const POST = route({ action: "run.start", body: ThreadMessageBody }, async ({ principal, params, body, idempotencyKey }) => {
  const key = requireIdem(idempotencyKey);
  const thread = await wsTx(principal, "app_runtime", async (tx) => { const t = await getThread(tx, params.id); await addUserMessage(tx, params.id, principal.userId, body.text, body.mention ? { mention: body.mention } : {}); return t; });
  const lastAgent = thread.runs.filter((r) => !r.parent_run_id).at(-1)?.agent_key ?? "agents.team_router";
  const agent = body.mention && getAgent(body.mention)?.startableVia === "api" ? body.mention : thread.thread.kind === "team" ? "agents.team_router" : lastAgent;
  const r = await startRunIdem(principal, { agentKey: agent, input: { text: body.text, ...(body.mention && agent === "agents.team_router" ? { mention: body.mention } : {}) }, projectId: thread.thread.project_id, threadId: params.id, via: "api", idempotencyKey: key });
  return json({ runId: r.runId }, 202);
});
