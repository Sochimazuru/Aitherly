"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/client";
import { api } from "@/lib/client/api";

export function StatusButtons({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const set = async (s: string) => { setBusy(s); try { await api(`/api/v1/admin/messages/${id}`, { body: { status: s } }); router.refresh(); } finally { setBusy(null); } };
  return (
    <div className="flex gap-2">
      {status !== "read" && <Button size="sm" variant="secondary" loading={busy === "read"} onClick={() => set("read")}>Mark handled</Button>}
      {status !== "archived" && <Button size="sm" variant="ghost" loading={busy === "archived"} onClick={() => set("archived")}>Archive</Button>}
      {status !== "new" && <Button size="sm" variant="ghost" loading={busy === "new"} onClick={() => set("new")}>Mark new</Button>}
    </div>
  );
}
