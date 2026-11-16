import { getProject } from "@aitherly/core";
import { Badge, PageHeader } from "@/components/ui";
import { Tabs } from "@/components/tabs";
import { PlaneCta } from "@/components/plane-cta";
import { requireWorkspace, wsPage } from "@/lib/server/auth";
import { ventureProgress } from "@/lib/server/insights";

export default async function VentureLayout({ children, params }: { children: React.ReactNode; params: Promise<{ ws: string; id: string }> }) {
  const { ws, id } = await params;
  const { principal } = await requireWorkspace(ws);
  const project = await wsPage(principal, "app_core", (tx) => getProject(tx, id));
  const prog = await ventureProgress(principal, id);
  const base = `/app/projects/${id}`;
  const next = prog.steps.find((x) => !x.done);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={<span className="flex items-center gap-1.5"><a href={`/app/projects`} className="hover:text-ink">Projects</a><span aria-hidden="true">/</span><span className="text-spruce">Founder Intelligence</span></span>} title={project.name} description={project.tagline || undefined}
        actions={<div className="flex flex-wrap items-center gap-2">
          <Badge>{prog.stage}</Badge>{prog.verdict && <Badge tone={prog.verdict === "Profitable" ? "spruce" : "amber"}>Verdict: {prog.verdict}</Badge>}
          <span className="mono text-[12px] text-muted">{prog.steps.filter((x) => x.done).length}/{prog.steps.length} steps</span>
          {next && <PlaneCta href={next.href === "design" ? "/app/design" : next.href === "growth" ? "/app/growth" : `${base}${next.href}`} label={`Next: ${next.label.replace(/ (written|run|entered|drafted|designed|published)$/, "")}`} hoverLabel="Keep the momentum" />}
        </div>}>
        <Tabs exact={base} items={[
          { href: base, label: "Overview" }, { href: `${base}/validation`, label: "Validation" }, { href: `${base}/panel`, label: "Buyer panel" },
          { href: `${base}/board`, label: "Advisory board" }, { href: `${base}/numbers`, label: "Numbers" }, { href: `${base}/strategy`, label: "Strategy" },
          { href: `${base}/plan`, label: "Business plan" },
        ]} />
      </PageHeader>
      <div className="-mt-2 animate-enter">{children}</div>
    </div>
  );
}
