import type { Metadata } from "next";
import { cookies } from "next/headers";
import { auth, providerStatus, SESSION_COOKIE } from "@aitherly/core";
import { PageHeader } from "@/components/ui";
import { requireWorkspace } from "@/lib/server/auth";
import { SecurityPanel } from "./security-panel";

export const metadata: Metadata = { title: "Security" };
export const dynamic = "force-dynamic";

const EVENT: Record<string, string> = {
  "auth.signed_in": "Signed in", "auth.registered": "Account created", "auth.email_verified": "Email confirmed", "auth.password_changed": "Password changed",
  "auth.password_added": "Password added", "auth.password_reset": "Password reset", "auth.email_change_requested": "Email change requested", "auth.email_changed": "Email changed",
  "auth.provider_connected": "Provider connected", "auth.provider_disconnected": "Provider disconnected", "auth.sessions_revoked": "Sessions signed out", "auth.deletion_requested": "Deletion requested",
};

export default async function SecurityPage({ params, searchParams }: { params: Promise<{ ws: string }>; searchParams: Promise<{ connected?: string; error?: string; message?: string; provider?: string }> }) {
  const { ws } = await params;
  const sp = await searchParams;
  const { user } = await requireWorkspace(ws);
  const token = (await cookies()).get(SESSION_COOKIE)?.value ?? "";
  const [c, sessions, current] = await Promise.all([auth.connections(user.user_id), auth.listSessions(token), auth.sessionByToken(token)]);
  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow="Settings" title="Security" description="How you sign in to Aitherly, where you are signed in, and your account's security history." />
      <SecurityPanel
        email={c.email} emailVerified={c.emailVerified} hasPassword={!!c.password} isDemo={user.is_demo}
        identities={c.identities.map((i) => ({ provider: i.provider, email: i.email, name: i.display_name, connectedAt: i.created_at }))}
        providers={{ google: providerStatus("google"), github: providerStatus("github") }}
        sessions={sessions} fresh={current ? auth.isFresh(current) : false}
        events={c.events.map((e) => ({ label: EVENT[e.action] ?? e.action, at: e.at, detail: (e.data?.provider ?? e.data?.method ?? "") as string }))}
        notice={sp.connected ? { tone: "ok", text: `${sp.connected === "google" ? "Google" : "GitHub"} is now connected.` } : sp.error ? { tone: "error", text: sp.message ?? (sp.error === "reauth_required" ? "Confirm it is you first, then connect again." : "That did not work. Try again.") } : null}
      />
    </div>
  );
}
