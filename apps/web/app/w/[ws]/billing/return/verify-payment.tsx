"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { api } from "@/lib/client/api";

type State = { phase: "checking" | "success" | "pending" | "failed" | "error"; message?: string };

export function VerifyPayment({ ws, reference }: { ws: string; reference: string }) {
  const [s, setS] = useState<State>({ phase: reference ? "checking" : "error", message: reference ? undefined : "This link has no payment reference." });
  useEffect(() => {
    if (!reference) return;
    let stop = false;
    (async () => {
      // Card payments usually confirm at once; bank transfers can take longer. Poll briefly.
      for (let i = 0; i < 10 && !stop; i++) {
        try {
          const r = await api<{ status: string }>(`/api/v1/w/${ws}/billing/verify`, { body: { reference } });
          if (r.status === "success" || r.status === "refunded" || r.status === "partially_refunded") { setS({ phase: "success" }); return; }
          if (r.status === "failed" || r.status === "abandoned") { setS({ phase: "failed" }); return; }
          setS({ phase: "pending" });
        } catch (e) { setS({ phase: "error", message: (e as Error).message }); return; }
        await new Promise((r) => setTimeout(r, 3000));
      }
    })();
    return () => { stop = true; };
  }, [ws, reference]);

  const copy: Record<State["phase"], [string, string]> = {
    checking: ["Confirming your payment…", "This usually takes a few seconds."],
    pending: ["Payment is still processing", "Some payment methods take a few minutes. We will update your plan as soon as the provider confirms it, and you will get a notification."],
    success: ["Payment confirmed", "Your plan and credits are updated."],
    failed: ["Payment was not completed", "You have not been charged by Aitherly for this attempt. You can try again from Usage and billing."],
    error: ["We could not check this payment", s.message ?? "Try again from Usage and billing."],
  };
  const [title, body] = copy[s.phase];
  return (
    <Card className="flex flex-col gap-3 p-5" data-testid="payment-status" data-phase={s.phase}>
      <div className="flex items-center gap-3">
        <span aria-hidden className={`size-2.5 rounded-full ${s.phase === "success" ? "bg-spruce" : s.phase === "failed" || s.phase === "error" ? "bg-ember" : "animate-pulse bg-amber"}`} />
        <h2 className="title-card" role="status" aria-live="polite">{title}</h2>
      </div>
      <p className="text-[13px] text-ink-2">{body}</p>
      <Link href="/app/billing" className="self-start text-[13px] font-medium text-ink underline underline-offset-4">Back to Usage and billing</Link>
    </Card>
  );
}
