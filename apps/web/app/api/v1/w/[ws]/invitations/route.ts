import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { InvitationBody } from "@aitherly/contracts";
import { createInvitation, listInvitations, sendAccountEmail, authLink } from "@aitherly/core";
export const GET = route({ action: "members.invite" }, async ({ principal }) => wsTx(principal, "app_core", (tx) => listInvitations(tx)));
const ROLE: Record<string, string> = { admin: "an admin", member: "a member", viewer: "a viewer" };
/** Creates the invitation and queues the invitation email in the same transaction. */
export const POST = route({ action: "members.invite", body: InvitationBody }, async ({ principal, body, user }) => {
  const inv = await wsTx(principal, "app_core", async (tx) => {
    const created = await createInvitation(tx, principal, body.email, body.role);
    const ws = await tx.one<{ name: string }>("SELECT name FROM core.workspace WHERE id = $1", [principal.workspaceId]);
    await sendAccountEmail(tx, created.email, { kind: "workspace_invitation", inviter: user.display_name, workspace: ws.name, role: ROLE[body.role] ?? body.role, link: authLink("/invite", { token: created.token }) });
    return created;
  });
  const { token: _token, ...invitation } = inv;
  return { invitation };
});
