"use client";
import { useState } from "react";
import { Card } from "@/components/ui";
import { Toggle, useToast } from "@/components/ui/client";
import { api } from "@/lib/client/api";
import { CATEGORY_HINT, CATEGORY_LABEL } from "@/lib/notification-labels";

type NotificationCategory = keyof typeof CATEGORY_LABEL;
interface Pref { category: NotificationCategory; in_app: boolean; email: boolean }
const LOCKED = new Set(["approvals", "system"]);

export function NotificationPrefs({ ws, initial }: { ws: string; initial: Pref[] }) {
  const [prefs, setPrefs] = useState(initial.filter((p) => p.category !== "system"));
  const toast = useToast();
  async function save(next: Pref) {
    const prev = prefs;
    setPrefs((x) => x.map((p) => (p.category === next.category ? next : p)));
    try {
      await api(`/api/v1/w/${ws}/notifications/preferences`, { method: "PUT", body: next });
      toast({ tone: "success", text: "Notification preferences updated" });
    } catch (e) { setPrefs(prev); toast({ tone: "error", text: (e as Error).message }); }
  }
  return (
    <Card className="overflow-hidden">
      <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-6 border-b border-line px-4 py-2.5 text-[12px] font-medium uppercase tracking-[0.06em] text-faint">
        <span>Category</span><span className="w-14 text-center">In app</span><span className="w-14 text-center">Email</span>
      </div>
      <ul className="divide-y divide-line">
        {prefs.map((p) => (
          <li key={p.category} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-6 px-4 py-3">
            <span className="flex flex-col"><span className="text-sm font-medium text-ink">{CATEGORY_LABEL[p.category]}</span><span className="text-[12.5px] text-muted">{CATEGORY_HINT[p.category]}{LOCKED.has(p.category) && ". Always on in the app."}</span></span>
            <span className="flex w-14 justify-center"><Toggle checked={p.in_app} disabled={LOCKED.has(p.category)} onChange={(v) => save({ ...p, in_app: v })} label={`${CATEGORY_LABEL[p.category]} in app`} /></span>
            <span className="flex w-14 justify-center"><Toggle checked={p.email} onChange={(v) => save({ ...p, email: v })} label={`${CATEGORY_LABEL[p.category]} by email`} /></span>
          </li>
        ))}
      </ul>
      <p className="border-t border-line bg-surface-2 px-4 py-3 text-[12.5px] text-muted">Notification emails are not sent yet; your choice is saved and will apply when they are. Account and security emails (verification, password reset, sign-in changes) are always sent.</p>
    </Card>
  );
}
