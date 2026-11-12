"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "@phosphor-icons/react";
import { Button, Input, useToast } from "@/components/ui/client";
import { api } from "@/lib/client/api";

export function Decide({ ws, id }: { ws: string; id: string }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const toast = useToast();
  const router = useRouter();
  async function decide(decision: "approve" | "reject") {
    setBusy(decision);
    try {
      await api(`/api/v1/w/${ws}/approvals/${id}`, { body: { decision, note: note || undefined } });
      toast({ tone: "success", text: decision === "approve" ? "Approved. The agent is resuming." : "Rejected. Nothing will be performed." });
      router.refresh();
    } catch (e) { toast({ tone: "error", text: (e as Error).message }); setBusy(null); }
  }
  return (
    <div className="flex w-full shrink-0 flex-col gap-2 sm:w-60">
      <Input aria-label="Decision note" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      <div className="flex gap-2">
        <Button variant="danger" className="flex-1" onClick={() => decide("reject")} loading={busy === "reject"} disabled={!!busy} data-testid="reject"><X size={15} />Reject</Button>
        <Button variant="accent" className="flex-1" onClick={() => decide("approve")} loading={busy === "approve"} disabled={!!busy} data-testid="approve"><Check size={15} />Approve</Button>
      </div>
    </div>
  );
}
