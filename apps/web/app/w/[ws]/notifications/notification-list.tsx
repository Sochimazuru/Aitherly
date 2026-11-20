"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bell, Check, Checks, EnvelopeSimpleOpen, GearSix, X } from "@phosphor-icons/react";
import { EmptyState, cx, timeAgo } from "@/components/ui";
import { Button, useToast } from "@/components/ui/client";
import { api } from "@/lib/client/api";

interface Item { id: string; kind: string; category: string; title: string; body: string; link: string | null; created_at: string; read_at: string | null }

const DOT: Record<string, string> = {
  "run.started": "bg-slate", "run.succeeded": "bg-spruce", "run.failed": "bg-danger", "run.cancelled": "bg-faint",
  "approval.requested": "bg-ember", "approval.approved": "bg-spruce", "approval.rejected": "bg-danger",
  "founder.analysis_completed": "bg-spruce", "design.generation_completed": "bg-spruce", "design.export_completed": "bg-spruce",
  "growth.signup": "bg-slate", "project.milestone": "bg-white", "credits.low": "bg-ember",
};

export function NotificationList({ ws, initial, unread, filtered }: { ws: string; initial: Item[]; unread: number; filtered: boolean }) {
  const [items, setItems] = useState(initial);
  const [count, setCount] = useState(unread);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();

  async function act(body: Record<string, unknown>, optimistic: (x: Item[]) => Item[], success?: string) {
    const prev = items;
    setItems(optimistic);
    try {
      const r = await api<{ unread: number }>(`/api/v1/w/${ws}/notifications`, { body });
      setCount(r.unread);
      if (success) toast({ tone: "success", text: success });
      router.refresh(); // keeps the sidebar badge and category counts in step
    } catch (e) {
      setItems(prev);
      toast({ tone: "error", text: (e as Error).message });
    }
  }
  const now = new Date().toISOString();
  const markAll = async () => { setBusy(true); await act({ action: "read_all" }, (x) => x.map((n) => ({ ...n, read_at: n.read_at ?? now })), "All notifications marked as read"); setBusy(false); };
  const setRead = (n: Item, read: boolean) => act({ action: read ? "read" : "unread", id: n.id }, (x) => x.map((y) => (y.id === n.id ? { ...y, read_at: read ? now : null } : y)));
  const dismiss = (n: Item) => act({ action: "dismiss", id: n.id }, (x) => x.filter((y) => y.id !== n.id), "Notification dismissed");
  const open = (n: Item) => { if (!n.read_at) void act({ action: "read", id: n.id }, (x) => x.map((y) => (y.id === n.id ? { ...y, read_at: now } : y))); };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] text-muted" aria-live="polite">{count ? `${count} unread` : "All caught up"}</p>
        <div className="flex gap-2">
          <Link href="/app/settings#notifications" className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-muted hover:bg-surface-2 hover:text-ink"><GearSix size={15} />Preferences</Link>
          {count > 0 && <Button variant="secondary" size="sm" onClick={markAll} loading={busy}><Checks size={15} />Mark all read</Button>}
        </div>
      </div>
      {items.length ? (
        <ul className="card divide-y divide-line overflow-hidden" data-testid="notification-list">
          {items.map((n) => (
            <li key={n.id} className={cx("group relative flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-surface-2", !n.read_at && "bg-white/[0.025]")} data-unread={!n.read_at}>
              <span className={cx("mt-1.5 size-2 shrink-0 rounded-full", DOT[n.kind] ?? "bg-faint", n.read_at && "opacity-30")} aria-hidden="true" />
              <Link href={n.link?.startsWith("/dashboard") ? n.link : n.link ? `/app${n.link}` : "/dashboard"} onClick={() => open(n)} className="flex min-w-0 flex-1 flex-col gap-0.5 after:absolute after:inset-0 after:content-['']">
                <span className={cx("text-sm", n.read_at ? "text-ink-2" : "font-medium text-ink")}>{!n.read_at && <span className="sr-only">Unread: </span>}{n.title}</span>
                {n.body && <span className="text-[13px] leading-5 text-muted">{n.body}</span>}
                <span className="caption mt-0.5">{timeAgo(n.created_at)}</span>
              </Link>
              <div className="relative z-10 flex shrink-0 gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                <button type="button" onClick={() => setRead(n, !n.read_at)} aria-label={n.read_at ? `Mark "${n.title}" as unread` : `Mark "${n.title}" as read`} title={n.read_at ? "Mark as unread" : "Mark as read"}
                  className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-ink">{n.read_at ? <EnvelopeSimpleOpen size={16} /> : <Check size={16} />}</button>
                <button type="button" onClick={() => dismiss(n)} aria-label={`Dismiss "${n.title}"`} title="Dismiss"
                  className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-ink"><X size={16} /></button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={<Bell size={18} />} title={filtered ? "Nothing matches this filter" : "You are all caught up"}
          description={filtered ? "Try another category or show everything." : "Finished runs, approvals, waitlist sign-ups and credit warnings will appear here."}
          action={filtered ? <Link href="/app/notifications" className="text-sm font-medium text-ink underline underline-offset-4">Show all notifications</Link> : undefined} />
      )}
    </div>
  );
}
