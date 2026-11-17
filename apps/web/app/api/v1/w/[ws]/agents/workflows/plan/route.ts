import { z } from "zod";
import { route } from "@/lib/server/api";
import { AppError } from "@aitherly/core";
import { getPreset, planWorkflow } from "@aitherly/module-agents";

/** The execution plan and credit estimate for a preset with the user's choices, before anything starts. */
export const POST = route({ action: "project.read", body: z.object({
  presetId: z.string().max(60), hasProject: z.boolean(),
  disabled: z.array(z.string().max(100)).max(60).optional(), enabled: z.array(z.string().max(100)).max(60).optional(),
  added: z.array(z.object({ stageId: z.string().max(40), id: z.string().max(80) })).max(12).optional(),
}) }, async ({ body }) => {
  if (!getPreset(body.presetId)) throw new AppError("not_found", "Unknown workflow");
  return planWorkflow(body.presetId, body);
});
