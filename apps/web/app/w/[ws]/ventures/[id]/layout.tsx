import { getProject } from "@aitherly/core";
import { Badge, PageHeader } from "@/components/ui";
import { Tabs } from "@/components/tabs";
import { requireWorkspace, wsPage } from "@/lib/server/auth";
import { ventureProgress } from "@/lib/server/insights";

export default async function VentureLayout({ children, params }: { children: React.ReactNode; params: Promise<{ ws: string; id: string }> }) {
  const { ws, id } = await params;
  const { principal } = await requireWorkspace(ws);
  const project = await wsPage(principal, "app_core", (tx) => getProject(tx, id));
  const prog = await ventureProgress(principal, id);
  const base = `/w/${ws}/ventures/${id}`;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={<a href={`/w/${ws}/ventures`} className="hover:text-ink">Ventures</a>} title={project.name} description={project.tagline || undefined}
        actions={<div className="flex items-center gap-2"><Badge>{prog.stage}</Badge>{prog.verdict && <Badge tone={prog.verdict === "Profitable" ? "spruce" : "amber"}>Verdict: {prog.verdict}</Badge>}</div>}>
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
