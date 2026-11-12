"use client";
import { useRouter } from "next/navigation";
import { Checks } from "@phosphor-icons/react";
import { Button, useAction } from "@/components/ui/client";
import { api } from "@/lib/client/api";

export function MarkAllRead({ ws }: { ws: string }) {
  const router = useRouter();
  const [run, busy] = useAction(() => api(`/api/v1/w/${ws}/notifications`, { body: {} }), { success: "All marked as read", onDone: () => router.refresh() });
  return <Button variant="secondary" onClick={() => run()} loading={busy}><Checks size={16} />Mark all read</Button>;
}
