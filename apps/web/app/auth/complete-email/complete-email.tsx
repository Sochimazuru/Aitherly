"use client";
import { useState } from "react";
import { Button, Field, Input } from "@/components/ui/client";
import { api } from "@/lib/client/api";

export function CompleteEmail({ provider }: { provider: string }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api("/api/v1/auth/oauth/complete-email", { body: { email } }); setSent(true); } catch (ex) { setErr((ex as Error).message); }
    setBusy(false);
  }
  if (sent) return (
    <div className="flex flex-col gap-3" data-testid="auth-check-email">
      <h1 className="heading-page">Check your email</h1>
      <p className="text-sm leading-6 text-ink-2">We have sent a confirmation link to <span className="font-medium text-ink">{email}</span>. Your account is created when you open it. The link expires in 1 hour.</p>
    </div>
  );
  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <div className="flex flex-col gap-1.5">
        <h1 className="heading-page">Add your email</h1>
        <p className="text-sm leading-6 text-muted">{provider} did not share a verified email address. Aitherly needs one for account security and receipts. We will send a link to confirm it before your account is created.</p>
      </div>
      <Field label="Email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254} autoComplete="email" /></Field>
      {err && <p role="alert" className="rounded-lg border border-ember/30 bg-ember-soft px-3 py-2.5 text-[13px] text-ink">{err}</p>}
      <Button type="submit" loading={busy} className="h-11 w-full rounded-full">Send confirmation link</Button>
    </form>
  );
}
