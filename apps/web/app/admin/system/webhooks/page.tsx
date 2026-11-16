import Link from "next/link";
import { PageTitle, Panel, DataTable, StatusPill, Pager, Note, fmt, withParams } from "@/components/admin/kit";
import { adminPage, adminRead, pageParams, sp1, type SearchParams } from "@/lib/server/admin";

export const metadata = { title: "Webhooks" };

export default async function Webhooks({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const a = await adminPage("view_finance");
  const sp = await searchParams; const outcome = sp1(sp.outcome);
  const { page, limit, offset } = pageParams(sp, 50);
  const rows = await adminRead(a, "webhooks", (tx, api) => api.webhooks(tx, outcome || null, limit, offset));
  return (
    <>
      <PageTitle title="Webhooks" description="Signed payment notifications received from the provider. Each event ID is processed once; repeat deliveries are rejected on arrival." />
      <div className="flex flex-wrap gap-1.5">{[["", "All"], ["unprocessed", "Unprocessed"]].map(([v, l]) => <Link key={v} href={withParams("/admin/system/webhooks", sp, { outcome: v || null, page: null })} className={outcome === v ? "rounded-full border border-spruce/40 bg-spruce/10 px-3 py-1 text-xs text-spruce" : "rounded-full border px-3 py-1 text-xs text-muted-foreground hover:text-foreground"}>{l}</Link>)}</div>
      <div className="overflow-hidden rounded-xl border"><Panel flush>
        <DataTable rows={rows} rowKey={(w: any) => `${w.provider}-${w.event_id}`} minWidth={980} empty="No webhook events received yet." columns={[
          { key: "p", label: "Provider", render: (w: any) => <span className="flex flex-col"><span>{w.provider}</span><span className="text-xs text-muted-foreground">{w.mode ?? ""}</span></span> },
          { key: "t", label: "Event", render: (w: any) => <span className="font-mono text-xs">{w.type}</span> },
          { key: "r", label: "Received", render: (w: any) => fmt.dateTime(w.received_at) },
          { key: "s", label: "Processing", render: (w: any) => (w.processed_at ? <StatusPill status="processed" /> : <StatusPill status="unprocessed" />) },
          { key: "o", label: "Outcome", render: (w: any) => <span className="line-clamp-1 text-xs text-muted-foreground">{w.outcome ?? "–"}</span> },
          { key: "x", label: "Transaction", render: (w: any) => (w.reference ? <Link className="font-mono text-xs hover:underline" href={`/admin/payments/${encodeURIComponent(w.reference)}`}>{w.reference}</Link> : "–") },
          { key: "w", label: "Workspace", render: (w: any) => w.workspace_name ?? "–" },
        ]} />
        <Pager page={page} total={Number(rows[0]?.total ?? 0)} size={limit} href={(p) => withParams("/admin/system/webhooks", sp, { page: p })} />
      </Panel></div>
      <Note>There is no replay button. A failed event is retried by the provider itself, and processing is idempotent by reference, so a retry can never double-grant credits or subscriptions. Signing secrets are never shown.</Note>
    </>
  );
}
