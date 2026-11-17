import type { Metadata } from "next";
import Link from "next/link";
import { can, listProjects } from "@aitherly/core";
import { getAgent, listThreads, listRuns } from "@aitherly/infra";
import { agentsService } from "@aitherly/module-agents";
import { Badge, Card, CardHeader, Disclosure, EmptyState, PageHeader, Section, StatusPill, timeAgo, ButtonLink } from "@/components/ui";
import { intro, SPECIALIST_VS_WORKFLOW } from "@/lib/sections";
import { toolInfo } from "@/lib/agent-tools";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { StartTask, TeamEditor } from "./agents-client";

const MODULE_LABEL: Record<string, string> = { founder: "In Founder Intelligence", design: "In Design Studio", growth: "In Growth", agents: "In AI Agents" };

export const metadata: Metadata = { title: "Agent Workspace" };


export default async function Agents({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const registry = agentsService.registry();
  const team = await wsTx(principal, "app_agents", (tx) => agentsService.team(tx));
  const tasks = await wsTx(principal, "app_agents", (tx) => agentsService.tasks(tx));
  const threads = await wsTx(principal, "app_runtime", (tx) => listThreads(tx));
  const projects = await wsTx(principal, "app_core", (tx) => listProjects(tx));
  const active = (await wsTx(principal, "app_runtime", (tx) => listRuns(tx, { limit: 30 }))).filter((r) => ["queued", "running", "waiting_input", "waiting_approval"].includes(r.status));
  const startable = registry.filter((a) => a.startableVia === "api");
  return (
    <div className="flex flex-col gap-8">
      <PageHeader {...intro("agents")}
        actions={<><ButtonLink href={`/app/agents/specialists`} variant="secondary">Browse specialists</ButtonLink><ButtonLink href={`/app/agents/workflows`} variant="primary">Plan a workflow</ButtonLink></>} />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3" data-testid="agents-explainer">
        <Link href="/app/agents/specialists" className="card flex flex-col gap-1 p-4 transition-colors hover:bg-surface-2"><span className="title-card">A specialist</span><span className="text-[13px] text-ink-2">{SPECIALIST_VS_WORKFLOW.specialist}</span></Link>
        <Link href="/app/agents/workflows?preset=first_customer_launch" className="card flex flex-col gap-1 border-spruce/40 p-4 transition-colors hover:border-spruce"><span className="flex items-center gap-2 title-card">A workflow<Badge tone="spruce">First Customer Launch recommended</Badge></span><span className="text-[13px] text-ink-2">{SPECIALIST_VS_WORKFLOW.workflow}</span></Link>
        <div className="card flex flex-col gap-1 p-4"><span className="title-card">Cost and approvals</span><span className="text-[13px] text-ink-2">{SPECIALIST_VS_WORKFLOW.cost}</span></div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-6">
          {can(principal, "run.start") && <StartTask ws={ws} agents={startable.map((a) => ({ key: a.key, name: a.displayName, description: a.description, strategy: a.strategy, maxCredits: a.budget.maxCredits }))} projects={projects.map((p) => ({ id: p.id, name: p.name }))} team={team.filter((m: any) => m.enabled).map((m: any) => ({ key: m.agent_key, name: m.display_name }))} />}
          <Section title="Threads" description="Conversations with an agent or the team. Each message starts a run.">
            {threads.length ? (
              <ul className="card divide-y divide-line">
                {threads.map((t: any) => (
                  <li key={t.id}><Link href={`/app/agents/${t.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2">
                    <span className="flex min-w-0 flex-1 flex-col"><span className="title-card truncate">{t.title}</span><span className="caption">{t.kind === "team" ? "Team channel" : "Direct"} · {t.message_count} messages · {timeAgo(t.updated_at)}</span></span>
                    {t.last_status && <StatusPill status={t.last_status} />}
                  </Link></li>
                ))}
              </ul>
            ) : <EmptyState compact title="No threads yet" description="Start a task above. The thread keeps the conversation and every run it triggered." />}
          </Section>
          <Link href="/app/agents/tasks" id="tasks" className="card flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-2">
            <span className="flex flex-col"><span className="title-card">Tasks</span><span className="caption">{tasks.filter((t: any) => t.status !== "done").length} open · follow-up work your agents proposed or you assigned</span></span>
            <span className="text-[13px] font-medium text-spruce">Open tasks →</span>
          </Link>
        </div>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title="Running now" meta={active.length ? `${active.length} active` : "Nothing running"} />
            {active.length ? <ul className="divide-y divide-line">{active.map((r) => <li key={r.id}><Link href={`/app/runs/${r.id}`} className="flex items-center justify-between gap-2 px-4 py-2.5 text-[13px] hover:bg-surface-2"><span className="truncate">{getAgent(r.agent_key)?.displayName}</span><StatusPill status={r.status} /></Link></li>)}</ul>
              : <p className="caption p-4">Runs appear here while they work.</p>}
          </Card>
          <TeamEditor ws={ws} members={team.map((m: any) => ({ id: m.id, key: m.agent_key, name: m.display_name, focus: m.focus_note, enabled: m.enabled }))} canEdit={can(principal, "workspace.update")} />
        </div>
      </div>

      <Disclosure title="Agents built into Aitherly" summary={`${registry.filter((a) => a.startableVia !== "internal").length} agents, what each one does, the tools it may use and when it asks for approval`}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {registry.filter((a) => a.startableVia !== "internal").map((a) => (
            <Card key={a.key} className="flex flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <span className="title-card">{a.displayName}</span>
                {a.startableVia === "api" ? <Badge tone="spruce">Start it here</Badge> : <Badge>{MODULE_LABEL[a.module] ?? "In your workspace"}</Badge>}
              </div>
              <p className="text-[13px] text-ink-2">{a.description}</p>
              {a.tools.length > 0 && (
                <ul className="flex flex-col gap-2 border-t border-line pt-3">
                  {a.tools.map((t) => { const info = toolInfo(t); const Icon = info.icon; return (
                    <li key={t} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border border-line bg-paper-2"><Icon className="size-3.5 text-spruce" /></span>
                      <span className="flex min-w-0 flex-col"><span className="text-[13px] font-medium">{info.title}</span><span className="caption">{info.description}</span></span>
                    </li>); })}
                </ul>
              )}
              <p className="mt-auto text-[12px] text-muted">{a.approvalPolicy.requireFor.length ? "Asks for your approval before publishing or sending anything." : "Works within your credit budget."}</p>
            </Card>
          ))}
        </div>
      </Disclosure>
    </div>
  );
}
