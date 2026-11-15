"use client";
import { useRouter } from "next/navigation";
import { Button, useAction } from "@/components/ui/client";
import { api } from "@/lib/client/api";

export function ConfirmCheckout({ ws, session, plan, topup }: { ws: string; session: string; plan?: string; topup?: string }) {
  const router = useRouter();
  const [confirm, busy] = useAction(() => api<{ status: string }>(`/api/v1/w/${ws}/billing/checkout/confirm`, { body: { session, plan, topup } }), {
    success: (r) => (r.status === "applied" ? "Test purchase confirmed. Credits granted." : r.status === "duplicate" ? "Already applied. Nothing was granted twice." : "The purchase could not be confirmed"),
    onDone: () => { router.push(`/app/billing`); router.refresh(); },
  });
  return (
    <div className="flex gap-2">
      <Button variant="primary" onClick={() => confirm()} loading={busy} data-testid="confirm-checkout">Confirm test purchase</Button>
      <Button variant="ghost" onClick={() => router.push(`/app/billing`)}>Cancel</Button>
    </div>
  );
}
