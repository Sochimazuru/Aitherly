import type { Metadata } from "next";
import { can, listProjects } from "@aitherly/core";
import { directoryRows, enabledSpecialists, planWorkflow, PRESETS } from "@aitherly/module-agents";
import { billing } from "@aitherly/core";
import { PageHeader, ButtonLink } from "@/components/ui";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { WorkflowBuilder } from "./builder-client";

export const metadata: Metadata = { title: "Workflows" };

export default async function Workflows({ params, searchParams }: { params: Promise<{ ws: string }>; searchParams: Promise<{ preset?: string; project?: string }> }) {
  const { ws } = await params;
  const sp = await searchParams;
  const { principal } = await requireWorkspace(ws);
  const projects = await wsTx(principal, "app_core", (tx) => listProjects(tx));
  const enabled = await wsTx(principal, "app_agents", (tx) => enabledSpecialists(tx));
  const balance = await wsTx(principal, "app_billing", (tx) => billing.balance(tx));
  const presets = PRESETS.map((p) => ({ id: p.id, name: p.name, summary: p.summary, recommendedFor: p.recommendedFor, recommended: !!p.recommended, stages: p.stages.length, estimate: planWorkflow(p.id, { hasProject: true }).credits.total }));
  const initialId = presets.some((p) => p.id === sp.preset) ? sp.preset! : "first_customer_launch";
  const addable = directoryRows().filter((r) => enabled.has(r.id)).map((r) => ({ id: r.id, name: r.name, category: r.categoryLabel, credits: r.credits }));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="AI Agents" title="Workflows"
        description="Choose a goal, see exactly which specialists take part, what each delivers and what it costs, then start. Switch steps off or add specialists; you never need the whole team."
        actions={<ButtonLink href="/app/agents/specialists" variant="secondary">All specialists</ButtonLink>} />
      <WorkflowBuilder ws={ws} presets={presets} initialPresetId={initialId} initialPlan={planWorkflow(initialId, { hasProject: projects.length > 0 })}
        projects={projects.map((p: any) => ({ id: p.id, name: p.name }))} initialProject={projects.some((p: any) => p.id === sp.project) ? sp.project! : projects[0]?.id ?? ""}
        addable={addable} available={balance.available} canRun={can(principal, "run.start")} />
    </div>
  );
}
