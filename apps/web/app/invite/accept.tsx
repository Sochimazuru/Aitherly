"use client";
import { useState } from "react";
import { Button } from "@/components/ui/client";
import { api } from "@/lib/client/api";

export function AcceptInvite({ token }: { token: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <Button className="h-11 w-full rounded-full" loading={busy} data-testid="accept-invite" onClick={async () => {
        setBusy(true); setErr(null);
        try { const r = await api<{ redirect: string }>("/api/v1/invitations/accept", { body: { token } }); window.location.assign(r.redirect); }
        catch (e) { setErr((e as Error).message); setBusy(false); }
      }}>Accept and join</Button>
      {err && <p role="alert" className="text-sm text-ember">{err}</p>}
    </div>
  );
}
