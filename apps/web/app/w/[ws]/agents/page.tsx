import type { Metadata } from "next";
import Link from "next/link";
import { can, listProjects } from "@aitherly/core";
import { getAgent, listThreads, listRuns } from "@aitherly/infra";
import { agentsService } from "@aitherly/module-agents";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Section, StatusPill, timeAgo, ButtonLink } from "@/components/ui";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { StartTask, TeamEditor, TaskBoard } from "./agents-client";

export const metadata: Metadata = { title: "Agents" };

const STRATEGY: Record<string, string> = { single: "Single agent", router: "Router", fanout: "Fan-out", handoff: "Hand-off", pipeline: "Pipeline" };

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
        actions={<ButtonLink href={`/app/runs`} variant="secondary">Run history</ButtonLink>} />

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

      <Section title="Agent registry" description="Defined in code and mirrored to the database at deploy. Workspaces can rename team members and switch them off, but never change their prompts or tools.">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {registry.map((a) => (
            <Card key={a.key} className="flex flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col"><span className="title-card">{a.displayName}</span><span className="mono truncate text-[11px] text-faint">{a.key} · v{a.version}</span></div>
                <Badge tone={a.startableVia === "api" ? "spruce" : a.startableVia === "module" ? "neutral" : "slate"}>{a.startableVia === "api" ? "Startable here" : a.startableVia === "module" ? `From ${a.module}` : "Internal"}</Badge>
              </div>
              <p className="text-[13px] text-ink-2">{a.description}</p>
              <div className="flex flex-wrap gap-1.5">{a.capabilities.map((c) => <Badge key={c}>{c}</Badge>)}</div>
              <dl className="grid grid-cols-3 gap-2 border-t border-line pt-3 text-[12px]">
                <div><dt className="text-muted">Pattern</dt><dd className="text-ink-2">{STRATEGY[a.strategy]}</dd></div>
                <div><dt className="text-muted">Budget</dt><dd className="mono text-ink-2">{a.budget.maxCredits} cr</dd></div>
                <div><dt className="text-muted">Approval for</dt><dd className="text-ink-2">{a.approvalPolicy.requireFor.length ? a.approvalPolicy.requireFor.join(", ").replace("external_message", "messages") : "none"}</dd></div>
              </dl>
              {a.tools.length > 0 && <p className="mono text-[11px] text-muted">tools: {a.tools.join(", ")}</p>}
            </Card>
          ))}
        </div>
      </Section>
    </div>
  );
}
