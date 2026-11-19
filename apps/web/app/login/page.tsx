import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { demoAuthEnabled } from "@aitherly/config";
import { listDemoUsers, listUserWorkspaces, providerStatus, ROLE_LABEL } from "@aitherly/core";
import { ensurePlatform } from "@aitherly/platform";
import { Logo } from "@/components/ui";
import { DecorIcon } from "@/components/decor-icon";
import { ScanSearchIcon, FileTextIcon, WalletIcon } from "lucide-react";
import { getUser } from "@/lib/server/auth";
import { AuthPanel } from "./auth-panel";
import { DemoSignIn } from "./demo-sign-in";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ mode?: string; email?: string; error?: string; message?: string; next?: string }> }) {
  const sp = await searchParams;
  const initialMode = sp.mode === "new" ? "signup" : sp.mode === "forgot" ? "forgot" : "signin";
  const providers = { google: providerStatus("google"), github: providerStatus("github") };
  const initialEmail = typeof sp.email === "string" && sp.email.length <= 254 ? sp.email : "";
  // Continue to a dashboard page after sign-in (e.g. billing from the pricing page). Only same-site /dashboard paths.
  const returnTo = typeof sp.next === "string" && /^\/dashboard(\/[A-Za-z0-9/_-]*)?$/.test(sp.next) ? sp.next : undefined;
  await ensurePlatform();
  if (await getUser()) redirect(returnTo ?? "/dashboard");
  const enabled = demoAuthEnabled();
  const users = enabled ? await listDemoUsers() : [];
  const personas = await Promise.all(users.map(async (u) => {
    const ws = await listUserWorkspaces(u.user_id);
    return { id: u.user_id, name: u.display_name, email: u.email, title: u.title ?? "", workspaces: ws.map((w) => ({ name: w.name, role: ROLE_LABEL[w.role] })) };
  }));
  return (
    <main id="main" className="grid min-h-screen overflow-x-clip lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)]">
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-paper-2 p-12 lg:flex">
        <div aria-hidden="true" className="hero-orb hero-orb-a" style={{ width: 620, height: 620, left: "-20%", top: "-25%" }} />
        <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
        <Link href="/" aria-label="Aitherly home" className="relative self-start text-ink"><Logo /></Link>
        <div className="relative flex max-w-[520px] flex-col gap-7 animate-enter">
          <h1 className="font-heading text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-ink xl:text-5xl">Every great video has a plan. Now you can see it.</h1>
          <p className="text-base leading-7 text-ink-2">Upload any video and get the complete production plan behind it, so you ship yours in 2–3 takes, not 10.</p>
          <ul className="grid gap-3 text-sm text-ink-2">
            <li className="flex items-center gap-3"><span className="flex size-8 items-center justify-center rounded-lg border border-line bg-surface"><ScanSearchIcon className="size-4 text-spruce" /></span>Shot-by-shot breakdown, free every month</li>
            <li className="flex items-center gap-3"><span className="flex size-8 items-center justify-center rounded-lg border border-line bg-surface"><FileTextIcon className="size-4 text-spruce" /></span>Script skeleton, character bible and prompts</li>
            <li className="flex items-center gap-3"><span className="flex size-8 items-center justify-center rounded-lg border border-line bg-surface"><WalletIcon className="size-4 text-spruce" /></span>Pay in naira with Paystack, no dollar card</li>
          </ul>
        </div>
        {enabled ? <p className="caption relative">Development build: demo accounts and a local test identity provider are enabled here and never in production.</p> : <span />}
      </section>
      <section className="flex flex-col justify-center px-4 py-10 sm:px-10">
        <div className="mx-auto flex w-full max-w-[440px] flex-col gap-6">
          <Link href="/" aria-label="Aitherly home" className="text-ink lg:hidden"><Logo /></Link>
          <div className="relative bg-[radial-gradient(50%_80%_at_20%_0%,rgb(111_181_154/0.10),transparent)] p-6 sm:p-8">
            <div className="absolute -inset-y-6 -left-px w-px bg-border" />
            <div className="absolute -inset-y-6 -right-px w-px bg-border" />
            <div className="absolute -inset-x-6 -top-px h-px bg-border" />
            <div className="absolute -inset-x-6 -bottom-px h-px bg-border" />
            <DecorIcon position="top-left" />
            <DecorIcon position="bottom-right" />
          <AuthPanel initialMode={initialMode} initialEmail={initialEmail} providers={providers} returnTo={returnTo}
            error={typeof sp.error === "string" ? sp.error.slice(0, 40) : undefined} errorMessage={typeof sp.message === "string" ? sp.message.slice(0, 200) : undefined} />
          </div>
          {enabled && (
            <section aria-label="Demo accounts" className="mt-4 border-t border-line pt-6">
              <DemoSignIn personas={personas} />
            </section>
          )}
        </div>
      </section>
    </main>
  );
}
