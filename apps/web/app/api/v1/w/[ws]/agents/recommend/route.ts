import { z } from "zod";
import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { enabledSpecialists, getPreset, recommendSpecialists } from "@aitherly/module-agents";

/** Which specialists (and which workflow) fit a request: the smallest useful set, with the reason. */
export const POST = route({ action: "project.read", body: z.object({ text: z.string().trim().min(3).max(2000) }) }, async ({ principal, body }) => {
  const enabled = await wsTx(principal, "app_agents", (tx) => enabledSpecialists(tx));
  const r = recommendSpecialists(body.text, { enabled, max: 2 });
  return { ...r, presetName: r.preset ? getPreset(r.preset)?.name ?? null : null };
});
