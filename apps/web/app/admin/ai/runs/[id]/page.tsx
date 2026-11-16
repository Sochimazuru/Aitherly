import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { PageTitle, Panel, DataTable, StatusPill, Note, fmt } from "@/components/admin/kit";
import { adminPage, adminRead, agentInfo } from "@/lib/server/admin";
import { toolInfo } from "@/lib/agent-tools";

export const metadata = { title: "Run" };

export default async function RunDetail({ params }: { params: Promise<{ id: string }> }) {
  const a = await adminPage("view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await adminRead(a, `run:${id}`, (tx, api) => api.runDetail(tx, id));
  if (!d) notFound();
  const r = d.run; const info = agentInfo(r.agent_key);
  const cost = (d.usage ?? []).reduce((s: number, u: any) => s + Number(u.cost_usd_micros ?? 0), 0);
  const tech = a.permissions.has("view_diagnostics");
  return (
    <>
      <Link href="/admin/ai/runs" className="inline-flex w-fit items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"><ArrowLeftIcon className="size-3.5" />Workflow monitoring</Link>
      <PageTitle title={info.name} description={<span className="flex flex-wrap items-center gap-2"><StatusPill status={r.status} /><span>{info.module}</span><span>· {r.workspace_name ?? "–"}</span>{r.error_code && <span className="text-ember">· {r.error_code}</span>}</span>} />
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-3">
        <Panel title="Summary">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
            <dt className="text-muted-foreground">Started</dt><dd>{fmt.dateTime(r.created_at)} via {r.started_via}</dd>
            <dt className="text-muted-foreground">Finished</dt><dd>{fmt.dateTime(r.finished_at)}</dd>
            <dt className="text-muted-foreground">Duration</dt><dd>{r.finished_at ? fmt.ms(new Date(r.finished_at).getTime() - new Date(r.started_at ?? r.created_at).getTime()) : "–"}</dd>
            <dt className="text-muted-foreground">Attempt</dt><dd>{r.attempt}{r.retry_of ? <> · retry of <Link className="underline" href={`/admin/ai/runs/${r.retry_of}`}>earlier run</Link></> : ""}</dd>
            <dt className="text-muted-foreground">Credits</dt><dd>{fmt.int(r.credits_consumed)} used of {fmt.int(r.credits_held)} held</dd>
            <dt className="text-muted-foreground">Model cost</dt><dd>{fmt.usdMicros(cost, 4)}</dd>
            <dt className="text-muted-foreground">Key</dt><dd>{r.key_source === "byok" ? "Customer's own key" : "Platform"}</dd>
            {r.error_category && <><dt className="text-muted-foreground">Error category</dt><dd className="text-ember">{r.error_category}</dd></>}
            {tech && <><dt className="text-muted-foreground">Registry</dt><dd className="font-mono text-[11px] text-muted-foreground">{r.agent_key} v{r.agent_version}</dd></>}
          </dl>
        </Panel>
        <Panel title="Timeline" description="Steps in order; content is not shown" flush className="lg:col-span-2">
          <DataTable rows={d.steps ?? []} minWidth={560} rowKey={(s: any) => String(s.seq)} empty="No steps recorded." columns={[
            { key: "n", label: "#", render: (s: any) => s.seq },
            { key: "s", label: "Step", render: (s: any) => <span className="flex flex-col"><span>{s.name}</span><span className="text-xs text-muted-foreground">{s.kind}{s.provider ? ` · ${s.provider}` : ""}</span></span> },
            { key: "st", label: "Status", render: (s: any) => <StatusPill status={s.status} /> },
            { key: "t", label: "Tokens", align: "right", render: (s: any) => (s.tokens_in || s.tokens_out ? `${fmt.int(s.tokens_in)} / ${fmt.int(s.tokens_out)}` : "–") },
            { key: "d", label: "Time", align: "right", render: (s: any) => (s.finished_at ? fmt.ms(new Date(s.finished_at).getTime() - new Date(s.started_at).getTime()) : "–") },
          ]} />
        </Panel>
        <Panel title="Actions taken" flush>
          <DataTable rows={d.tools ?? []} minWidth={320} rowKey={(t: any, i) => `${t.tool_key}-${i}`} empty="No tool calls." columns={[
            { key: "t", label: "Action", render: (t: any) => toolInfo(t.tool_key).title },
            { key: "s", label: "Status", render: (t: any) => <StatusPill status={t.status} /> },
          ]} />
        </Panel>
        <Panel title="Approvals" flush>
          <DataTable rows={d.approvals ?? []} minWidth={320} rowKey={(t: any, i) => `${t.tool_key}-${i}`} empty="No approvals needed." columns={[
            { key: "t", label: "For", render: (t: any) => toolInfo(t.tool_key).title },
            { key: "s", label: "Decision", render: (t: any) => <StatusPill status={t.status} /> },
            { key: "d", label: "Decided", render: (t: any) => fmt.dateTime(t.decided_at) },
          ]} />
        </Panel>
        <Panel title="Model usage" flush>
          <DataTable rows={d.usage ?? []} minWidth={360} rowKey={(u: any, i) => `${u.at}-${i}`} empty="No model calls." columns={[
            { key: "m", label: "Model", render: (u: any) => <span className="font-mono text-[11px]">{u.model}{u.mock ? " (mock)" : ""}</span> },
            { key: "t", label: "Tokens", align: "right", render: (u: any) => `${fmt.int(u.tokens_in)} / ${fmt.int(u.tokens_out)}` },
            { key: "c", label: "Cost", align: "right", render: (u: any) => <span title={u.cost_source}>{fmt.usdMicros(u.cost_usd_micros, 4)}{u.cost_source === "price_table" ? "*" : ""}</span> },
          ]} />
        </Panel>
      </div>
      {(d.retries ?? []).length > 0 && <Note>Retried as: {(d.retries as any[]).map((x) => <Link key={x.id} className="mr-2 underline" href={`/admin/ai/runs/${x.id}`}>{fmt.dateTime(x.created_at)} ({x.status})</Link>)}</Note>}
      <Note>* estimated from the model price table. Prompts, inputs, outputs and tool arguments are deliberately not available here to protect customer privacy.</Note>
    </>
  );
}
