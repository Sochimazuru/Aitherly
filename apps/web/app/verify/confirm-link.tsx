"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/client";
import { api } from "@/lib/client/api";

const COPY = {
  signup: { title: "Confirm your email", body: "Confirm this address to finish creating your Aitherly account.", cta: "Confirm and continue" },
  oauth: { title: "Finish signing up", body: "Confirm this address to create your account and connect your sign-in provider.", cta: "Confirm and continue" },
  email: { title: "Confirm your new email", body: "Confirm that this address should become the email for your Aitherly account.", cta: "Confirm new email" },
};

export function ConfirmLink({ token, kind }: { token: string; kind: "signup" | "oauth" | "email" }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">(token ? "idle" : "error");
  const [msg, setMsg] = useState(token ? "" : "This link is incomplete. Request a new one.");
  const c = COPY[kind];
  async function go() {
    setState("busy");
    try {
      const r = await api<{ redirect: string }>("/api/v1/auth/verify", { body: { token, kind } });
      setState("done");
      window.location.assign(r.redirect);
    } catch (e) { setMsg((e as Error).message); setState("error"); }
  }
  return (
    <div className="flex flex-col gap-4" data-testid="verify-panel" data-state={state}>
      <h1 className="heading-page">{state === "error" ? "This link did not work" : c.title}</h1>
      <p className="text-sm leading-6 text-ink-2">{state === "error" ? msg : c.body}</p>
      {state === "error"
        ? <Link href="/login" className="text-sm font-medium text-ink underline underline-offset-4">Back to sign in</Link>
        : <Button onClick={go} loading={state === "busy" || state === "done"} className="h-11 w-full rounded-full">{c.cta}</Button>}
    </div>
  );
}
