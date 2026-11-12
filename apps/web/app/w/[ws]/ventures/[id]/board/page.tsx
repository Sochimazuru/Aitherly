import { can, getWorkspace } from "@aitherly/core";
import { founder } from "@aitherly/module-founder";
import { ChalkboardTeacher } from "@/components/icons";
import { Badge, Card, EmptyState, Provenance } from "@/components/ui";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { latestRun, isLive } from "@/lib/server/insights";
import { BoardConfig } from "./config";

const STANCE = { back: { label: "Would back it", tone: "spruce" }, conditional: { label: "Conditional", tone: "amber" }, pass: { label: "Pass for now", tone: "ember" } } as const;

export default async function Board({ params }: { params: Promise<{ ws: string; id: string }> }) {
  const { ws, id } = await params;
  const { principal } = await requireWorkspace(ws);
  const reviews = await wsTx(principal, "app_founder", (tx) => founder.boardReviews(tx, id));
  const a = await wsTx(principal, "app_founder", (tx) => founder.latestAnalyses(tx, id));
  const w = await wsTx(principal, "app_core", (tx) => getWorkspace(tx));
  const run = await latestRun(principal, id, "founder.board");
  const lenses = (w.settings?.boardLenses ?? ["economics", "contrarian", "craft"]) as string[];
  return (
    <div className="flex flex-col gap-8">
      <BoardConfig ws={ws} projectId={id} lenses={lenses} canConfigure={can(principal, "workspace.update")} canRun={can(principal, "run.start")} liveRunId={run && isLive(run.status) ? run.id : null} />
      {a.board_synthesis && (
        <div className="card flex flex-col gap-2 p-4"><div className="flex items-center justify-between"><span className="title-card">Synthesis</span><Provenance kind="ai_generated" /></div>
          <p className="text-sm text-ink-2"><span className="mono font-medium text-ink">{a.board_synthesis.content.backing} of {a.board_synthesis.content.total}</span> lenses back the venture. {a.board_synthesis.content.text}</p></div>
      )}
      {reviews.length ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 stagger">
          {reviews.map((r: any) => {
            const st = STANCE[r.stance as keyof typeof STANCE];
            return (
              <Card key={r.id} className="flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2"><div className="flex flex-col"><span className="eyebrow">Lens</span><span className="title-card">{r.lens_name}</span></div><Badge tone={st.tone}>{st.label}</Badge></div>
                <p className="text-[13px] text-ink-2">{r.summary}</p>
                <ul className="flex flex-col gap-2 border-t border-line pt-3 text-[13px] text-ink-2">{r.points.map((p: string, i: number) => <li key={i} className="flex gap-2"><span className="mono text-faint">{i + 1}</span>{p}</li>)}</ul>
                <Provenance kind="ai_generated" className="self-start" />
              </Card>
            );
          })}
        </div>
      ) : <EmptyState icon={<ChalkboardTeacher size={18} />} title="The board has not met yet" description="Each lens is an analytical perspective, not a real person. Lenses run in parallel and each one records a stance." />}
    </div>
  );
}
