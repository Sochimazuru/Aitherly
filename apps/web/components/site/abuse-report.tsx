"use client";
import { useState } from "react";

/** Public copyright / abuse report → the takedown queue in the admin console (answered within 48 hours). */
export function AbuseReportForm() {
  const [f, setF] = useState({ subject: "", email: "", reason: "", website: "" });
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");
  const input = "h-10 rounded-lg border border-white/15 bg-transparent px-3 text-sm text-white placeholder:text-white/40 focus:border-spruce focus:outline-none";
  if (state === "sent") return <p className="text-white" role="status">Thank you. Your report is in our takedown queue; we respond within 48 hours.</p>;
  return (
    <form className="flex flex-col gap-3" onSubmit={async (e) => {
      e.preventDefault(); setState("sending");
      const r = await fetch("/api/v1/blueprint/abuse", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) });
      if (r.ok) setState("sent"); else { setState("error"); setMsg((await r.json().catch(() => ({})))?.error?.message ?? "Something went wrong. Email us instead."); }
    }}>
      <p>Report a blueprint, library item or upload you believe infringes your rights or breaks this policy.</p>
      <label className="flex flex-col gap-1.5"><span className="text-[13px] text-white">Link or item</span><input required minLength={3} maxLength={300} className={input} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></label>
      <label className="flex flex-col gap-1.5"><span className="text-[13px] text-white">Your email</span><input required type="email" className={input} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      <label className="flex flex-col gap-1.5"><span className="text-[13px] text-white">What is wrong, and your basis of rights</span><textarea required minLength={10} maxLength={4000} rows={4} className={`${input} h-auto py-2`} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></label>
      <input tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
      {state === "error" && <p className="text-danger" role="alert">{msg}</p>}
      <button type="submit" disabled={state === "sending"} className="h-10 self-start rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-60">{state === "sending" ? "Sending…" : "Send report"}</button>
    </form>
  );
}
