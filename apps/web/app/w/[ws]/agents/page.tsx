import type { Metadata } from "next";
import Link from "next/link";
import { can, listProjects } from "@aitherly/core";
import { getAgent, listThreads, listRuns } from "@aitherly/infra";
import { agentsService } from "@aitherly/module-agents";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Section, StatusPill, timeAgo, ButtonLink } from "@/components/ui";
import { toolInfo } from "@/lib/agent-tools";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { StartTask, TeamEditor, TaskBoard } from "./agents-client";

const MODULE_LABEL: Record<string, string> = { founder: "In Founder Intelligence", design: "In Design Studio", growth: "In Growth", agents: "In AI Agents" };

export const metadata: Metadata = { title: "Agents" };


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
      <PageHeader eyebrow="Module" title="Agents" description="Start tasks, follow them live and keep the results. Every run goes through the same engine: credits are held up front, consequential actions wait for approval, and you can stop or retry any run."
        actions={<><ButtonLink href={`/app/runs`} variant="ghost">Run history</ButtonLink><ButtonLink href={`/app/agents/specialists`} variant="secondary">Specialists</ButtonLink><ButtonLink href={`/app/agents/workflows`} variant="primary">Workflows</ButtonLink></>} />
      <Link href="/app/agents/workflows?preset=first_customer_launch" className="card flex flex-col gap-1 border-spruce/40 p-4 transition-colors hover:border-spruce sm:flex-row sm:items-center sm:justify-between">
        <span className="flex flex-col gap-0.5"><span className="text-[14.5px] font-semibold">First Customer Launch</span><span className="text-[13px] text-ink-2">The recommended workflow for a new venture: a small team of specialists from validation to your first outreach. See the plan and the cost before it starts.</span></span>
        <span className="shrink-0 text-[13px] font-medium text-spruce">Plan it →</span>
      </Link>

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
          <div id="tasks" className="scroll-mt-6" />
          <TaskBoard ws={ws} tasks={tasks.map((t: any) => ({ id: t.id, title: t.title, status: t.status, assignee: t.assignee_agent, fromRun: t.created_by_run_id, created_at: t.created_at }))} canWrite={can(principal, "project.write")} />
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

      <Section title="Your specialists" description="The AI specialists that work inside Aitherly. Each one has a clear job, works within your credits and asks you before anything important happens.">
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
      </Section>
    </div>
  );
}
