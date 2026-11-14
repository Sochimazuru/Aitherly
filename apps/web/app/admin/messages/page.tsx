import Link from "next/link";
import { admin, adminTx } from "@aitherly/core";
import { Badge, PageHeader } from "@/components/ui";
import { adminPage } from "@/lib/server/admin";
import { StatusButtons } from "./status-buttons";

const TABS = [["new", "New"], ["read", "Read"], ["archived", "Archived"], ["all", "All"]] as const;

export default async function AdminMessages({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const a = await adminPage();
  const { status = "new" } = await searchParams;
  const s = ["new", "read", "archived"].includes(status) ? status : null;
  const rows = await adminTx(a, "view", `messages:${s ?? "all"}`, (tx) => admin.messages(tx, s, 200));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Messages" description="Contact form: support, billing, privacy requests, feedback and feature ideas. Reply from the business inbox; mark each message when handled." />
      <nav aria-label="Message status" className="flex gap-1.5">{TABS.map(([k, l]) => <Link key={k} href={`?status=${k}`} aria-current={(s ?? "all") === k ? "page" : undefined} className="rounded-full border border-line px-3 py-1 text-[13px] aria-[current=page]:border-white/30 aria-[current=page]:text-ink">{l}</Link>)}</nav>
      <ul className="flex flex-col gap-3">
        {rows.length ? rows.map((m: any) => (
          <li key={m.id} className="card flex flex-col gap-2 p-4">
            <div className="flex flex-wrap items-center gap-2"><span className="font-medium text-ink">{m.name}</span><a className="caption underline" href={`mailto:${m.email}`}>{m.email}</a>{m.company && <span className="caption">· {m.company}</span>}<Badge tone={m.topic === "privacy" ? "ember" : m.topic === "billing" ? "amber" : "neutral"}>{m.topic}</Badge><span className="caption ml-auto">{new Date(m.created_at).toISOString().slice(0, 16).replace("T", " ")}</span></div>
            <p className="whitespace-pre-wrap text-[13.5px] leading-6 text-ink-2">{m.message}</p>
            <StatusButtons id={m.id} status={m.status} />
          </li>
        )) : <li className="caption">No messages here.</li>}
      </ul>
    </div>
  );
}
