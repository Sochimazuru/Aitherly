import type { Metadata } from "next";
import Link from "next/link";
import { Stamp } from "@/components/icons";
import { can, listAudit } from "@aitherly/core";
import { getAgent, listApprovals } from "@aitherly/infra";
import { Badge, Card, EmptyState, PageHeader, Section, timeAgo } from "@/components/ui";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { Decide } from "./decide";

export const metadata: Metadata = { title: "Approvals" };

const PERM: Record<string, string> = { publish: "Publish", external_message: "External message", spend: "Spend money" };

export default async function Approvals({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const all = await wsTx(principal, "app_runtime", (tx) => listApprovals(tx));
  const pending = all.filter((a: any) => a.status === "pending");
  const decided = all.filter((a: any) => a.status !== "pending");
  const audit = (await wsTx(principal, "app_core", (tx) => listAudit(tx, 100))).filter((e: any) => e.action.startsWith("approval.")).slice(0, 10);
  const canDecide = can(principal, "approval.decide");
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Approvals" description="Agents pause here before anything consequential: publishing, external messages or spending. Nothing happens until an owner or admin decides." />
      {!canDecide && pending.length > 0 && <div className="rounded-xl border border-line bg-surface-2 px-4 py-3 text-[13px] text-ink-2">Your role can see requests but only owners and admins can decide them.</div>}
      <Section title={`Waiting for a decision (${pending.length})`}>
        {pending.length ? (
          <ul className="flex flex-col gap-3 stagger">
            {pending.map((a: any) => (
              <li key={a.id}>
                <Card className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start" data-testid="approval-card">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-ember-soft text-ember"><Stamp size={18} /></span>
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2"><span className="title-card">{getAgent(a.agent_key)?.displayName ?? a.agent_key}</span><Badge tone="ember">{PERM[a.permission] ?? a.permission}</Badge><span className="caption">{timeAgo(a.created_at)}</span></div>
                    <p className="text-sm text-ink-2">{a.summary}</p>
                    <div className="flex flex-wrap gap-3 text-[12.5px] text-muted"><span>Tool <span className="mono text-ink-2">{a.tool_key}</span></span><Link href={`/w/${ws}/runs/${a.run_id}`} className="underline underline-offset-2 hover:text-ink">View run</Link></div>
                    {a.proposed && Object.keys(a.proposed).length > 0 && <pre className="mono overflow-x-auto rounded-lg bg-surface-2 px-3 py-2 text-[12px] text-ink-2">{JSON.stringify(a.proposed, null, 1)}</pre>}
                  </div>
                  {canDecide && <Decide ws={ws} id={a.id} />}
                </Card>
              </li>
            ))}
          </ul>
        ) : <EmptyState icon={<Stamp size={18} />} title="Nothing waiting" description="When an agent wants to publish a page or take another consequential action, the request appears here." />}
      </Section>
      {decided.length > 0 && (
        <Section title="Decided">
          <div className="card divide-y divide-line">
            {decided.map((a: any) => (
              <div key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13px]">
                <Badge tone={a.status === "approved" ? "spruce" : a.status === "rejected" ? "danger" : "neutral"}>{a.status}</Badge>
                <span className="min-w-0 flex-1 truncate text-ink-2">{a.summary}</span>
                <span className="caption">{a.decided_by_name ? `${a.decided_by_name} · ` : ""}{timeAgo(a.decided_at ?? a.created_at)}</span>
                <Link href={`/w/${ws}/runs/${a.run_id}`} className="text-[12.5px] text-muted underline underline-offset-2">Run</Link>
              </div>
            ))}
          </div>
        </Section>
      )}
      {audit.length > 0 && (
        <Section title="Audit trail" description="Insert-only record of every decision.">
          <ul className="card divide-y divide-line">{audit.map((e: any) => <li key={e.id} className="flex gap-3 px-4 py-2 text-[12.5px]"><span className="mono text-ink-2">{e.action}</span><span className="caption ml-auto">{timeAgo(e.at)}</span></li>)}</ul>
        </Section>
      )}
    </div>
  );
}
