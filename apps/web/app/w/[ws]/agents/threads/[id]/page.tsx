import type { Metadata } from "next";
import Link from "next/link";
import { can, getProject } from "@aitherly/core";
import { getAgent, getThread } from "@aitherly/infra";
import { agentsService } from "@aitherly/module-agents";
import { PageHeader, Badge } from "@/components/ui";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsPage, wsTx } from "@/lib/server/auth";
import { ThreadView } from "./thread-view";

export const metadata: Metadata = { title: "Thread" };
export const dynamic = "force-dynamic";

export default async function Thread({ params }: { params: Promise<{ ws: string; id: string }> }) {
  const { ws, id } = await params;
  const { principal } = await requireWorkspace(ws);
  const t = await wsPage(principal, "app_runtime", (tx) => getThread(tx, id));
  const handoffs = await wsTx(principal, "app_agents", (tx) => agentsService.handoffs(tx, id));
  const team = await wsTx(principal, "app_agents", (tx) => agentsService.team(tx));
  const project = t.thread.project_id ? await wsTx(principal, "app_core", (tx) => getProject(tx, t.thread.project_id)) : null;
  const top = t.runs.filter((r) => !r.parent_run_id);
  const names = Object.fromEntries(team.map((m: any) => [m.agent_key, m.display_name]));
  const label = (k: string) => names[k] ?? getAgent(k)?.displayName ?? k;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader {...intro("agents", { parents: [{ label: "Agent Workspace", href: "/app/agents" }], title: t.thread.title, description: t.thread.kind === "team" ? "The team channel picks the specialists that fit each message. Hand-offs and anything consequential wait for you." : "A direct conversation with one agent. Each message starts a run you can follow." })}
        actions={<><Badge>{t.thread.kind === "team" ? "Team channel" : "Direct"}</Badge>{project && <Link href={`/app/projects/${project.id}`}><Badge tone="spruce">{project.name}</Badge></Link>}</>} />
      <ThreadView
        ws={ws}
        threadId={id}
        kind={t.thread.kind}
        messages={t.messages.map((m: any) => ({ id: m.id, role: m.role, body: m.body, author: m.role === "user" ? m.author_name : label(m.agent_key ?? ""), runId: m.run_id, at: m.created_at, question: !!m.data?.question }))}
        runs={top.map((r) => ({ id: r.id, agent: label(r.agent_key), status: r.status, at: r.created_at, credits: r.credits_consumed }))}
        handoffs={handoffs.map((h: any) => ({ id: h.id, from: label(h.from_agent), to: h.proposed_input?.targetName ?? label(h.to_agent), toKey: h.to_agent, reason: h.reason, status: h.status, credits: h.proposed_input?.estimatedCredits ?? null }))}
        team={team.filter((m: any) => m.enabled).map((m: any) => ({ key: m.agent_key, name: m.display_name }))}
        canRun={can(principal, "run.start")}
      />
    </div>
  );
}
