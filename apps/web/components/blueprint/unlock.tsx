"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/client";
import { api } from "@/lib/client/api";

/** Unlock a library blueprint for half a credit (once; it stays unlocked for this workspace). */
export function UnlockButton({ ws, slug }: { ws: string; slug: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="primary" celebrate="Let's make it happen!" loading={busy} data-testid="unlock" onClick={async () => {
        setBusy(true); setErr(null);
        try { await api(`/api/v1/w/${ws}/blueprint/library/${slug}`, { method: "POST" }); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
      }}>Unlock for ½ credit</Button>
      {err && <span className="text-[12px] text-danger" role="alert">{err}</span>}
    </div>
  );
}
