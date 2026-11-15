import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@aitherly/core";
import { AuthShell } from "@/components/auth/auth-shell";
import { getUser } from "@/lib/server/auth";
import { AcceptInvite } from "./accept";

export const metadata: Metadata = { title: "Workspace invitation", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Invitation links land here. Joining needs a signed-in account with the invited, verified email. */
export default async function InvitePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const inv = await auth.previewInvitation(token);
  const user = await getUser();
  const dead = !inv || inv.status !== "pending" || inv.expired;
  return (
    <AuthShell>
      <div className="flex flex-col gap-4" data-testid="invite-panel">
        {dead ? <>
          <h1 className="heading-page">This invitation is not valid</h1>
          <p className="text-sm leading-6 text-ink-2">{inv?.status === "accepted" ? "It has already been accepted." : inv?.expired ? "It has expired." : "It may have been revoked or the link is incomplete."} Ask the person who invited you for a new one.</p>
          <Link href="/login" className="text-sm font-medium text-ink underline underline-offset-4">Go to sign in</Link>
        </> : <>
          <h1 className="heading-page">Join {inv.workspace_name}</h1>
          <p className="text-sm leading-6 text-ink-2">{inv.inviter} invited <strong className="text-ink">{inv.email}</strong> to this Aitherly workspace as {inv.role === "admin" ? "an admin" : inv.role === "viewer" ? "a viewer" : "a member"}.</p>
          {user
            ? user.email === inv.email
              ? <AcceptInvite token={token} />
              : <p className="text-sm leading-6 text-ink-2">You are signed in as {user.email}. Sign out and sign in with {inv.email} to accept.</p>
            : <div className="flex flex-col gap-2">
                <p className="text-sm leading-6 text-ink-2">Sign in or create an account with {inv.email}, then open this invitation link again to join.</p>
                <Link href={`/login?mode=signup&email=${encodeURIComponent(inv.email)}`} className="inline-flex h-11 items-center justify-center rounded-full bg-ink text-sm font-medium text-paper">Create an account</Link>
                <Link href={`/login?email=${encodeURIComponent(inv.email)}`} className="text-center text-sm font-medium text-ink underline underline-offset-4">I already have an account</Link>
              </div>}
        </>}
      </div>
    </AuthShell>
  );
}
