"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle, Desktop, EnvelopeSimple, Key, ShieldCheck, Warning } from "@phosphor-icons/react";
import { Badge, Card, CardHeader, cx, timeAgo } from "@/components/ui";
import { Button, Dialog, Field, Input, useToast } from "@/components/ui/client";
import { GitHubMark, GoogleMark, type ProviderState } from "@/components/auth/provider-buttons";
import { api } from "@/lib/client/api";

type Provider = "google" | "github";
interface Props {
  email: string; emailVerified: boolean; hasPassword: boolean; isDemo: boolean;
  identities: { provider: Provider; email: string | null; name: string | null; connectedAt: string }[];
  providers: Record<Provider, ProviderState>;
  sessions: { id: string; method: string; createdAt: string; userAgent: string | null; current: boolean }[];
  fresh: boolean;
  events: { label: string; at: string; detail: string }[];
  notice: { tone: "ok" | "error"; text: string } | null;
}
const LABEL: Record<Provider, string> = { google: "Google", github: "GitHub" };
const METHOD: Record<string, string> = { password: "Email and password", google: "Google", github: "GitHub", email_link: "Email link", demo: "Demo account" };
const device = (ua: string | null) => !ua ? "Unknown device" : `${/Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser"} on ${/Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Linux/.test(ua) ? "Linux" : "an unknown system"}`;

export function SecurityPanel(p: Props) {
  const router = useRouter();
  const toast = useToast();
  const [reauth, setReauth] = useState<null | (() => Promise<void>)>(null);
  const [pw, setPw] = useState({ current: "", next: "" });
  const [newEmail, setNewEmail] = useState("");
  const [confirmDelete, setConfirmDelete] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const methods = (p.hasPassword ? 1 : 0) + p.identities.length;

  /** Run an action; if the server asks for fresh authentication, ask for it and retry once. */
  async function act(key: string, fn: () => Promise<unknown>, ok?: string) {
    setBusy(key);
    try { await fn(); if (ok) toast({ tone: "success", text: ok }); router.refresh(); }
    catch (e) {
      const x = e as { message: string; details?: { reason?: string } };
      if (x.details?.reason === "reauth_required") setReauth(() => async () => { await fn(); if (ok) toast({ tone: "success", text: ok }); router.refresh(); });
      else toast({ tone: "error", text: x.message });
    }
    setBusy(null);
  }
  const startLink = (prov: Provider) => {
    if (!p.fresh) { setReauth(() => async () => { window.location.assign(`/api/v1/auth/oauth/${prov}/start?mode=link`); }); return; }
    window.location.assign(`/api/v1/auth/oauth/${prov}/start?mode=link`);
  };

  return (
    <div className="flex flex-col gap-6">
      {p.notice && <div role="status" className={cx("flex items-center gap-2 rounded-xl border px-4 py-3 text-sm", p.notice.tone === "ok" ? "border-spruce/40 bg-spruce-soft text-ink" : "border-ember/30 bg-ember-soft text-ink")}>{p.notice.tone === "ok" ? <CheckCircle size={18} /> : <Warning size={18} />}{p.notice.text}</div>}

      <Card>
        <CardHeader title="Sign-in methods" meta="Every method opens the same account and workspaces" />
        <ul className="divide-y divide-line">
          <li className="flex flex-wrap items-center gap-3 px-4 py-3.5">
            <Key size={20} className="text-muted" />
            <div className="flex min-w-0 flex-1 flex-col"><span className="text-sm font-medium text-ink">Email and password</span><span className="caption truncate">{p.hasPassword ? p.email : "No password set"}</span></div>
            {p.hasPassword ? <Badge tone="spruce">On</Badge> : <Badge>Off</Badge>}
          </li>
          {(["google", "github"] as Provider[]).map((prov) => {
            const id = p.identities.find((i) => i.provider === prov);
            const last = !!id && methods <= 1;
            return (
              <li key={prov} className="flex flex-wrap items-center gap-3 px-4 py-3.5" data-testid={`connection-${prov}`}>
                <span className="flex size-5 items-center justify-center text-ink">{prov === "google" ? <GoogleMark size={18} /> : <GitHubMark size={18} />}</span>
                <div className="flex min-w-0 flex-1 flex-col"><span className="text-sm font-medium text-ink">{LABEL[prov]}</span><span className="caption truncate">{id ? `${id.email ?? id.name ?? "Connected"} · since ${new Date(id.connectedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : p.providers[prov] === "unavailable" ? "Not available yet" : "Not connected"}</span></div>
                {id
                  ? <Button size="sm" variant="secondary" disabled={last || busy === prov} loading={busy === prov} title={last ? "Add another way to sign in first" : undefined}
                      onClick={() => act(prov, () => api(`/api/v1/auth/connections/${prov}`, { method: "DELETE", body: {} }), `${LABEL[prov]} disconnected`)}>Disconnect</Button>
                  : <Button size="sm" variant="secondary" disabled={p.providers[prov] === "unavailable" || p.isDemo} onClick={() => startLink(prov)}>Connect</Button>}
              </li>
            );
          })}
        </ul>
        {methods <= 1 && <p className="border-t border-line px-4 py-3 text-[12.5px] text-muted">This is your only way to sign in, so it cannot be disconnected. Add a password or connect another provider first.</p>}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-4 p-4">
          <div className="flex items-center gap-2"><ShieldCheck size={18} className="text-muted" /><h2 className="title-card">{p.hasPassword ? "Change password" : "Add a password"}</h2></div>
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); act("pw", () => api("/api/v1/auth/password/change", { body: { current: p.hasPassword ? pw.current : undefined, next: pw.next } }), p.hasPassword ? "Password changed. Other sessions were signed out." : "Password added."); setPw({ current: "", next: "" }); }}>
            {p.hasPassword && <Field label="Current password"><Input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" required /></Field>}
            <Field label="New password" hint="At least 10 characters."><Input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" minLength={10} required /></Field>
            <Button type="submit" variant="secondary" loading={busy === "pw"} disabled={p.isDemo} className="self-start">{p.hasPassword ? "Change password" : "Add password"}</Button>
          </form>
        </Card>
        <Card className="flex flex-col gap-4 p-4">
          <div className="flex items-center gap-2"><EnvelopeSimple size={18} className="text-muted" /><h2 className="title-card">Email</h2></div>
          <p className="text-[13px] text-ink-2">{p.email} {p.emailVerified ? <Badge tone="spruce">Verified</Badge> : <Badge tone="amber">Not verified</Badge>}</p>
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); act("email", () => api("/api/v1/auth/email/change", { body: { email: newEmail } }), "Check the new address for a confirmation link."); }}>
            <Field label="New email" hint="We send a link to the new address. Nothing changes until it is confirmed."><Input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} autoComplete="email" required /></Field>
            <Button type="submit" variant="secondary" loading={busy === "email"} disabled={p.isDemo} className="self-start">Change email</Button>
          </form>
        </Card>
      </div>

      <Card>
        <CardHeader title="Where you are signed in" meta={`${p.sessions.length} active session${p.sessions.length === 1 ? "" : "s"}`}
          actions={p.sessions.length > 1 ? <Button size="sm" variant="ghost" loading={busy === "others"} onClick={() => act("others", () => api("/api/v1/auth/sessions", { body: { action: "revoke_others" } }), "Signed out of other sessions")}>Sign out other sessions</Button> : undefined} />
        <ul className="divide-y divide-line">
          {p.sessions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Desktop size={18} className="text-muted" />
              <div className="flex min-w-0 flex-1 flex-col"><span className="text-sm text-ink">{device(s.userAgent)} {s.current && <Badge tone="spruce">This device</Badge>}</span><span className="caption">{METHOD[s.method] ?? s.method} · signed in {timeAgo(s.createdAt)}</span></div>
              {!s.current && <Button size="sm" variant="ghost" loading={busy === s.id} onClick={() => act(s.id, () => api("/api/v1/auth/sessions", { body: { action: "revoke", id: s.id } }), "Session signed out")}>Sign out</Button>}
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <CardHeader title="Security history" meta="Account-level events, newest first" />
        {p.events.length ? <ul className="divide-y divide-line">{p.events.map((e, i) => <li key={i} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]"><span className="text-ink-2">{e.label}{e.detail ? ` · ${e.detail}` : ""}</span><span className="caption">{timeAgo(e.at)}</span></li>)}</ul>
          : <p className="caption px-4 py-3">No account events yet.</p>}
      </Card>

      <Card className="flex flex-col gap-3 border-ember/30 p-4">
        <h2 className="title-card">Delete account</h2>
        <p className="text-[13px] leading-6 text-ink-2">This signs you out everywhere and starts deleting your account and personal data under the data-retention policy. Workspaces you own should be transferred or exported first.</p>
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); act("delete", async () => { await api("/api/v1/auth/delete-account", { body: { confirm: confirmDelete } }); window.location.assign("/"); }); }}>
          <Field label='Type "DELETE" to confirm'><Input value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} autoComplete="off" /></Field>
          <Button type="submit" variant="secondary" disabled={confirmDelete !== "DELETE" || p.isDemo} loading={busy === "delete"}>Request deletion</Button>
        </form>
      </Card>

      <Reauth open={!!reauth} hasPassword={p.hasPassword} identities={p.identities.map((i) => i.provider)} onClose={() => setReauth(null)} onDone={async () => { const f = reauth; setReauth(null); if (f) await f().catch((e) => toast({ tone: "error", text: (e as Error).message })); }} />
    </div>
  );
}

function Reauth({ open, hasPassword, identities, onClose, onDone }: { open: boolean; hasPassword: boolean; identities: Provider[]; onClose: () => void; onDone: () => Promise<void> }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onClose={onClose} title="Confirm it is you" description="For your security, sensitive changes need a recent sign-in.">
      {hasPassword ? (
        <form className="flex flex-col gap-3" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(null); try { await api("/api/v1/auth/reauth", { body: { password: pw } }); setPw(""); await onDone(); } catch (ex) { setErr((ex as Error).message); } setBusy(false); }}>
          <Field label="Password" error={err ?? undefined}><Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required autoFocus /></Field>
          <Button type="submit" loading={busy} className="self-start">Confirm</Button>
        </form>
      ) : (
        <div className="flex flex-col gap-3 text-sm text-ink-2">
          <p>Sign in again with {identities.map((i) => LABEL[i]).join(" or ")} to continue.</p>
          <div className="flex flex-wrap gap-2">{identities.map((i) => <Button key={i} variant="secondary" onClick={() => window.location.assign(`/api/v1/auth/oauth/${i}/start?mode=signin&returnTo=/dashboard/settings/security`)}>Continue with {LABEL[i]}</Button>)}</div>
        </div>
      )}
    </Dialog>
  );
}
