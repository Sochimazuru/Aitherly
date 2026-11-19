import { z } from "zod";
import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { blueprint } from "@aitherly/module-blueprint";
import { track } from "@/lib/server/analytics";

export const GET = route({ action: "project.read" }, async ({ principal }) => wsTx(principal, "app_blueprint", (tx) => blueprint.listJobs(tx)));

/** Step 2: start a breakdown or a blueprint. Credits and caps are checked and reserved before the job exists. */
export const POST = route({ action: "run.start", body: z.object({
  mode: z.enum(["breakdown", "blueprint"]), videoId: z.string().uuid().optional(), link: z.string().url().max(500).optional(),
  attestation: z.boolean().optional(), title: z.string().max(200).optional(),
}).refine((b) => !!b.videoId !== !!b.link, "Upload a video or paste a link.") }, async ({ principal, body }) => {
  const out = await wsTx(principal, "app_blueprint", (tx) => blueprint.submitJob(tx, principal, body));
  track(principal.userId, "upload_submitted", { mode: body.mode, source: body.link ? "link" : "upload" });
  return out;
});
