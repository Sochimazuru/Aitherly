/**
 * Aitherly Blueprint: entitlements and caps, charging BEFORE a job exists (seat → allowance → credits), naira checkout
 * granting blueprint credits exactly once, library unlock, deletion, tenant isolation and the worker-only functions.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { payments, PaystackGateway, AppError } from "@aitherly/core";
import { resetEnvForTests } from "@aitherly/config";
import { blueprint, blueprintStorage, isSupportedLink } from "@aitherly/module-blueprint";
import { boot, newTenant, owner, as, type Tenant } from "./helpers";
import { PaystackFake } from "./paystack-fake";

const dir = mkdtempSync(join(tmpdir(), "bp-it-"));
const tx = <T>(t: Tenant, fn: Parameters<typeof as<T>>[2]) => as(t, "app_blueprint", fn);
const grant = (t: Tenant, n: number) => owner((c) => c.query("INSERT INTO blueprint.credit_ledger(workspace_id, delta, reason, ref) VALUES ($1, $2, 'admin_grant', $3)", [t.workspaceId, n, randomUUID()]));
async function uploaded(t: Tenant) {
  const u = await tx(t, (x) => blueprint.createUpload(x, t.p, { filename: "story.mp4", size: 2048 }));
  const path = new URL(u.upload.url, "http://x").searchParams.get("path")!;
  await blueprintStorage.localPut("videos-inbox", path, new Uint8Array(2048));
  return u.videoId;
}

let fake: PaystackFake;
beforeAll(async () => {
  await boot();
  Object.assign(process.env, { BLUEPRINT_STORAGE: "local", BLUEPRINT_LOCAL_STORAGE_DIR: dir, PAYSTACK_CURRENCY: "NGN" });
  resetEnvForTests();
  fake = await new PaystackFake().start();
  payments.setGatewayForTests(new PaystackGateway({ mode: "test", secretKey: fake.secret, apiBase: fake.url }));
  await owner((c) => c.query("DELETE FROM billing.payment_environment"));
});
afterAll(async () => {
  payments.setGatewayForTests(undefined); await fake.stop();
  delete process.env.BLUEPRINT_STORAGE; delete process.env.BLUEPRINT_LOCAL_STORAGE_DIR; delete process.env.PAYSTACK_CURRENCY; resetEnvForTests();
});

describe("entitlements and charging", () => {
  it("free plan: 2 breakdowns a month, no blueprint without credits", async () => {
    const T = await newTenant("starter");
    const e = await tx(T, (x) => blueprint.entitlements(x, T.p));
    expect(e).toMatchObject({ credits: 0, breakdownsLeft: 2, canBlueprint: false, source: null });
    for (let i = 0; i < 2; i++) expect((await tx(T, async (x) => blueprint.submitJob(x, T.p, { mode: "breakdown", videoId: await uploaded(T) }))).chargeSource).toBe("free");
    const third = await tx(T, async (x) => blueprint.submitJob(x, T.p, { mode: "breakdown", videoId: await uploaded(T) })).catch((e) => e);
    expect(third).toBeInstanceOf(AppError); expect(third.code).toBe("insufficient_credits");
    const bp = await tx(T, async (x) => blueprint.submitJob(x, T.p, { mode: "blueprint", videoId: await uploaded(T) })).catch((e) => e);
    expect(bp.message).toBe("You've used this month's blueprints. Grab credits — they never expire.");
    // Nothing was created for the refused requests.
    expect(Number((await owner((c) => c.query("SELECT count(*) FROM blueprint.job WHERE workspace_id = $1", [T.workspaceId]))).rows[0].count)).toBe(2);
  });

  it("credits are reserved before the job exists (one per blueprint), never below zero", async () => {
    const T = await newTenant("starter");
    await grant(T, 1);
    const ok = await tx(T, async (x) => blueprint.submitJob(x, T.p, { mode: "blueprint", videoId: await uploaded(T) }));
    expect(ok).toMatchObject({ chargeSource: "credits", credits: 1 });
    expect(await tx(T, (x) => blueprint.balance(x))).toBe(0);
    const again = await tx(T, async (x) => blueprint.submitJob(x, T.p, { mode: "blueprint", videoId: await uploaded(T) })).catch((e) => e);
    expect(again.code).toBe("insufficient_credits");
    const ledger = (await owner((c) => c.query("SELECT delta::float, reason, ref FROM blueprint.credit_ledger WHERE workspace_id = $1 ORDER BY created_at", [T.workspaceId]))).rows;
    expect(ledger.at(-1)).toEqual({ delta: -1, reason: "consumption", ref: `job:${ok.jobId}` });
  });

  it("concurrent submissions cannot overspend the last credit", async () => {
    const T = await newTenant("starter");
    await grant(T, 1);
    const vids = [await uploaded(T), await uploaded(T), await uploaded(T)];
    const results = await Promise.allSettled(vids.map((v) => tx(T, (x) => blueprint.submitJob(x, T.p, { mode: "blueprint", videoId: v }))));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await tx(T, (x) => blueprint.balance(x))).toBe(0);
  });

  it("Student Pro allowance is used before credits; an academy seat before both", async () => {
    const T = await newTenant("starter");
    await grant(T, 3);
    await owner(async (c) => { await c.query("UPDATE core.workspace SET plan_key = 'bp_pro' WHERE id = $1", [T.workspaceId]); await c.query("UPDATE billing.subscription SET plan_key = 'bp_pro', status = 'active' WHERE workspace_id = $1", [T.workspaceId]); });
    const pro = await tx(T, async (x) => blueprint.submitJob(x, T.p, { mode: "blueprint", videoId: await uploaded(T) }));
    expect(pro.chargeSource).toBe("allowance");
    expect(await tx(T, (x) => blueprint.balance(x))).toBe(3);
    expect((await tx(T, (x) => blueprint.entitlements(x, T.p))).allowanceLeft).toBe(9);
    await owner((c) => c.query("INSERT INTO blueprint.academy(workspace_id, seat_limit, monthly_seat_cap) VALUES ($1, 20, 5)", [T.workspaceId]));
    const seat = await tx(T, async (x) => blueprint.submitJob(x, T.p, { mode: "blueprint", videoId: await uploaded(T) }));
    expect(seat.chargeSource).toBe("seat");
    expect((await tx(T, (x) => blueprint.entitlements(x, T.p))).seat).toMatchObject({ cap: 5, used: 1, left: 4 });
  });

  it("an upload that has not arrived in storage cannot start a job; link mode needs the attestation", async () => {
    const T = await newTenant("starter");
    const u = await tx(T, (x) => blueprint.createUpload(x, T.p, { filename: "a.mov", size: 100 }));
    expect((await tx(T, (x) => blueprint.submitJob(x, T.p, { mode: "breakdown", videoId: u.videoId })).catch((e) => e)).code).toBe("conflict");
    expect((await tx(T, (x) => blueprint.submitJob(x, T.p, { mode: "breakdown", link: "https://www.tiktok.com/@aitherly/video/7400000000000000002" })).catch((e) => e)).code).toBe("validation_failed");
    const ok = await tx(T, (x) => blueprint.submitJob(x, T.p, { mode: "breakdown", link: "https://www.tiktok.com/@aitherly/video/7400000000000000002", attestation: true }));
    expect((await owner((c) => c.query("SELECT attestation FROM blueprint.job WHERE id = $1", [ok.jobId]))).rows[0].attestation).toBe(true);
  });
});

describe("naira checkout grants blueprint credits", () => {
  it("bp_5 is charged as listed in NGN (no conversion) and grants 5 credits exactly once", async () => {
    const T = await newTenant("starter");
    const q = await payments.quoteCheckout(T.p, { topup: "bp_5" });
    expect(q).toMatchObject({ priceAmountMinor: 750000, priceCurrency: "NGN", amountMinor: 750000, currency: "NGN", fx: null });
    const c = await payments.startCheckout(T.p, { email: "creator@test.example" }, { topup: "bp_5" }, null);
    expect(c).toMatchObject({ amountMinor: 750000, currency: "NGN" });
    fake.settle(c.reference);
    expect(await payments.confirmPayment(c.reference, "return")).toEqual({ status: "success", applied: true });
    const ev = fake.chargeSuccess(c.reference);
    expect(await payments.handleWebhook("paystack", ev.raw, ev.headers)).toMatchObject({ status: 200 });
    expect(await payments.confirmPayment(c.reference, "webhook")).toEqual({ status: "success", applied: false });
    expect(await tx(T, (x) => blueprint.balance(x))).toBe(5);
    // AI credits (the earlier product's balance) are untouched.
    const ai = (await owner((c2) => c2.query("SELECT count(*) FROM billing.credit_grant WHERE workspace_id = $1 AND source LIKE 'paystack:%'", [T.workspaceId]))).rows[0].count;
    expect(Number(ai)).toBe(0);
  });

  it("retired USD items cannot be bought", async () => {
    const T = await newTenant("starter");
    const e = await payments.quoteCheckout(T.p, { topup: "credits_250" }).catch((x) => x);
    expect(e.message).toMatch(/not available/);
  });
});

describe("library, deletion and isolation", () => {
  it("a library blueprint is a preview until unlocked for half a credit, once", async () => {
    const slug = `lib-${randomUUID().slice(0, 8)}`;
    await owner((c) => c.query("INSERT INTO blueprint.library_item(slug, title, niche, summary, payload, version) VALUES ($1, 'Tortoise tale', 'folktale', 's', $2, 'v1')",
      [slug, JSON.stringify({ meta: { title: "Tortoise tale" }, retention: { hook_pattern: "Cold open" }, scenes: [{ id: "1" }, { id: "2" }, { id: "3" }], characters: [{ name: "x" }] })]));
    const T = await newTenant("starter");
    await grant(T, 1);
    const preview = await tx(T, (x) => blueprint.openLibraryItem(x, T.p, slug));
    expect(preview.unlocked).toBe(false); expect(preview.item.payload.scenes).toHaveLength(2); expect(preview.item.payload.characters).toBeUndefined();
    const full = await tx(T, (x) => blueprint.openLibraryItem(x, T.p, slug, true));
    expect(full.unlocked).toBe(true); expect(full.item.payload.characters).toHaveLength(1);
    await tx(T, (x) => blueprint.openLibraryItem(x, T.p, slug, true));
    expect(await tx(T, (x) => blueprint.balance(x))).toBe(0.5);
  });

  it("deleting a video removes its blueprint, analysis and cache entry", async () => {
    const T = await newTenant("starter");
    const job = await tx(T, async (x) => blueprint.submitJob(x, T.p, { mode: "breakdown", videoId: await uploaded(T) }));
    const sha = "a".repeat(63) + "1";
    await owner(async (c) => {
      await c.query("UPDATE blueprint.job SET status = 'delivered' WHERE id = $1", [job.jobId]);
      await c.query("INSERT INTO blueprint.blueprint(workspace_id, video_id, job_id, kind, payload, package, version) VALUES ($1,$2,$3,'breakdown','{}', $4, 'v')",
        [T.workspaceId, job.videoId, job.jobId, JSON.stringify({ json: `${T.workspaceId}/${job.videoId}/${job.jobId}/blueprint.json` })]);
      await c.query("INSERT INTO blueprint.cache(sha256, kind, payload, package, version) VALUES ($1,'breakdown','{}',$2,'v')", [sha, JSON.stringify({ json: `${T.workspaceId}/${job.videoId}/${job.jobId}/blueprint.json` })]);
    });
    await tx(T, (x) => blueprint.deleteVideo(x, T.p, job.videoId));
    const left = (await owner((c) => c.query("SELECT (SELECT count(*) FROM blueprint.blueprint WHERE video_id = $1) b, (SELECT count(*) FROM blueprint.cache WHERE sha256 = $2) c, (SELECT deleted_at IS NOT NULL FROM blueprint.video WHERE id = $1) d", [job.videoId, sha]))).rows[0];
    expect({ b: Number(left.b), c: Number(left.c), d: left.d }).toEqual({ b: 0, c: 0, d: true });
  });

  it("another workspace sees none of it, and app roles cannot call the worker functions or read the cache directly", async () => {
    const A = await newTenant("starter"); const B = await newTenant("starter");
    const job = await tx(A, async (x) => blueprint.submitJob(x, A.p, { mode: "breakdown", videoId: await uploaded(A) }));
    expect((await tx(B, (x) => blueprint.getJob(x, job.jobId)).catch((e) => e)).code).toBe("not_found");
    expect(await tx(B, (x) => blueprint.listJobs(x))).toHaveLength(0);
    await expect(as(A, "app_core", (x) => x.query("SELECT * FROM blueprint.claim_job('x')"))).rejects.toThrow(/permission denied/);
    await expect(as(A, "app_blueprint", (x) => x.query("SELECT * FROM blueprint.cache"))).rejects.toThrow(/permission denied/);
    expect((await as(A, "app_blueprint", (x) => x.one<{ n: number }>("SELECT blueprint.cache_forget('not-a-prefix') AS n"))).n).toBe(0);
  });

  it("the worker claim takes each queued job once (SKIP LOCKED) and stale jobs return to the queue", async () => {
    const T = await newTenant("starter");
    const job = await tx(T, async (x) => blueprint.submitJob(x, T.p, { mode: "breakdown", videoId: await uploaded(T) }));
    await owner((c) => c.query("UPDATE blueprint.job SET status = 'cancelled' WHERE status = 'queued' AND id <> $1", [job.jobId]));
    const claims = await Promise.all([1, 2].map(() => as(T, "app_blueprint", (x) => x.many("SELECT * FROM blueprint.claim_job($1)", [randomUUID()]))));
    expect(claims.flat()).toHaveLength(1);
    await owner((c) => c.query("UPDATE blueprint.job SET heartbeat_at = now() - interval '11 minutes' WHERE id = $1", [job.jobId]));
    const swept = await as(T, "app_blueprint", (x) => x.many<{ job_id: string; new_status: string }>("SELECT * FROM blueprint.requeue_stale(10)"));
    expect(swept.find((r) => r.job_id === job.jobId)?.new_status).toBe("queued");
  });
});

describe("launch queue (migration 0027)", () => {
  it("paid blueprints are claimed before free breakdowns; place in line follows that order", async () => {
    await owner((c) => c.query("UPDATE blueprint.job SET status = 'cancelled' WHERE status IN ('queued', 'running')"));
    const T = await newTenant(); await grant(T, 3);
    const free1 = await tx(T, async (x) => blueprint.submitJob(x, T.p, { mode: "breakdown", videoId: await uploaded(T) }));
    const paid = await tx(T, async (x) => blueprint.submitJob(x, T.p, { mode: "blueprint", videoId: await uploaded(T) }));
    const free2 = await tx(T, async (x) => blueprint.submitJob(x, T.p, { mode: "breakdown", videoId: await uploaded(T) }));
    const place = async (id: string) => (await tx(T, (x) => blueprint.getJob(x, id))).queue?.position;
    expect([await place(paid.jobId), await place(free1.jobId), await place(free2.jobId)]).toEqual([1, 2, 3]);

    // Another workspace learns nothing about this job.
    const O = await newTenant();
    expect(await as(O, "app_blueprint", (x) => x.many("SELECT * FROM blueprint.queue_status($1)", [paid.jobId]))).toEqual([]);

    const claim = () => owner((c) => c.query<{ job_id: string }>("SELECT * FROM blueprint.claim_job('it-worker')")).then((r) => r.rows[0]?.job_id);
    expect(await claim()).toBe(paid.jobId);
    expect(await claim()).toBe(free1.jobId);
    const running = await tx(T, (x) => blueprint.getJob(x, paid.jobId));
    expect(running.queue?.position).toBeNull();
    expect(running.queue?.minutesLeft).toBeGreaterThan(0);
    await owner((c) => c.query("UPDATE blueprint.job SET status = 'cancelled' WHERE status IN ('queued', 'running')"));
  });

  it("worker presence counts live instances and names one leader", async () => {
    await owner((c) => c.query("DELETE FROM blueprint.worker_presence"));
    const beat = (id: string, leaving = false) => owner((c) => c.query("SELECT blueprint.worker_beat($1, false, $2)", [id, leaving]));
    await beat("w-b"); await beat("w-a");
    const depth = () => owner((c) => c.query("SELECT * FROM blueprint.queue_depth()")).then((r) => r.rows[0]);
    expect(await depth()).toMatchObject({ workers: 2, leader: "w-a" });
    await beat("w-a", true);
    expect(await depth()).toMatchObject({ workers: 1, leader: "w-b" });
    await owner((c) => c.query("DELETE FROM blueprint.worker_presence"));
  });

  it("time estimate: one job per worker, typical duration from delivered jobs", () => {
    const q = blueprint.estimateQueue({ ahead: 3, running: 2, workers: 2, avg_seconds: 300 }, { status: "queued", mode: "blueprint" });
    expect(q).toEqual({ position: 4, minutesLeft: 15, workers: 2 });
    expect(blueprint.estimateQueue({ ahead: 0, running: 0, workers: 1, avg_seconds: null }, { status: "queued", mode: "blueprint" }).minutesLeft).toBe(8);
    const now = Date.parse("2026-11-20T10:05:00Z");
    expect(blueprint.estimateQueue({ ahead: 0, running: 1, workers: 1, avg_seconds: 420 }, { status: "running", mode: "blueprint", claimed_at: "2026-11-20T10:00:00Z" }, now))
      .toEqual({ position: null, minutesLeft: 2, workers: 1 });
  });
});

describe("video names (migration 0028)", () => {
  it("renaming a video renames its blueprint; blank names are refused; other workspaces cannot rename it", async () => {
    const T = await newTenant();
    const job = await tx(T, async (x) => blueprint.submitJob(x, T.p, { mode: "breakdown", link: "https://www.tiktok.com/@aitherly/video/7400000000000000077", attestation: true }));
    const j = await tx(T, (x) => blueprint.getJob(x, job.jobId));
    expect(j.title).toBe("");
    await owner((c) => c.query(`INSERT INTO blueprint.blueprint(workspace_id, video_id, job_id, kind, title, payload, package, version) VALUES ($1, $2, $3, 'breakdown', 'Breakdown', '{}', '{}', 't')`,
      [T.workspaceId, job.videoId, job.jobId]));
    expect(await tx(T, (x) => blueprint.renameVideo(x, job.videoId, "  My   folktale  remake "))).toEqual({ title: "My folktale remake" });
    expect((await tx(T, (x) => blueprint.getJob(x, job.jobId))).title).toBe("My folktale remake");
    expect((await owner((c) => c.query("SELECT title FROM blueprint.blueprint WHERE video_id = $1", [job.videoId]))).rows[0].title).toBe("My folktale remake");
    expect((await tx(T, (x) => blueprint.renameVideo(x, job.videoId, "   ")).catch((e) => e)).code).toBe("validation_failed");
    const O = await newTenant();
    expect((await tx(O, (x) => blueprint.renameVideo(x, job.videoId, "Mine now")).catch((e) => e)).code).toBe("not_found");
    await owner((c) => c.query("UPDATE blueprint.job SET status = 'cancelled' WHERE id = $1", [job.jobId]));
  });
});

describe("Facebook links", () => {
  it("Reels, Watch, page videos, fb.watch and share links are accepted; other Facebook pages are not", async () => {
    for (const ok of ["https://www.facebook.com/reel/1195289147628387", "https://www.facebook.com/watch/?v=647537299265662", "https://m.facebook.com/cnn/videos/10155529876156509/",
      "https://fb.watch/aBcD123xyz/", "https://www.facebook.com/share/r/1AbCdEfGh/", "https://web.facebook.com/share/v/19XyZ/"]) expect(isSupportedLink(ok), ok).toBe(true);
    for (const no of ["https://www.facebook.com/cnn", "https://www.facebook.com/groups/123", "https://facebook.com.evil.example/reel/1", "http://www.facebook.com/reel/1"]) expect(isSupportedLink(no), no).toBe(false);
    const T = await newTenant();
    const job = await tx(T, (x) => blueprint.submitJob(x, T.p, { mode: "breakdown", link: "https://www.facebook.com/reel/1195289147628387", attestation: true }));
    expect(job.jobId).toBeTruthy();
    const bad = await tx(T, (x) => blueprint.submitJob(x, T.p, { mode: "breakdown", link: "https://www.facebook.com/cnn", attestation: true })).catch((e) => e);
    expect(bad.message).toBe("Paste a TikTok or Facebook link, or upload the file.");
    await owner((c) => c.query("UPDATE blueprint.job SET status = 'cancelled' WHERE id = $1", [job.jobId]));
  });
});
