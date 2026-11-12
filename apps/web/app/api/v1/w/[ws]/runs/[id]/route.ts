import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { getRun, runChildren, runSteps, runToolCalls, getAgent } from "@aitherly/infra";
export const GET = route({ action: "project.read" }, async ({ principal, params }) => wsTx(principal, "app_runtime", async (tx) => {
  const run = await getRun(tx, params.id);
  return { run, agent: getAgent(run.agent_key)?.displayName ?? run.agent_key, children: await runChildren(tx, run.id), steps: await runSteps(tx, run.id), toolCalls: await runToolCalls(tx, run.id) };
}));
