import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { design, ExportBody } from "@aitherly/module-design";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";
import { AppError, billing } from "@aitherly/core";
export const GET = route({ action: "project.read" }, async ({ principal, req }) => wsTx(principal, "app_design", (tx) => design.listSpaces(tx, req.nextUrl.searchParams.get("projectId") ?? undefined)));
export const POST = route({ action: "design.write", body: z.object({ projectId: z.string().uuid(), name: z.string().trim().min(1).max(80), platform: z.enum(["web", "mobile"]), brief: z.string().trim().max(2000).default("") }) },
  async ({ principal, body }) => {
    const plan = await wsTx(principal, "app_billing", (tx) => billing.currentPlan(tx));
    const count = (await wsTx(principal, "app_design", (tx) => design.listSpaces(tx))).length;
    if (count >= (plan.quotas.design_spaces ?? 2)) throw new AppError("plan_required", `Your ${plan.name} plan includes ${plan.quotas.design_spaces} design spaces.`);
    return json(await wsTx(principal, "app_design", (tx) => design.createSpace(tx, principal, body)), 201);
  });
