import { can } from "@aitherly/core";
import { founder } from "@aitherly/module-founder";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { latestRun, isLive } from "@/lib/server/insights";
import { PlanView } from "./plan-view";

export default async function Plan({ params, searchParams }: { params: Promise<{ ws: string; id: string }>; searchParams: Promise<{ v?: string }> }) {
  const { ws, id } = await params;
  const sp = await searchParams;
  const { principal } = await requireWorkspace(ws);
  const versions = await wsTx(principal, "app_founder", (tx) => founder.plans(tx, id));
  const v = sp.v ? Number(sp.v) : undefined;
  const plan = await wsTx(principal, "app_founder", (tx) => founder.getPlan(tx, id, v));
  const run = await latestRun(principal, id, "founder.plan_compiler");
  return <PlanView ws={ws} projectId={id} plan={plan} versions={versions} latest={versions[0]?.version ?? 0} canWrite={can(principal, "founder.write")} canRun={can(principal, "run.start")} liveRunId={run && isLive(run.status) ? run.id : null} />;
}
