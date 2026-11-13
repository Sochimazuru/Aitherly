"use client";
import { useState } from "react";
import { ArrowRight, UserPlus } from "@phosphor-icons/react";
import { Avatar, Badge, cx } from "@/components/ui";
import { Button, Field, Input, useToast } from "@/components/ui/client";
import { api } from "@/lib/client/api";

interface Persona { id: string; name: string; email: string; title: string; workspaces: { name: string; role: string }[] }

export function DemoSignIn({ personas, initialMode = "pick", initialEmail = "" }: { personas: Persona[]; initialMode?: "pick" | "new"; initialEmail?: string }) {
  // Seeded personas for exploring roles locally. Hidden entirely outside development.
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [mode, setMode] = useState<"pick" | "new">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [err, setErr] = useState<string | null>(null);

  async function go(body: unknown, key: string) {
    setBusy(key); setErr(null);
    try {
      const r = await api<{ redirect: string }>("/api/v1/auth/demo", { body });
      // Full navigation so every server component renders with the new session cookie.
      window.location.assign(r.redirect);
    } catch (e) {
      setErr((e as Error).message);
      toast({ tone: "error", text: (e as Error).message });
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-5 animate-enter">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2"><h2 className="title-card">{mode === "new" ? "New demo account" : "Demo accounts"}</h2><Badge tone="ember">Development only</Badge></div>
        <p className="text-sm text-muted">Choose a seeded account. Each has a different role, so you can see what owners, admins, members and viewers are allowed to do.</p>
      </div>
      {mode === "pick" ? (
        <>
          <ul className="flex flex-col gap-2 stagger" aria-label="Demo accounts">
            {personas.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => go({ userId: p.id }, p.id)} disabled={!!busy}
                  className={cx("group flex w-full items-center gap-3 rounded-xl border border-line bg-surface p-3 text-left transition-[border-color,background-color,transform] duration-200 hover:border-line-strong hover:bg-surface-2 active:scale-[0.99] disabled:opacity-60", busy === p.id && "border-spruce")}
                  data-testid={`demo-user-${p.email.split("@")[0]}`}>
                  <Avatar name={p.name} size={36} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-center gap-2 text-sm font-medium text-ink">{p.name}<span className="caption truncate">{p.title}</span></span>
                    <span className="truncate text-[13px] text-muted">{p.workspaces.map((w) => `${w.role} · ${w.name}`).join("  ·  ") || "No workspace yet"}</span>
                  </span>
                  <ArrowRight size={16} className="shrink-0 text-faint transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-ink" />
                </button>
              </li>
            ))}
          </ul>
          <Button variant="ghost" onClick={() => setMode("new")} className="self-start"><UserPlus size={16} />Create a new demo account</Button>
        </>
      ) : (
        <form className="card flex flex-col gap-4 p-5" onSubmit={(e) => { e.preventDefault(); go({ newAccount: { name, email } }, "new"); }}>
          <div className="flex flex-col gap-1"><h3 className="title-card">New demo account</h3><p className="caption">Creates a personal workspace on the Starter plan with 150 demo credits. No email is sent.</p></div>
          <Field label="Your name"><Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoComplete="name" placeholder="Alex Rivera" /></Field>
          <Field label="Demo email" error={err}><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={200} autoComplete="email" placeholder="alex@example.com" /></Field>
          <div className="flex gap-2"><Button type="submit" variant="primary" loading={busy === "new"}>Create account</Button><Button type="button" variant="ghost" onClick={() => setMode("pick")}>Back</Button></div>
        </form>
      )}
      <p className="caption">Demo sign-in only exists in local development. It is refused when NODE_ENV is production.</p>
    </div>
  );
}
