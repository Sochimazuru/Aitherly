import type { Metadata } from "next";
import Link from "next/link";
import { Stamp } from "@/components/icons";
import { can, listAudit } from "@aitherly/core";
import { getAgent, listApprovals } from "@aitherly/infra";
import { Badge, Card, Disclosure, EmptyState, PageHeader, Section, timeAgo } from "@/components/ui";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { Decide } from "./decide";

export const metadata: Metadata = { title: "Approvals" };

const PERM: Record<string, string> = { publish: "Publish", external_message: "External message", spend: "Spend money" };
/** Why each permission needs a person, and what happens on approve / reject. Shown on every request, never hidden. */
const WHY: Record<string, { why: string; approve: string; reject: string }> = {
  publish: { why: "It makes something public under your name.", approve: "The agent publishes it and the run continues.", reject: "Nothing is published; the run records your decision and stops this action." },
  external_message: { why: "It reaches people outside your workspace.", approve: "The message is prepared or sent as described, and the run continues.", reject: "Nothing is sent; the run records your decision." },
  spend: { why: "It uses money or credits beyond what is already held.", approve: "The spend goes ahead as described, and the run continues.", reject: "Nothing is spent; the run records your decision." },
};
const DEFAULT_WHY = { why: "This action has consequences outside the agent's own work.", approve: "The agent carries out the action as described and the run continues.", reject: "The action does not happen; the run records your decision." };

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
      <PageHeader {...intro("approvals")} />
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
                    {(() => { const w = WHY[a.permission] ?? DEFAULT_WHY; const cr = Number(a.proposed?.estimatedCredits ?? a.proposed?.estimated_credits ?? NaN); return (
                      <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 rounded-lg bg-surface-2 px-3 py-2.5 text-[12.5px] sm:grid-cols-[max-content_1fr]" data-testid="approval-consequence">
                        <dt className="text-muted">Why it needs you</dt><dd className="text-ink-2">{w.why}</dd>
                        <dt className="text-muted">If you approve</dt><dd className="text-ink-2">{w.approve}</dd>
                        <dt className="text-muted">If you reject</dt><dd className="text-ink-2">{w.reject}</dd>
                        <dt className="text-muted">Credits</dt><dd className="text-ink-2">{Number.isFinite(cr) ? `About ${cr} credits, held when the work starts and settled for actual use.` : "No extra credits beyond what the run already holds."}</dd>
                      </dl>); })()}
                    <div className="flex flex-wrap gap-3 text-[12.5px] text-muted"><Link href={`/app/runs/${a.run_id}`} className="underline underline-offset-2 hover:text-ink">View the run</Link></div>
                    {a.proposed && Object.keys(a.proposed).length > 0 && (
                      <details className="text-[12.5px]"><summary className="cursor-pointer text-muted hover:text-ink">Technical details (tool <span className="mono">{a.tool_key}</span> and its exact input)</summary>
                        <pre className="mono mt-2 overflow-x-auto rounded-lg bg-surface-2 px-3 py-2 text-[12px] text-ink-2">{JSON.stringify(a.proposed, null, 1)}</pre></details>)}
                  </div>
                  {canDecide && <Decide ws={ws} id={a.id} />}
                </Card>
              </li>
            ))}
          </ul>
        ) : <EmptyState icon={<Stamp size={18} />} title="Nothing waiting" description="When an agent wants to publish a page or take another consequential action, the request appears here." />}
      </Section>
      {decided.length > 0 && (
        <Disclosure title={`Decided (${decided.length})`} summary="Earlier requests, who decided them and when">
          <div className="-my-3 divide-y divide-line">
            {decided.map((a: any) => (
              <div key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13px]">
                <Badge tone={a.status === "approved" ? "spruce" : a.status === "rejected" ? "danger" : "neutral"}>{a.status}</Badge>
                <span className="min-w-0 flex-1 truncate text-ink-2">{a.summary}</span>
                <span className="caption">{a.decided_by_name ? `${a.decided_by_name} · ` : ""}{timeAgo(a.decided_at ?? a.created_at)}</span>
                <Link href={`/app/runs/${a.run_id}`} className="text-[12.5px] text-muted underline underline-offset-2">Run</Link>
              </div>
            ))}
          </div>
        </Disclosure>
      )}
      {audit.length > 0 && (
        <Disclosure title="Audit trail" summary="Insert-only record of every decision, newest first">
          <ul className="divide-y divide-line">{audit.map((e: any) => <li key={e.id} className="flex gap-3 py-2 text-[12.5px]"><span className="mono text-ink-2">{e.action}</span><span className="caption ml-auto">{timeAgo(e.at)}</span></li>)}</ul>
        </Disclosure>
      )}
    </div>
  );
}
