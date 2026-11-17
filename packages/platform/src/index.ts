/**
 * Platform assembly: injects every module's agents, tools, mock responders and outbox
 * handlers into the Infrastructure runtime. The runtime itself never imports modules.
 */
import { registerAgent, registerTool, onOutbox, syncAgentVersions, mockEmail, webTools } from "@aitherly/infra";
import { withTx } from "@aitherly/db";
import { founderAgents, founderTools, registerFounderResponders } from "@aitherly/module-founder";
import { designAgents, designTools, registerDesignResponders } from "@aitherly/module-design";
import { growthAgents, growthTools, registerGrowthResponders, growth } from "@aitherly/module-growth";
import { agentAgents, agentTools, registerAgentResponders } from "@aitherly/module-agents";

const g = globalThis as unknown as { __aitherlyBooted?: boolean; __aitherlySynced?: Promise<void> };

export function bootPlatform() {
  if (g.__aitherlyBooted) return;
  for (const t of [...webTools, ...founderTools, ...designTools, ...growthTools, ...agentTools]) registerTool(t);
  for (const a of [...founderAgents, ...designAgents, ...growthAgents, ...agentAgents]) registerAgent(a as any);
  registerFounderResponders();
  registerDesignResponders();
  registerGrowthResponders();
  registerAgentResponders();

  onOutbox("form.submitted", async (e) => {
    if (!e.workspaceId) return;
    await withTx({ role: "app_growth", workspaceId: e.workspaceId }, async (tx) => {
      const r = await growth.ingestSubmission(tx, e.payload.submissionId);
      if (r === "added") {
        await tx.as("app_growth", () => tx.query(
          `INSERT INTO core.notification(workspace_id, kind, title, body, link) VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, 'growth.signup', 'Waitlist sign-up received', 'Someone opted in on your landing page with consent recorded.', '/growth/waitlist')`));
      }
      await tx.as("app_infra", () => tx.query("UPDATE infra.form_submission SET processed_at = now() WHERE id = $1", [e.payload.submissionId]));
    });
  });
  onOutbox("approval.requested", async (e) => {
    // Email is a mock adapter in this build: nothing leaves the machine.
    await mockEmail.send({ to: "workspace-admins@example.invalid", subject: "Approval needed in Aitherly", text: `Approval ${e.payload.approvalId}` });
  });
  g.__aitherlyBooted = true;
}

/** Boot and mirror agent definitions into runtime.agent_version (once per process). */
export async function ensurePlatform() {
  bootPlatform();
  g.__aitherlySynced ??= syncAgentVersions();
  await g.__aitherlySynced;
}
