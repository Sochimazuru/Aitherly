"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

/** Staff actions: blueprint credit grants, academy seats, library publishing, abuse resolution. Every call is audited server-side. */
export function BlueprintAdminActions({ abuse }: { abuse: { id: string; subject: string }[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  async function send(body: Record<string, unknown>) {
    setMsg(null);
    const r = await fetch("/api/v1/admin/blueprint", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? "Saved." : j?.error?.message ?? "Failed."); if (r.ok) router.refresh();
  }
  const field = "h-9 rounded-md border bg-transparent px-2 text-sm";
  const form = (fn: (f: FormData) => Record<string, unknown>) => (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); void send(fn(new FormData(e.currentTarget))); };
  return (
    <div className="grid grid-cols-1 gap-4 rounded-xl border p-4 lg:grid-cols-2">
      <form className="flex flex-col gap-2" onSubmit={form((f) => ({ action: "grant", workspaceId: f.get("ws"), delta: Number(f.get("delta")), note: f.get("note") }))}>
        <strong className="text-sm">Grant blueprint credits</strong>
        <input name="ws" placeholder="Workspace ID (Admin → Workspaces, click to copy)" className={field} required /><input name="delta" type="number" step="0.5" placeholder="Credits (negative to correct)" className={field} required />
        <input name="note" placeholder="Reason (audited)" className={field} required minLength={3} /><button className="h-9 rounded-md border text-sm">Grant</button>
      </form>
      <form className="flex flex-col gap-2" onSubmit={form((f) => ({ action: "academy", workspaceId: f.get("ws"), seats: Number(f.get("seats")), cap: Number(f.get("cap")), active: f.get("active") === "on" }))}>
        <strong className="text-sm">Academy seats</strong>
        <input name="ws" placeholder="Workspace id" className={field} required /><input name="seats" type="number" min={0} placeholder="Seat limit (min 20 per contract)" className={field} required />
        <input name="cap" type="number" min={0} defaultValue={5} className={field} required /><label className="flex items-center gap-2 text-sm"><input name="active" type="checkbox" defaultChecked />Active</label>
        <button className="h-9 rounded-md border text-sm">Save</button>
      </form>
      <form className="flex flex-col gap-2" onSubmit={form((f) => ({ action: "publish", blueprintId: f.get("id"), slug: f.get("slug"), title: f.get("title"), niche: f.get("niche"), summary: f.get("summary") ?? "" }))}>
        <strong className="text-sm">Publish to the library</strong>
        <input name="id" placeholder="Blueprint id (seeded or owner opt-in only)" className={field} required /><input name="slug" placeholder="slug-like-this" className={field} required pattern="[a-z0-9-]{3,80}" />
        <input name="title" placeholder="Title" className={field} required /><input name="niche" placeholder="Niche (folktale, nollywood-recap…)" className={field} required />
        <input name="summary" placeholder="Summary" className={field} /><button className="h-9 rounded-md border text-sm">Publish</button>
      </form>
      <form className="flex flex-col gap-2" onSubmit={form((f) => ({ action: "abuse", id: f.get("id"), status: f.get("status"), note: f.get("note") ?? "" }))}>
        <strong className="text-sm">Resolve a report</strong>
        <select name="id" className={field} required>{abuse.map((x) => <option key={x.id} value={x.id}>{x.subject.slice(0, 60)}</option>)}</select>
        <select name="status" className={field}><option value="actioned">Actioned (content disabled)</option><option value="dismissed">Dismissed</option></select>
        <input name="note" placeholder="Note" className={field} /><button className="h-9 rounded-md border text-sm" disabled={!abuse.length}>Resolve</button>
      </form>
      {msg && <p className="text-sm lg:col-span-2" role="status">{msg}</p>}
    </div>
  );
}
