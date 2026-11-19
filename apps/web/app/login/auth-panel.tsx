"use client";
import Link from "next/link";
import { useState } from "react";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { AuthDivider } from "@/components/auth-divider";
import { Button, Field, Input } from "@/components/ui/client";
import { ProviderButtons, type ProviderState } from "@/components/auth/provider-buttons";
import { api } from "@/lib/client/api";

type Mode = "signin" | "signup" | "forgot";
type Sent = { kind: "verify" | "reset"; email: string } | null;

const ERRORS: Record<string, string> = {
  cancelled: "Sign-in was cancelled. You can try again or use another method.",
  oauth_failed: "We could not complete that sign-in. Try again.",
  oauth_unavailable: "That sign-in option is not available right now.",
  unknown_provider: "That sign-in option is not available.",
};

export function AuthPanel({ initialMode, initialEmail, providers, error, errorMessage, returnTo }: {
  returnTo?: string;
  initialMode: Mode; initialEmail: string; providers: Record<"google" | "github", ProviderState>; error?: string; errorMessage?: string;
}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [terms, setTerms] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(error ? (errorMessage || ERRORS[error] || ERRORS.oauth_failed) : null);
  const [unverified, setUnverified] = useState(false);
  const [sent, setSent] = useState<Sent>(null);

  const switchTo = (m: Mode) => { setMode(m); setErr(null); setUnverified(false); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null); setUnverified(false);
    try {
      if (mode === "signin") {
        const r = await api<{ redirect: string }>("/api/v1/auth/login", { body: { email, password, ...(returnTo ? { returnTo } : {}) } });
        window.location.assign(r.redirect);
        return;
      }
      if (mode === "signup") {
        await api("/api/v1/auth/register", { body: { email, password, name, acceptTerms: terms } });
        setSent({ kind: "verify", email });
      } else {
        await api("/api/v1/auth/password/forgot", { body: { email } });
        setSent({ kind: "reset", email });
      }
    } catch (ex) {
      const x = ex as { message: string; details?: { reason?: string } };
      setErr(x.message);
      setUnverified(x.details?.reason === "email_unverified");
    }
    setBusy(false);
  }

  if (sent) {
    return (
      <div className="flex flex-col gap-5 animate-enter" data-testid="auth-check-email">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Check your email</h1>
          <p className="text-sm leading-6 text-ink-2">
            {sent.kind === "verify"
              ? <>If <span className="font-medium text-ink">{sent.email}</span> can be used for a new account, we have sent a link to confirm it. The link works once and expires in 24 hours.</>
              : <>If an account uses <span className="font-medium text-ink">{sent.email}</span>, we have sent a link to choose a new password. It expires in 30 minutes.</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => { setSent(null); switchTo("signin"); }}>Back to sign in</Button>
          {sent.kind === "verify" && <Button variant="ghost" onClick={async () => { await api("/api/v1/auth/resend", { body: { email: sent.email } }).catch(() => null); }}>Send the link again</Button>}
        </div>
      </div>
    );
  }

  const heading = mode === "signup" ? "Create your account" : mode === "forgot" ? "Reset your password" : "Sign in to Aitherly";
  return (
    <div className="flex flex-col gap-6 animate-enter">
      <div className="flex flex-col gap-1.5">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{heading}</h1>
        <p className="text-sm text-muted">
          {mode === "signup" ? "Start with Google, GitHub or your email. Every method leads to the same workspace."
            : mode === "forgot" ? "Enter your account email and we will send you a reset link."
            : "Welcome back. Choose how you signed up."}
        </p>
      </div>

      {mode !== "forgot" && (
        <>
          <ProviderButtons status={providers} returnTo={returnTo} />
          <AuthDivider>or</AuthDivider>
        </>
      )}

      <form className="flex flex-col gap-4" onSubmit={submit} noValidate={false}>
        {mode === "signup" && (
          <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoComplete="name" /></Field>
        )}
        <Field label="Email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254} autoComplete="email" inputMode="email" /></Field>
        {mode !== "forgot" && (
          <Field label="Password" hint={mode === "signup" ? "At least 10 characters. A short phrase works well." : undefined}>
            <div className="relative">
              <Input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === "signup" ? 10 : 1} maxLength={128}
                autoComplete={mode === "signup" ? "new-password" : "current-password"} className="pr-11" />
              <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-faint transition-colors hover:text-ink">
                {show ? <EyeOffIcon className="size-[18px]" /> : <EyeIcon className="size-[18px]" />}
              </button>
            </div>
          </Field>
        )}
        {mode === "signin" && (
          <button type="button" onClick={() => switchTo("forgot")} className="-mt-2 self-end text-[13px] text-muted underline-offset-4 hover:text-ink hover:underline">Forgot your password?</button>
        )}
        {mode === "signup" && (
          <label className="flex items-start gap-3 text-[13px] leading-5 text-ink-2">
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} required className="mt-0.5 size-4 shrink-0 accent-[var(--spruce)]" />
            <span>I agree to the <Link href="/legal/terms" className="text-ink underline underline-offset-4" target="_blank">Terms of Service</Link> and have read the <Link href="/legal/privacy" className="text-ink underline underline-offset-4" target="_blank">Privacy Policy</Link>.</span>
          </label>
        )}
        {err && (
          <div role="alert" className="rounded-lg border border-ember/30 bg-ember-soft px-3 py-2.5 text-[13px] text-ink">
            {err}
            {unverified && <> <button type="button" className="underline underline-offset-4" onClick={async () => { await api("/api/v1/auth/resend", { body: { email } }).catch(() => null); setErr("We have sent a new confirmation link."); setUnverified(false); }}>Send it again</button></>}
          </div>
        )}
        <Button type="submit" loading={busy} className="h-11 w-full rounded-full">
          {mode === "signup" ? "Create account" : mode === "forgot" ? "Send reset link" : "Sign in"}
        </Button>
      </form>

      <p className="text-center text-[13px] text-muted">
        {mode === "signin" ? <>New to Aitherly? <button type="button" className="font-medium text-ink underline-offset-4 hover:underline" onClick={() => switchTo("signup")}>Create an account</button></>
          : <>Already have an account? <button type="button" className="font-medium text-ink underline-offset-4 hover:underline" onClick={() => switchTo("signin")}>Sign in</button></>}
      </p>
      {(mode === "signup" || mode === "signin") && <p className="text-center text-[12px] leading-5 text-faint" data-testid="oauth-consent">If continuing with Google or GitHub creates a new account, you agree to the <Link href="/legal/terms" className="underline underline-offset-4" target="_blank">Terms of Service</Link> and confirm you have read the <Link href="/legal/privacy" className="underline underline-offset-4" target="_blank">Privacy Policy</Link>.</p>}
    </div>
  );
}
