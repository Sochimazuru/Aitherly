import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { demoAuthEnabled } from "@aitherly/config";
import { listDemoUsers, listUserWorkspaces, providerStatus, ROLE_LABEL } from "@aitherly/core";
import { ensurePlatform } from "@aitherly/platform";
import { Logo, Provenance } from "@/components/ui";
import { getUser } from "@/lib/server/auth";
import { AuthPanel } from "./auth-panel";
import { DemoSignIn } from "./demo-sign-in";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ mode?: string; email?: string; error?: string; message?: string }> }) {
  const sp = await searchParams;
  const initialMode = sp.mode === "new" ? "signup" : sp.mode === "forgot" ? "forgot" : "signin";
  const providers = { google: providerStatus("google"), github: providerStatus("github") };
  const initialEmail = typeof sp.email === "string" && sp.email.length <= 254 ? sp.email : "";
  await ensurePlatform();
  if (await getUser()) redirect("/app");
  const enabled = demoAuthEnabled();
  const users = enabled ? await listDemoUsers() : [];
  const personas = await Promise.all(users.map(async (u) => {
    const ws = await listUserWorkspaces(u.user_id);
    return { id: u.user_id, name: u.display_name, email: u.email, title: u.title ?? "", workspaces: ws.map((w) => ({ name: w.name, role: ROLE_LABEL[w.role] })) };
  }));
  return (
    <main id="main" className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)]">
      <section className="relative hidden flex-col justify-between border-r border-line bg-paper-2 p-12 lg:flex">
        <Link href="/" aria-label="Aitherly home" className="self-start text-ink"><Logo /></Link>
        <div className="flex max-w-[520px] flex-col gap-6 animate-enter">
          <h1 className="text-4xl font-semibold leading-[1.1] tracking-[-0.025em] text-ink">From a rough idea to first customers, and you can see where every answer came from.</h1>
          <p className="text-base leading-7 text-ink-2">Aitherly keeps your venture, its numbers, designs, agents and launch page in one workspace. Each claim is marked with its source, so a simulated opinion never passes for evidence.</p>
          <ul className="grid gap-2.5 text-sm text-ink-2">
            <li className="flex items-center gap-3"><Provenance kind="verified" /> backed by evidence you recorded</li>
            <li className="flex items-center gap-3"><Provenance kind="assumption" /> your belief, still to test</li>
            <li className="flex items-center gap-3"><Provenance kind="simulated" /> simulated buyers, an upper bound</li>
            <li className="flex items-center gap-3"><Provenance kind="ai_generated" /> drafted by a model, review it</li>
            <li className="flex items-center gap-3"><Provenance kind="calculated" /> computed from your inputs</li>
          </ul>
        </div>
        {enabled ? <p className="caption">Development build: demo accounts and a local test identity provider are enabled here and never in production.</p> : <span />}
      </section>
      <section className="flex flex-col justify-center px-4 py-10 sm:px-10">
        <div className="mx-auto flex w-full max-w-[440px] flex-col gap-6">
          <Link href="/" aria-label="Aitherly home" className="text-ink lg:hidden"><Logo /></Link>
          <AuthPanel initialMode={initialMode} initialEmail={initialEmail} providers={providers}
            error={typeof sp.error === "string" ? sp.error.slice(0, 40) : undefined} errorMessage={typeof sp.message === "string" ? sp.message.slice(0, 200) : undefined} />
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
