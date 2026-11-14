"use client";
import { useState } from "react";
import { CheckCircle } from "@phosphor-icons/react";

const TOPICS = [
  { v: "general", l: "General question" }, { v: "demo", l: "A walkthrough" }, { v: "pricing", l: "Pricing" },
  { v: "partnership", l: "Partnership" }, { v: "support", l: "Support" }, { v: "billing", l: "Billing" },
  { v: "privacy", l: "Privacy or data request" }, { v: "press", l: "Press" },
];
const field = "w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-[15px] text-white placeholder-white/35 outline-none transition-colors focus:border-white/30 focus:bg-white/[0.05] aria-[invalid=true]:border-[#e07a6a]/60";
const label = "mb-2 block text-sm font-medium text-white/85";

export function ContactForm({ initialTopic = "general" }: { initialTopic?: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      name: String(f.get("name") ?? ""), email: String(f.get("email") ?? ""), company: String(f.get("company") ?? ""),
      topic: String(f.get("topic") ?? "general"), message: String(f.get("message") ?? ""), consent: f.get("consent") === "on",
      website: String(f.get("website") ?? ""),
    };
    const errs: Record<string, string> = {};
    if (!body.name.trim()) errs.name = "Enter your name.";
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(body.email.trim())) errs.email = "Enter a valid email address.";
    if (body.message.trim().length < 10) errs.message = "Add a little more detail (at least 10 characters).";
    if (!body.consent) errs.consent = "Please confirm we may use your details to reply.";
    setFieldErrors(errs);
    if (Object.keys(errs).length) { setError(null); return; }
    setState("sending"); setError(null);
    try {
      const r = await fetch("/api/v1/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (r.ok) { setState("sent"); return; }
      const j = await r.json().catch(() => null);
      setError(j?.error?.message ?? "Something went wrong. Try again.");
    } catch { setError("Could not reach the server. Check your connection and try again."); }
    setState("idle");
  }

  if (state === "sent") return (
    <div role="status" className="flex flex-col items-start gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-8" data-testid="contact-sent">
      <CheckCircle size={28} className="text-[#6fb59a]" weight="fill" />
      <h2 className="text-xl font-semibold text-white">Message received.</h2>
      <p className="text-sm leading-relaxed text-muted">Thanks for writing. In this local build your message is stored in the local database; no email was sent.</p>
      <button type="button" onClick={() => setState("idle")} className="mt-2 rounded-full border border-white/15 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/[0.06]">Send another message</button>
    </div>
  );

  const err = (k: string) => fieldErrors[k] && <p id={`${k}-err`} className="mt-1.5 text-[13px] text-[#e9a091]">{fieldErrors[k]}</p>;
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-6 sm:p-8" aria-label="Contact form">
      <div className="grid gap-5 sm:grid-cols-2">
        <div><label htmlFor="c-name" className={label}>Name</label><input id="c-name" name="name" autoComplete="name" maxLength={120} className={field} aria-invalid={!!fieldErrors.name} aria-describedby={fieldErrors.name ? "name-err" : undefined} />{err("name")}</div>
        <div><label htmlFor="c-email" className={label}>Email</label><input id="c-email" name="email" type="email" autoComplete="email" maxLength={254} className={field} aria-invalid={!!fieldErrors.email} aria-describedby={fieldErrors.email ? "email-err" : undefined} />{err("email")}</div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div><label htmlFor="c-company" className={label}>Company <span className="font-normal text-white/45">(optional)</span></label><input id="c-company" name="company" autoComplete="organization" maxLength={160} className={field} /></div>
        <div><label htmlFor="c-topic" className={label}>Topic</label>
          <select id="c-topic" name="topic" defaultValue={TOPICS.some((t) => t.v === initialTopic) ? initialTopic : "general"} className={`${field} appearance-none bg-[length:16px] bg-[right_1rem_center] bg-no-repeat pr-10`} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 256 256' fill='%23a1a1aa'%3E%3Cpath d='M213.66 101.66l-80 80a8 8 0 0 1-11.32 0l-80-80a8 8 0 0 1 11.32-11.32L128 164.69l74.34-74.35a8 8 0 0 1 11.32 11.32Z'/%3E%3C/svg%3E\")" }}>
            {TOPICS.map((t) => <option key={t.v} value={t.v} className="bg-[#111]">{t.l}</option>)}
          </select></div>
      </div>
      <div><label htmlFor="c-message" className={label}>Message</label><textarea id="c-message" name="message" rows={6} maxLength={4000} placeholder="What are you working on, and how can we help?" className={`${field} resize-y`} aria-invalid={!!fieldErrors.message} aria-describedby={fieldErrors.message ? "message-err" : undefined} />{err("message")}</div>
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <div>
        <label className="flex items-start gap-3 text-sm leading-relaxed text-white/75">
          <input type="checkbox" name="consent" className="mt-1 h-4 w-4 shrink-0 accent-white" aria-invalid={!!fieldErrors.consent} aria-describedby={fieldErrors.consent ? "consent-err" : undefined} />
          I agree that Aitherly may store these details to reply to my message.
        </label>{err("consent")}
      </div>
      {error && <p role="alert" className="rounded-xl border border-[#e07a6a]/30 bg-[#e07a6a]/10 px-4 py-3 text-sm text-[#f0b3a6]">{error}</p>}
      <button type="submit" disabled={state === "sending"} className="self-start rounded-full bg-white px-6 py-3 text-sm font-medium text-black transition-opacity hover:opacity-90 disabled:opacity-60">{state === "sending" ? "Sending…" : "Send message"}</button>
    </form>
  );
}
