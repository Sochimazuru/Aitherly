import type { Metadata } from "next";
import Link from "next/link";
import { can, notFound } from "@aitherly/core";
import { getAgent, getRun, listEvents, runChildren, runSteps, runToolCalls } from "@aitherly/infra";
import { Badge, Card, CardHeader, Credits, KeyValue, PageHeader, StatusPill, timeAgo } from "@/components/ui";
import { intro } from "@/lib/sections";
import { RunLive } from "@/components/run-live";
import { stepDoneLabel } from "@/lib/run-labels";
import { toolInfo } from "@/lib/agent-tools";
import { requireWorkspace, wsPage } from "@/lib/server/auth";
import { RunControls } from "./controls";
import { WorkflowPanel } from "./workflow-panel";
import { getSpecialist } from "@aitherly/module-agents";

export const metadata: Metadata = { title: "Run" };

const fmt = (d: string | null) => (d ? new Date(d).toLocaleString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", day: "numeric", month: "short" }) : "–");

export default async function RunPage({ params }: { params: Promise<{ ws: string; id: string }> }) {
  const { ws, id } = await params;
  const { principal } = await requireWorkspace(ws);
  const d = await wsPage(principal, "app_runtime", async (tx) => {
    const run = await getRun(tx, id);
    return { run, steps: await runSteps(tx, id), tools: await runToolCalls(tx, id), children: await runChildren(tx, id), events: await listEvents(tx, id, 0, 400) };
  });
  if (!d) throw notFound("Run");
  const { run } = d;
  const agent = getAgent(run.agent_key);
  const spec = run.agent_key === "agents.specialist" ? getSpecialist((run.input as any)?.specialistId ?? "") : null;
  const live = !["succeeded", "failed", "cancelled"].includes(run.status);
  const duration = run.started_at && run.finished_at ? `${((new Date(run.finished_at).getTime() - new Date(run.started_at).getTime()) / 1000).toFixed(1)} s` : "–";
  return (
    <div className="flex flex-col gap-6">
      <PageHeader {...intro("activity", { parents: [{ label: "Activity", href: "/app/runs" }], title: spec?.name ?? agent?.displayName ?? run.agent_key, description: spec?.description ?? agent?.description ?? "" })}
        actions={<><StatusPill status={run.status} /><RunControls ws={ws} runId={run.id} status={run.status} canCancel={can(principal, "run.cancel")} canRetry={can(principal, "run.start") && !run.parent_run_id} threadId={run.thread_id} /></>} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="p-4"><KeyValue label="Credits held" value={<Credits value={run.credits_held} />} hint="Reserved when it started" /></Card>
        <Card className="p-4"><KeyValue label="Credits charged" value={<Credits value={run.credits_consumed} />} hint={run.status === "failed" && run.credits_consumed === 0 ? "Fully refunded" : live ? "Settles when it ends" : `${run.credits_held - run.credits_consumed} released`} /></Card>
        <Card className="p-4"><KeyValue label="Key source" value={run.key_source === "byok" ? "Workspace key" : "Platform"} hint={run.key_source === "byok" ? "Billed by your provider" : "Billed in credits"} /></Card>
        <Card className="p-4"><KeyValue label="Duration" value={<span className="mono">{duration}</span>} hint={`Attempt ${run.attempt}`} /></Card>
        <Card className="p-4"><KeyValue label="Specialist" value={spec?.name ?? agent?.displayName ?? "–"} hint={run.started_via === "api" ? "Started by you" : "Started by Aitherly"} /></Card>
      </div>

      {run.agent_key === "agents.workflow" && <WorkflowPanel events={d.events as any} children={d.children as any} live={live} held={run.credits_held} consumed={run.credits_consumed} />}

      {live && <RunLive ws={ws} runId={run.id} title="Live progress" showLink={false} />}
      {run.parent_run_id && <p className="text-[13px] text-muted">Child of <Link className="underline" href={`/app/runs/${run.parent_run_id}`}>a parent run</Link>.</p>}
      {run.error && <div className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-[13px] text-danger"><span className="font-semibold">{run.error.code}</span> · {run.error.message}</div>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Steps" meta="What this work did, in order" />
          {d.steps.length ? (
            <ol className="divide-y divide-line">
              {d.steps.map((s: any) => (
                <li key={s.seq} className="flex items-center gap-3 px-4 py-2 text-[13px]">
                  <span className="mono w-6 text-faint">{s.seq}</span>
                  <span className="min-w-0 flex-1 truncate">{stepDoneLabel(s.name, s.kind)}</span>
                  <span className="mono w-12 text-right text-muted">{s.credits ? `${s.credits} cr` : ""}</span>
                </li>
              ))}
            </ol>
          ) : <p className="p-4 caption">No steps yet.</p>}
        </Card>
        <Card>
          <CardHeader title="Activity" meta="Everything that happened, in order" />
          <ol className="max-h-[420px] divide-y divide-line overflow-y-auto">
            {d.events.filter((e) => e.type !== "partial").map((e) => (
              <li key={e.id} className="flex gap-3 px-4 py-2 text-[12.5px]">
                <span className="mono w-14 shrink-0 text-faint">{fmt(e.at).split(", ").pop()}</span>
                <Badge tone={e.type === "error" ? "danger" : e.type === "approval" ? "ember" : e.type === "status" ? "ink" : "neutral"}>{e.type}</Badge>
                <span className="min-w-0 flex-1 text-ink-2">{e.data.status ?? e.data.text ?? e.data.summary ?? e.data.message ?? e.data.name ?? (e.data.item ? JSON.stringify(e.data.item) : "")}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      {d.tools.length > 0 && (
        <Card>
          <CardHeader title="Actions taken" meta="Important actions wait for your approval" />
          <ul className="divide-y divide-line">
            {d.tools.map((t: any) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-2 text-[13px]">
                {(() => { const info = toolInfo(t.tool_key); const Icon = info.icon; return <span className="flex items-center gap-2"><Icon className="size-4 text-spruce" />{info.title}</span>; })()}
                <Badge tone={t.status === "succeeded" ? "spruce" : t.status === "denied" ? "ember" : t.status === "failed" ? "danger" : "neutral"}>{t.status}</Badge>
                {t.approval_id && <Badge tone="ember">approved</Badge>}
                <span className="caption ml-auto">{fmt(t.finished_at ?? t.created_at)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {d.children.length > 0 && (
        <Card>
          <CardHeader title={`Parallel work (${d.children.length})`} meta="Pieces of this work that ran side by side" />
          <ul className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2 lg:grid-cols-4">
            {d.children.map((c: any) => (
              <li key={c.id} className="bg-surface"><Link href={`/app/runs/${c.id}`} className="flex items-center justify-between gap-2 px-3 py-2 text-[12.5px] hover:bg-surface-2">
                <span className="truncate">{getAgent(c.agent_key)?.displayName}{c.input?.persona?.id ? ` ${c.input.persona.id}` : c.input?.lens ? ` · ${c.input.lens}` : ""}</span><StatusPill status={c.status} /></Link></li>
            ))}
          </ul>
        </Card>
      )}

      {run.output && (
        <Card>
          <CardHeader title="Output" meta="Validated against the agent's output schema" />
          <pre className="mono max-h-80 overflow-auto p-4 text-[12px] leading-5 text-ink-2">{JSON.stringify(run.output, null, 2)}</pre>
        </Card>
      )}
      <p className="caption">Created {timeAgo(run.created_at)} · run id <span className="mono">{run.id}</span></p>
    </div>
  );
}
