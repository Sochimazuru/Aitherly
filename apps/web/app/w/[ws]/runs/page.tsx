import type { Metadata } from "next";
import Link from "next/link";
import { getAgent, listRuns } from "@aitherly/infra";
import { listProjects } from "@aitherly/core";
import { Credits, EmptyState, PageHeader, StatusPill, timeAgo } from "@/components/ui";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { RunFilters } from "./filters";

export const metadata: Metadata = { title: "Run history" };

export default async function Runs({ params, searchParams }: { params: Promise<{ ws: string }>; searchParams: Promise<{ status?: string; module?: string }> }) {
  const { ws } = await params;
  const sp = await searchParams;
  const { principal } = await requireWorkspace(ws);
  const runs = await wsTx(principal, "app_runtime", (tx) => listRuns(tx, { status: sp.status || undefined, agentPrefix: sp.module ? `${sp.module}.` : undefined, limit: 100 }));
  const projects = new Map((await wsTx(principal, "app_core", (tx) => listProjects(tx, true))).map((p) => [p.id, p.name]));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={<Link href={`/w/${ws}/agents`} className="hover:text-ink">Agents</Link>} title="Run history" description="Every agent run in this workspace, with its status, cost and the work it produced." actions={<RunFilters />} />
      {runs.length ? (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead><tr className="border-b border-line bg-surface-2 text-left text-[12px] text-muted"><th className="px-4 py-2 font-medium">Agent</th><th className="px-2 font-medium">Venture</th><th className="px-2 font-medium">Status</th><th className="px-2 text-right font-medium">Credits</th><th className="px-2 text-right font-medium">Children</th><th className="px-4 text-right font-medium">Started</th></tr></thead>
            <tbody className="divide-y divide-line">
              {runs.map((r) => (
                <tr key={r.id} className="transition-colors hover:bg-surface-2">
                  <td className="px-4 py-2.5"><Link href={`/w/${ws}/runs/${r.id}`} className="font-medium text-ink hover:underline">{getAgent(r.agent_key)?.displayName ?? r.agent_key}</Link><div className="mono text-[11px] text-faint">{r.agent_key}</div></td>
                  <td className="px-2 text-ink-2">{r.project_id ? projects.get(r.project_id) : "Workspace"}</td>
                  <td className="px-2"><StatusPill status={r.status} /></td>
                  <td className="px-2 text-right"><Credits value={r.credits_consumed} /><div className="caption">held {r.credits_held}</div></td>
                  <td className="mono px-2 text-right text-ink-2">{r.child_count || "–"}</td>
                  <td className="px-4 text-right text-muted">{timeAgo(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <EmptyState title="No runs match" description="Start an agent task from the Agents workspace, or clear the filters." />}
    </div>
  );
}
