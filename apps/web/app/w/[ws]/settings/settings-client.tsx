"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Key, Trash, PaperPlaneTilt, ShieldWarning } from "@phosphor-icons/react";
import { Avatar, Badge, Card, Section, cx, timeAgo } from "@/components/ui";
import { Button, Field, Input, Select, useToast } from "@/components/ui/client";
import { api } from "@/lib/client/api";

export function WorkspaceName({ ws, name, canEdit }: { ws: string; name: string; canEdit: boolean }) {
  const [v, setV] = useState(name);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();
  return (
    <Section title="Workspace">
      <Card className="flex flex-wrap items-end gap-3 p-4">
        <Field label="Name" className="min-w-[240px] flex-1"><Input value={v} onChange={(e) => setV(e.target.value)} disabled={!canEdit} maxLength={80} /></Field>
        {canEdit && <Button variant="primary" loading={busy} disabled={v.trim() === name || !v.trim()} onClick={async () => { setBusy(true); try { await api(`/api/v1/w/${ws}/settings`, { method: "PATCH", body: { name: v } }); toast({ tone: "success", text: "Workspace renamed" }); router.refresh(); } catch (e) { toast({ tone: "error", text: (e as Error).message }); } finally { setBusy(false); } }}>Save</Button>}
      </Card>
    </Section>
  );
}

const ROLES = ["owner", "admin", "member", "viewer"] as const;
const ROLE_HELP: Record<string, string> = { owner: "Everything, including billing and roles", admin: "Approvals, members, AI keys, publishing", member: "Create and run work", viewer: "Read only" };

export function Members({ ws, me, members, canManage }: { ws: string; me: string; members: { id: string; name: string; email: string; title: string | null; role: string; since: string }[]; canManage: boolean }) {
  const toast = useToast();
  const router = useRouter();
  async function setRole(id: string, role: string) {
    try { await api(`/api/v1/w/${ws}/members/${id}`, { method: "PATCH", body: { role } }); toast({ tone: "success", text: "Role updated" }); router.refresh(); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); router.refresh(); }
  }
  async function remove(id: string) {
    try { await api(`/api/v1/w/${ws}/members/${id}`, { method: "DELETE" }); toast({ tone: "success", text: "Member removed" }); router.refresh(); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }
  return (
    <Section title={`Members (${members.length})`} description="Roles decide what each person can do. Agents always act with the permissions of the person who started them.">
      <Card>
        <ul className="divide-y divide-line">
          {members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Avatar name={m.name} />
              <div className="flex min-w-0 flex-1 flex-col"><span className="text-sm font-medium">{m.name}{m.id === me && <span className="caption"> (you)</span>}</span><span className="caption truncate">{m.email}{m.title ? ` · ${m.title}` : ""}</span></div>
              {canManage && m.id !== me ? (
                <Select value={m.role} onChange={(e) => setRole(m.id, e.target.value)} className="w-32" aria-label={`Role for ${m.name}`}>{ROLES.map((r) => <option key={r} value={r}>{r}</option>)}</Select>
              ) : <Badge tone={m.role === "owner" ? "ink" : "neutral"}>{m.role}</Badge>}
              <span className="caption hidden w-48 md:block">{ROLE_HELP[m.role]}</span>
              {canManage && m.id !== me && <Button size="sm" variant="ghost" onClick={() => remove(m.id)} aria-label={`Remove ${m.name}`}><Trash size={14} /></Button>}
            </li>
          ))}
        </ul>
      </Card>
    </Section>
  );
}

export function Invitations({ ws, initial, emailLive }: { ws: string; emailLive: boolean; initial: { id: string; email: string; role: string; created_at: string }[] }) {
  const [list, setList] = useState(initial);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function invite() {
    setBusy(true);
    try { const r = await api<{ invitation: any }>(`/api/v1/w/${ws}/invitations`, { body: { email, role } }); setList([r.invitation, ...list]); setEmail(""); toast({ tone: "success", text: emailLive ? `Invitation sent to ${r.invitation.email}.` : `Invitation created for ${r.invitation.email}. In this environment the email is captured locally.` }); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); } finally { setBusy(false); }
  }
  async function revoke(id: string) {
    try { await api(`/api/v1/w/${ws}/invitations/${id}`, { method: "DELETE" }); setList(list.filter((i) => i.id !== id)); } catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }
  return (
    <Section title="Invitations" description="Invite people by email. They join after signing in with that address and accepting; invitations expire after 14 days.">
      <Card className="flex flex-col gap-3 p-4">
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); invite(); }}>
          <Field label="Email" className="min-w-[220px] flex-1"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={200} placeholder="name@example.com" /></Field>
          <Field label="Role" className="w-36"><Select value={role} onChange={(e) => setRole(e.target.value)}><option value="admin">admin</option><option value="member">member</option><option value="viewer">viewer</option></Select></Field>
          <Button type="submit" variant="secondary" loading={busy}><PaperPlaneTilt size={14} />Invite</Button>
        </form>
        {list.length > 0 && <ul className="divide-y divide-line rounded-lg border border-line">{list.map((i) => <li key={i.id} className="flex items-center gap-3 px-3 py-2 text-[13px]"><span className="flex-1">{i.email}</span><Badge>{i.role}</Badge><span className="caption">{timeAgo(i.created_at)}</span><Button size="sm" variant="ghost" onClick={() => revoke(i.id)}>Revoke</Button></li>)}</ul>}
      </Card>
    </Section>
  );
}

const PROVIDERS = [
  { id: "openai", hint: "Starts with sk-" },
  { id: "anthropic", hint: "Starts with sk-ant-" },
  { id: "gemini", hint: "Starts with AIza" },
] as const;

export function Providers({ ws, active, labels, keys, planAllows, planName, canManage, aiLive }: { ws: string; aiLive: boolean; active: string; labels: Record<string, string>; keys: { provider: string; last4: string; status: string; model: string; verified_at: string | null }[]; planAllows: boolean; planName: string; canManage: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  async function saveKey(p: string) {
    setBusy(p);
    try {
      const r = await api<{ status: string; error?: string }>(`/api/v1/w/${ws}/ai/providers/${p}`, { method: "PUT", body: { apiKey: values[p] } });
      if (r.status === "active") { toast({ tone: "success", text: `${labels[p]} key stored encrypted. Only the last four characters are kept in view.` }); setValues({ ...values, [p]: "" }); router.refresh(); }
      else toast({ tone: "error", text: r.error ?? "The key was rejected" });
    } catch (e) { toast({ tone: "error", text: (e as Error).message }); } finally { setBusy(null); }
  }
  async function activate(p: string) {
    try { await api(`/api/v1/w/${ws}/ai/active`, { method: "PATCH", body: { provider: p } }); toast({ tone: "success", text: p === "platform" ? "Runs use the platform model" : `Runs use your ${labels[p]} key` }); router.refresh(); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }
  async function revoke(p: string) {
    try { await api(`/api/v1/w/${ws}/ai/providers/${p}`, { method: "DELETE" }); toast({ tone: "success", text: "Key revoked" }); router.refresh(); } catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }
  return (
    <Section title="AI providers" description={aiLive ? "Run AI tasks on the Aitherly platform or on your own Anthropic key. Keys are encrypted before storage and never shown again." : "AI tasks use offline test responders in this environment. Keys are encrypted before storage and never shown again."}>
      <div className="flex items-start gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3 text-[13px] text-ink-2">
        <ShieldWarning size={18} className="mt-0.5 shrink-0 text-ember" />
        <p><span className="font-medium text-ink">No silent fallback.</span> When your own key is selected and it fails, the run fails with a provider error and is refunded. Aitherly never retries with the platform key behind your back. Runs on your key cost 0 credits.</p>
      </div>
      <Card>
        <ul className="divide-y divide-line">
          <li className="flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="flex size-8 items-center justify-center rounded-lg bg-paper-2"><Key size={16} /></span>
            <div className="flex flex-1 flex-col"><span className="text-sm font-medium">{labels.platform}</span><span className="caption">Charged in credits</span></div>
            {active === "platform" ? <Badge tone="spruce">In use</Badge> : canManage && <Button size="sm" variant="secondary" onClick={() => activate("platform")}>Use platform</Button>}
          </li>
          {PROVIDERS.map(({ id, hint }) => {
            const k = keys.find((x) => x.provider === id && x.status !== "revoked");
            return (
              <li key={id} className="flex flex-col gap-3 px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-paper-2"><Key size={16} /></span>
                  <div className="flex flex-1 flex-col"><span className="text-sm font-medium">{labels[id]}</span><span className="caption">{k ? <>Key ending <span className="mono">{k.last4}</span> · {k.model} · verified {k.verified_at ? timeAgo(k.verified_at) : "never"}</> : "No key stored"}</span></div>
                  {k && (active === id ? <Badge tone="spruce">In use</Badge> : canManage && <Button size="sm" variant="secondary" onClick={() => activate(id)}>Use this key</Button>)}
                  {k && canManage && <Button size="sm" variant="ghost" onClick={() => revoke(id)}>Revoke</Button>}
                </div>
                {canManage && (
                  <form className={cx("flex flex-wrap items-center gap-2", !planAllows && "opacity-60")} onSubmit={(e) => { e.preventDefault(); saveKey(id); }}>
                    <Input type="password" autoComplete="off" value={values[id] ?? ""} onChange={(e) => setValues({ ...values, [id]: e.target.value })} placeholder={`${hint} (mock check, offline)`} disabled={!planAllows} className="max-w-md flex-1 mono" aria-label={`${labels[id]} key`} />
                    <Button type="submit" size="sm" variant="secondary" disabled={!planAllows || !(values[id] ?? "").trim()} loading={busy === id}>{k ? "Replace key" : "Save key"}</Button>
                    {!planAllows && <span className="caption">{planName} does not include your own keys</span>}
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </Section>
  );
}
