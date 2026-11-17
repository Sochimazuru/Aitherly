import type { Metadata } from "next";
import Link from "next/link";
import { can } from "@aitherly/core";
import { getAgent, listRuns } from "@aitherly/infra";
import { agentsService } from "@aitherly/module-agents";
import { ButtonLink, Card, CardHeader, PageHeader, StatusPill } from "@/components/ui";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { TaskBoard } from "../agents-client";

export const metadata: Metadata = { title: "Tasks" };

/** Tasks: follow-up work proposed by agents (e.g. a workflow planner's next steps) or assigned by people, plus what is queued or running now. */
export default async function Tasks({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const tasks = await wsTx(principal, "app_agents", (tx) => agentsService.tasks(tx));
  const active = (await wsTx(principal, "app_runtime", (tx) => listRuns(tx, { limit: 30 }))).filter((r) => ["queued", "running", "waiting_input", "waiting_approval"].includes(r.status));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader {...intro("tasks")} actions={<ButtonLink href="/app/runs" variant="secondary">See all activity</ButtonLink>} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <TaskBoard ws={ws} tasks={tasks.map((t: any) => ({ id: t.id, title: t.title, status: t.status, assignee: t.assignee_agent, fromRun: t.created_by_run_id, created_at: t.created_at }))} canWrite={can(principal, "project.write")} />
        <Card>
          <CardHeader title="Queued and running" meta={active.length ? `${active.length} active` : "Nothing running"} />
          {active.length ? (
            <ul className="divide-y divide-line">{active.map((r) => (
              <li key={r.id}><Link href={`/app/runs/${r.id}`} className="flex items-center justify-between gap-2 px-4 py-2.5 text-[13px] hover:bg-surface-2"><span className="truncate">{getAgent(r.agent_key)?.displayName ?? r.agent_key}</span><StatusPill status={r.status} /></Link></li>
            ))}</ul>
          ) : <p className="caption p-4">Work appears here while agents are on it. Start something in the Agent Workspace or a workflow.</p>}
        </Card>
      </div>
    </div>
  );
}
