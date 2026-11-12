import { can } from "@aitherly/core";
import { founder } from "@aitherly/module-founder";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { NumbersEditor } from "./editor";

export default async function Numbers({ params }: { params: Promise<{ ws: string; id: string }> }) {
  const { ws, id } = await params;
  const { principal } = await requireWorkspace(ws);
  const n = await wsTx(principal, "app_founder", (tx) => founder.latestNumbers(tx, id));
  return <NumbersEditor ws={ws} projectId={id} initial={n?.spec ?? null} version={n?.version ?? 0} canWrite={can(principal, "founder.write")} />;
}
