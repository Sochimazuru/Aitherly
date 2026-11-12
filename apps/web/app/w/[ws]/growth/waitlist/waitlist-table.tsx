"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DownloadSimple, Trash, UserMinus, UsersThree } from "@phosphor-icons/react";
import { Badge, EmptyState, timeAgo } from "@/components/ui";
import { Button, Dialog, Input, Segmented, useToast } from "@/components/ui/client";
import { api } from "@/lib/client/api";

interface Entry { id: string; email: string; name: string | null; status: string; consent: string; consented_at: string; created_at: string; page: string; page_id: string }

export function WaitlistTable({ ws, entries, canWrite }: { ws: string; entries: Entry[]; canWrite: boolean }) {
  const [filter, setFilter] = useState<"subscribed" | "all">("subscribed");
  const [q, setQ] = useState("");
  const [erase, setErase] = useState<Entry | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();
  const rows = useMemo(() => entries.filter((e) => (filter === "all" || e.status === filter) && (!q || `${e.email} ${e.name ?? ""} ${e.page}`.toLowerCase().includes(q.toLowerCase()))), [entries, filter, q]);

  async function act(e: Entry, what: "unsubscribe" | "erase") {
    setBusy(true);
    try {
      await api(`/api/v1/w/${ws}/growth/entries/${e.id}`, { method: what === "erase" ? "DELETE" : "POST" });
      toast({ tone: "success", text: what === "erase" ? "Entry erased" : "Unsubscribed and added to the suppression list" });
      setErase(null); router.refresh();
    } catch (err) { toast({ tone: "error", text: (err as Error).message }); } finally { setBusy(false); }
  }
  function exportCsv() {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = [["email", "name", "page", "status", "consented_at", "consent_text"].join(",")]
      .concat(rows.map((e) => [e.email, e.name ?? "", e.page, e.status, e.consented_at, e.consent].map(esc).join(",")));
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "waitlist.csv" });
    a.click(); URL.revokeObjectURL(url);
    toast({ tone: "success", text: `Exported ${rows.length} ${rows.length === 1 ? "entry" : "entries"}` });
  }

  if (!entries.length) return <EmptyState icon={<UsersThree size={18} />} title="No one on the waitlist yet" description="People appear here after they opt in on a published landing page. Nobody is added any other way."
    action={<Link href="/app/growth/sites" className="text-sm font-medium text-ink underline underline-offset-4">Go to landing pages</Link>} />;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label="Show" value={filter} onChange={setFilter} options={[{ value: "subscribed", label: "Subscribed" }, { value: "all", label: "Everyone" }]} />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search email, name or page" aria-label="Search the waitlist" className="h-8 w-full sm:w-64" />
        </div>
        <Button variant="secondary" size="sm" onClick={exportCsv} disabled={!rows.length}><DownloadSimple size={15} />Export CSV</Button>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-[13px]">
          <thead><tr className="border-b border-line text-left text-[12px] text-faint"><th scope="col" className="px-4 py-2 font-medium">Person</th><th scope="col" className="px-4 py-2 font-medium">Page</th><th scope="col" className="px-4 py-2 font-medium">Consent</th><th scope="col" className="px-4 py-2 font-medium">Status</th><th scope="col" className="px-4 py-2"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-2.5"><span className="flex flex-col"><span className="text-ink">{e.email}</span>{e.name && <span className="caption">{e.name}</span>}</span></td>
                <td className="px-4 py-2.5"><Link href={`/app/growth/pages/${e.page_id}`} className="text-ink-2 hover:underline">{e.page}</Link></td>
                <td className="max-w-[260px] px-4 py-2.5"><span className="line-clamp-2 text-muted" title={e.consent}>{e.consent}</span><span className="caption">{timeAgo(e.consented_at)}</span></td>
                <td className="px-4 py-2.5"><Badge tone={e.status === "subscribed" ? "spruce" : "neutral"}>{e.status}</Badge></td>
                <td className="px-4 py-2.5 text-right">{canWrite && <span className="inline-flex gap-1">
                  {e.status === "subscribed" && <Button size="sm" variant="ghost" onClick={() => act(e, "unsubscribe")} disabled={busy}><UserMinus size={14} />Unsubscribe</Button>}
                  <Button size="sm" variant="ghost" onClick={() => setErase(e)} aria-label={`Erase ${e.email}`}><Trash size={14} /></Button></span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="p-4 text-[13px] text-muted">No entries match.</p>}
      </div>
      <p className="caption">{rows.length} shown. Unsubscribing adds the address to a suppression list so it cannot be re-added. Erasing deletes the entry entirely.</p>
      <Dialog open={!!erase} onClose={() => setErase(null)} title="Erase this entry?" description={erase ? `${erase.email} will be deleted from the waitlist. This cannot be undone.` : ""}
        footer={<><Button variant="ghost" onClick={() => setErase(null)}>Cancel</Button><Button variant="danger" loading={busy} onClick={() => erase && act(erase, "erase")}>Erase</Button></>}>
        <p className="text-[13px] text-muted">Use this for data deletion requests. To stop contacting someone but remember not to re-add them, unsubscribe instead.</p>
      </Dialog>
    </div>
  );
}
