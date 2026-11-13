import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { testIdentityProviderEnabled } from "@aitherly/config";
import { AuthShell } from "@/components/auth/auth-shell";
import { GitHubMark, GoogleMark } from "@/components/auth/provider-buttons";

export const metadata: Metadata = { title: "Test identity provider", robots: { index: false } };
export const dynamic = "force-dynamic";

/**
 * Development-only stand-in for Google/GitHub consent while real credentials are absent.
 * 404 in production or when credentials are configured. It never sees a real password.
 */
export default async function TestIdp({ params, searchParams }: { params: Promise<{ provider: string }>; searchParams: Promise<Record<string, string>> }) {
  const { provider } = await params;
  const sp = await searchParams;
  if ((provider !== "google" && provider !== "github") || !testIdentityProviderEnabled(provider)) notFound();
  const name = provider === "google" ? "Google" : "GitHub";
  const hidden = ["state", "nonce", "code_challenge"].map((k) => <input key={k} type="hidden" name={k} value={sp[k] ?? ""} />);
  const input = "h-10 rounded-lg border border-line bg-surface px-3 text-sm text-ink";
  return (
    <AuthShell>
      <div className="flex items-center gap-3">{provider === "google" ? <GoogleMark size={22} /> : <GitHubMark size={22} />}<h1 className="heading-page">Test {name} sign-in</h1></div>
      <p className="text-sm leading-6 text-muted">Development only. This page stands in for {name} until real credentials are configured, and checks the same state, nonce and PKCE values.</p>
      <form method="post" action={`/api/v1/auth/dev-oauth/${provider}`} className="flex flex-col gap-3">
        {hidden}
        <label className="flex flex-col gap-1 text-[13px] text-ink-2">Account id at {name}<input name="subject" required defaultValue={`${provider}-test-1001`} className={input} /></label>
        <label className="flex flex-col gap-1 text-[13px] text-ink-2">Name<input name="name" defaultValue="Test Founder" className={input} /></label>
        <label className="flex flex-col gap-1 text-[13px] text-ink-2">Email shared by {name} (leave empty for a private email)<input name="email" type="email" defaultValue="test.founder@example.com" className={input} /></label>
        <label className="flex items-center gap-2 text-[13px] text-ink-2"><input name="verified" type="checkbox" defaultChecked className="size-4 accent-white" /> {name} reports this email as verified</label>
        <button type="submit" className="mt-2 h-11 rounded-full bg-white text-sm font-medium text-black transition-opacity hover:opacity-90" data-testid="test-idp-continue">Continue as this account</button>
      </form>
    </AuthShell>
  );
}
