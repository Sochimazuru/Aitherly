"use client";
import Link from "next/link";
import { useState } from "react";
import { Button, Field, Input } from "@/components/ui/client";
import { api } from "@/lib/client/api";

export function ResetForm({ token }: { token: string }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(token ? null : "This link is incomplete. Request a new one from the sign-in page.");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== pw2) { setErr("The two passwords do not match."); return; }
    setBusy(true); setErr(null);
    try {
      const r = await api<{ redirect: string }>("/api/v1/auth/password/reset", { body: { token, password: pw } });
      window.location.assign(r.redirect);
    } catch (ex) { setErr((ex as Error).message); setBusy(false); }
  }
  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <div className="flex flex-col gap-1.5"><h1 className="heading-page">Choose a new password</h1><p className="text-sm text-muted">Your other sessions will be signed out.</p></div>
      <Field label="New password" hint="At least 10 characters."><Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={10} maxLength={128} autoComplete="new-password" /></Field>
      <Field label="Confirm new password"><Input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} required minLength={10} maxLength={128} autoComplete="new-password" /></Field>
      {err && <p role="alert" className="rounded-lg border border-ember/30 bg-ember-soft px-3 py-2.5 text-[13px] text-ink">{err}</p>}
      <Button type="submit" loading={busy} disabled={!token} className="h-11 w-full rounded-full">Save password and sign in</Button>
      <Link href="/login?mode=forgot" className="text-center text-[13px] text-muted underline-offset-4 hover:underline">Request a new link</Link>
    </form>
  );
}
