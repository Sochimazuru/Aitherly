/**
 * Product tour persistence: new accounts start 'pending', progress and completion are saved per
 * user, an interrupted tour resumes at its step, replay resets it, and a session can only change
 * its own user's state.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { auth } from "@aitherly/core";
import { boot, owner } from "./helpers";

const meta = { ip: "10.2.2.2", userAgent: "vitest" };
async function signedUp() {
  const email = `tour-${randomBytes(4).toString("hex")}@test.example`;
  await auth.register({ email, password: "correct horse battery staple", name: "Tia", acceptTerms: true }, meta);
  const mail = await owner(async (c) => (await c.query("SELECT text_body FROM core.email_outbox WHERE to_email = $1 AND template = 'verify_email' ORDER BY created_at DESC LIMIT 1", [email])).rows[0]);
  return auth.verifyEmail(/token=([A-Za-z0-9_-]{20,})/.exec(mail.text_body)![1], meta);
}

beforeAll(async () => { await boot(); });

describe("product tour state", () => {
  it("starts pending for a newly registered account", async () => {
    const s = await signedUp();
    expect(await auth.tourState(s.userId)).toEqual({ status: "pending", step: 0, isDemo: false });
  });

  it("saves progress, resumes at the saved step, and records completion and skipping", async () => {
    const s = await signedUp();
    await auth.setTourState(s.token, { status: "in_progress", step: 3 });
    expect(await auth.tourState(s.userId)).toMatchObject({ status: "in_progress", step: 3 });
    await auth.setTourState(s.token, { status: "completed", step: 7 });
    expect(await auth.tourState(s.userId)).toMatchObject({ status: "completed", step: 7 });
    // Replay restarts it; skipping keeps the step where the user stopped.
    await auth.setTourState(s.token, { status: "in_progress", step: 0 });
    await auth.setTourState(s.token, { status: "skipped", step: 2 });
    expect(await auth.tourState(s.userId)).toMatchObject({ status: "skipped", step: 2 });
  });

  it("clamps the step and refuses an unauthenticated update", async () => {
    const s = await signedUp();
    expect(await auth.setTourState(s.token, { status: "in_progress", step: 999 })).toEqual({ status: "in_progress", step: 50 });
    await expect(auth.setTourState("not-a-session", { status: "completed", step: 1 })).rejects.toThrow(/Sign in/);
  });

  it("a session changes only its own user's tour", async () => {
    const a = await signedUp();
    const b = await signedUp();
    await auth.setTourState(a.token, { status: "skipped", step: 1 });
    expect(await auth.tourState(b.userId)).toMatchObject({ status: "pending", step: 0 });
  });

  it("accounts that existed before the tour shipped are not shown it automatically", async () => {
    // Migration 0019 marked every pre-existing account completed. Seeded demo personas predate it.
    const n = await owner(async (c) => (await c.query(`SELECT count(*)::int AS n FROM core."user" WHERE created_at < (SELECT min(applied_at) FROM public.schema_migrations WHERE name LIKE '0019%') AND tour_status <> 'completed'`)).rows[0].n);
    expect(n).toBe(0);
  });
});
