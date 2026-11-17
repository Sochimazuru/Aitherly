import type { Metadata } from "next";
import { can, listProjects } from "@aitherly/core";
import { CATEGORIES, catalogueStats, directoryRows, enabledSpecialists, PRESETS, CATALOGUE_SOURCE } from "@aitherly/module-agents";
import { PageHeader, ButtonLink } from "@/components/ui";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { SpecialistDirectory } from "./directory-client";

export const metadata: Metadata = { title: "Specialists" };

export default async function Specialists({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const enabled = await wsTx(principal, "app_agents", (tx) => enabledSpecialists(tx));
  const projects = await wsTx(principal, "app_core", (tx) => listProjects(tx));
  // Which workflows use each specialist, for the details view.
  const inPresets: Record<string, string[]> = {};
  for (const p of PRESETS) for (const st of p.stages) for (const step of st.steps) {
    if (step.kind !== "specialist") continue;
    const list = (inPresets[step.id] ??= []);
    if (!list.includes(p.name)) list.push(p.name);
  }
  const rows = directoryRows().map((r) => ({ ...r, enabled: enabled.has(r.id), presets: inPresets[r.id] ?? [] }));
  const stats = catalogueStats();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader {...intro("specialists", { description: `${stats.total} specialists your agents can call on, from market research to accessibility. You never need all of them: the team channel and workflows pick the few that fit, and you can switch any of them off.` })}
        actions={<ButtonLink href="/app/agents/workflows" variant="primary">Plan a workflow</ButtonLink>} />
      <SpecialistDirectory ws={ws} rows={rows} categories={CATEGORIES} canManage={can(principal, "workspace.update")} canRun={can(principal, "run.start")}
        projects={projects.map((p: any) => ({ id: p.id, name: p.name }))} attribution={{ repository: CATALOGUE_SOURCE.repository, commit: CATALOGUE_SOURCE.commit.slice(0, 7), license: CATALOGUE_SOURCE.license }} />
    </div>
  );
}
