"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui";
import { Button, Field, Input, useToast } from "@/components/ui/client";
import { api } from "@/lib/client/api";

export function ProfileForm({ name, title, email }: { name: string; title: string; email: string }) {
  const [f, setF] = useState({ displayName: name, title });
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();
  return (
    <Card className="flex flex-col gap-4 p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Name"><Input value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} maxLength={80} /></Field>
        <Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={80} placeholder="Founder" /></Field>
      </div>
      <Field label="Email" hint="Managed by the identity provider"><Input value={email} disabled /></Field>
      <Button className="self-start" variant="primary" loading={busy} disabled={!f.displayName.trim() || (f.displayName === name && f.title === title)}
        onClick={async () => { setBusy(true); try { await api("/api/v1/me", { method: "PATCH", body: f }); toast({ tone: "success", text: "Profile saved" }); router.refresh(); } catch (e) { toast({ tone: "error", text: (e as Error).message }); } finally { setBusy(false); } }}>Save profile</Button>
    </Card>
  );
}
