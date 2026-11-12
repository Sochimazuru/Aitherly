import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { z } from "zod";
import { updateWorkspace, createProject, saveBrief } from "@aitherly/core";

const Body = z.object({ workspaceName: z.string().trim().min(1).max(80), venture: z.object({ name: z.string().trim().min(1).max(80), tagline: z.string().trim().max(160).default(""), problem: z.string().trim().max(2000).default(""), customer: z.string().trim().max(2000).default("") }) });

export const POST = route({ action: "workspace.update", body: Body }, async ({ principal, body }) => {
  const project = await wsTx(principal, "app_core", async (tx) => {
    await updateWorkspace(tx, principal, { name: body.workspaceName, onboarded: true });
    const p = await createProject(tx, principal, { name: body.venture.name, tagline: body.venture.tagline });
    await saveBrief(tx, principal, p.id, { problem: body.venture.problem, customer: body.venture.customer, solution: body.venture.tagline, market: "", business_model: "", differentiation: "" });
    return p;
  });
  return { projectId: project.id };
});
