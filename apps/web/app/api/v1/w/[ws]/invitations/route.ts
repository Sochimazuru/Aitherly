import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { InvitationBody } from "@aitherly/contracts";
import { createInvitation, listInvitations } from "@aitherly/core";
import { mockEmail } from "@aitherly/infra";
export const GET = route({ action: "members.invite" }, async ({ principal }) => wsTx(principal, "app_core", (tx) => listInvitations(tx)));
export const POST = route({ action: "members.invite", body: InvitationBody }, async ({ principal, body }) => {
  const inv = await wsTx(principal, "app_core", (tx) => createInvitation(tx, principal, body.email, body.role));
  const mail = await mockEmail.send({ to: body.email, subject: "You are invited to an Aitherly workspace", text: "Invitation (local demo)" });
  return { invitation: inv, email: mail };
});
