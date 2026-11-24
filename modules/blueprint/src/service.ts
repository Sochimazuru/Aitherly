/**
 * Aitherly Blueprint service: uploads, job submission with entitlement checks, results, library, collections, academy.
 *
 * Charging (checked and reserved BEFORE a job exists, under a per-workspace lock):
 *   breakdown (tools-only, zero AI calls): 2 per workspace per calendar month, every plan.
 *   blueprint: academy seat (member cap per month) → Student Pro allowance (10 a month) → blueprint credits (1 each).
 *   A cache hit costs half (the worker refunds 0.5); a failed job refunds everything (worker), automatically.
 * The video itself is analysed only by the Render worker; this module never runs ffmpeg or calls a model.
 */
import { randomUUID } from "node:crypto";
import { reuseBlocked } from "./reuse";
import { AppError, recordAudit, type Principal } from "@aitherly/core";
import type { Tx } from "@aitherly/db";
import { env } from "@aitherly/config";
import { BUCKETS, maxUploadBytes, objectSize, removeObjects, signedDownloadUrl, signedUploadUrl } from "./storage";

export const LIMITS = { freeBreakdownsPerMonth: 2, uploadsPerHour: 5, linksPerDay: 10, maxDurationSec: 20 * 60, minDurationSec: 60 } as const;
export const VIDEO_EXTENSIONS = ["mp4", "mov", "mkv", "webm", "avi"] as const;
export const COPY = {
  capReached: "You've used this month's blueprints. Grab credits — they never expire.",
  breakdownCap: "You've used this month's 2 free breakdowns. A full blueprint needs credits or Student Pro.",
  linkFailed: "Link download failed — upload the video file instead.",
} as const;

const TIKTOK = /^https:\/\/(www\.|m\.|vm\.|vt\.)?tiktok\.com\/[\w@./?=&%-]+/i;
const YOUTUBE = /^https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/)[\w-]{6,}|youtu\.be\/[\w-]{6,})/i;
// Facebook: Reels, Watch, page/profile videos, fb.watch short links and the app's share links (/share/r/, /share/v/).
// Public videos download from Render without a proxy (tested from the staging worker); private and friends-only ones fail.
const FACEBOOK = /^https:\/\/((www\.|m\.|web\.|mbasic\.)?facebook\.com\/(reel\/\d+|watch\/?\?v=\d+|share\/[rv]\/[\w-]+|[\w.-]+\/videos\/[\w./-]*\d+)|fb\.watch\/[\w-]+)/i;
export const isYouTubeLink = (url: string) => YOUTUBE.test(url.trim());
/** TikTok and Facebook links always; YouTube only when BLUEPRINT_YOUTUBE_LINKS is on (YouTube blocks cloud servers without a proxy). */
export function isSupportedLink(url: string) {
  const u = url.trim();
  return u.length <= 500 && (TIKTOK.test(u) || FACEBOOK.test(u) || (env().BLUEPRINT_YOUTUBE_LINKS && YOUTUBE.test(u)));
}

const B = (tx: Tx) => <T>(fn: () => Promise<T>) => tx.as("app_blueprint", fn);
const monthStart = "date_trunc('month', now())";

export interface Entitlements {
  plan: { key: string; name: string; blueprintMonthly: number };
  credits: number;
  breakdownsUsed: number; breakdownsLeft: number;
  allowanceUsed: number; allowanceLeft: number;
  seat: { cap: number; used: number; left: number; seatsUsed: number; seatLimit: number } | null;
  canBlueprint: boolean; source: "seat" | "allowance" | "credits" | null;
}

export async function balance(tx: Tx): Promise<number> {
  return B(tx)(async () => Number((await tx.one<{ b: string }>("SELECT coalesce(sum(delta), 0) AS b FROM blueprint.credit_ledger")).b));
}

export async function entitlements(tx: Tx, p: Principal): Promise<Entitlements> {
  return B(tx)(async () => {
    const plan = await tx.one<{ key: string; name: string; blueprint_monthly: number }>(
      `SELECT pl.key, pl.name, pl.blueprint_monthly FROM core.workspace w JOIN billing.plan pl ON pl.key = w.plan_key`);
    const sub = await tx.maybe<{ status: string }>("SELECT status FROM billing.subscription");
    const proActive = plan.blueprint_monthly > 0 && (!sub || ["active", "trialing", "non_renewing", "past_due"].includes(sub.status));
    const credits = Number((await tx.one<{ b: string }>("SELECT coalesce(sum(delta), 0) AS b FROM blueprint.credit_ledger")).b);
    const used = await tx.one<{ breakdowns: string; allowance: string; seat: string }>(
      `SELECT count(*) FILTER (WHERE mode = 'breakdown' AND status NOT IN ('failed','cancelled')) AS breakdowns,
              coalesce(sum(credits_charged) FILTER (WHERE charge_source = 'allowance'), 0) AS allowance,
              coalesce(sum(credits_charged) FILTER (WHERE charge_source = 'seat' AND user_id = $1), 0) AS seat
         FROM blueprint.job WHERE created_at >= ${monthStart}`, [p.userId]);
    const academy = await tx.maybe<{ seat_limit: number; monthly_seat_cap: number }>("SELECT seat_limit, monthly_seat_cap FROM blueprint.academy WHERE active");
    let seat: Entitlements["seat"] = null;
    if (academy) {
      const members = Number((await tx.one<{ n: string }>("SELECT count(*) AS n FROM core.membership")).n);
      const u = Number(used.seat);
      seat = { cap: academy.monthly_seat_cap, used: u, left: Math.max(0, academy.monthly_seat_cap - u), seatsUsed: members, seatLimit: academy.seat_limit };
    }
    const allowanceUsed = Number(used.allowance);
    const allowanceLeft = proActive ? Math.max(0, plan.blueprint_monthly - allowanceUsed) : 0;
    const source: Entitlements["source"] = seat && seat.left >= 1 && seat.seatsUsed <= seat.seatLimit ? "seat" : allowanceLeft >= 1 ? "allowance" : credits >= 1 ? "credits" : null;
    const b = Number(used.breakdowns);
    return { plan: { key: plan.key, name: plan.name, blueprintMonthly: proActive ? plan.blueprint_monthly : 0 }, credits,
      breakdownsUsed: b, breakdownsLeft: Math.max(0, LIMITS.freeBreakdownsPerMonth - b), allowanceUsed, allowanceLeft, seat, canBlueprint: !!source, source };
  });
}

/** Step 1 of an upload: validate the declared file and hand back a one-path signed upload URL. */
export async function createUpload(tx: Tx, p: Principal, f: { filename: string; size: number; title?: string }) {
  const ext = (/\.([a-z0-9]{2,4})$/i.exec(f.filename)?.[1] ?? "").toLowerCase();
  if (!(VIDEO_EXTENSIONS as readonly string[]).includes(ext)) throw new AppError("validation_failed", "Upload an mp4, mov, mkv, webm or avi file.");
  if (!Number.isFinite(f.size) || f.size <= 0) throw new AppError("validation_failed", "That file looks empty.");
  if (f.size > maxUploadBytes()) throw new AppError("validation_failed", `That file is over ${env().BLUEPRINT_MAX_UPLOAD_MB} MB. Export it at 720p or trim it, then try again.`);
  return B(tx)(async () => {
    const recent = Number((await tx.one<{ n: string }>("SELECT count(*) AS n FROM blueprint.video WHERE user_id = $1 AND source_kind = 'upload' AND created_at > now() - interval '1 hour'", [p.userId])).n);
    if (recent >= LIMITS.uploadsPerHour) throw new AppError("rate_limited", "You can upload 5 videos an hour. Try again shortly.");
    const id = randomUUID();
    const path = `${p.workspaceId}/${id}/upload.${ext}`;
    await tx.query(`INSERT INTO blueprint.video(id, workspace_id, user_id, title, upload_path, size_bytes, source_kind)
      VALUES ($1, nullif(current_setting('app.workspace_id', true), '')::uuid, $2, $3, $4, $5, 'upload')`,
      [id, p.userId, (f.title || f.filename.replace(/\.[^.]+$/, "")).slice(0, 200), path, f.size]);
    return { videoId: id, upload: await signedUploadUrl(BUCKETS.inbox, path) };
  });
}

/**
 * Step 2: create the analysis job. Entitlement is decided and reserved here, before the job exists.
 * Exactly one of videoId (an upload that finished) or link (with attestation) is required.
 */
export async function submitJob(tx: Tx, p: Principal, input: { mode: "breakdown" | "blueprint"; videoId?: string; link?: string; attestation?: boolean; title?: string }) {
  return B(tx)(async () => {
    await tx.query("SELECT pg_advisory_xact_lock(hashtext('blueprint:' || current_setting('app.workspace_id', true)))");
    let videoId = input.videoId;
    if (input.link) {
      if (!isSupportedLink(input.link)) throw new AppError("validation_failed", isYouTubeLink(input.link)
        ? "YouTube links aren't available yet. Download the video and upload the file instead."
        : "Paste a TikTok or Facebook link, or upload the file.");
      if (input.attestation !== true) throw new AppError("validation_failed", "Confirm you own this video or have the right to analyze it.");
      const today = Number((await tx.one<{ n: string }>("SELECT count(*) AS n FROM blueprint.video WHERE user_id = $1 AND source_kind = 'link' AND created_at > now() - interval '1 day'", [p.userId])).n);
      if (today >= LIMITS.linksPerDay) throw new AppError("rate_limited", "You can analyze 10 links a day. Upload the file instead, or try tomorrow.");
      videoId = randomUUID();
      await tx.query(`INSERT INTO blueprint.video(id, workspace_id, user_id, title, source_kind, source_url)
        VALUES ($1, nullif(current_setting('app.workspace_id', true), '')::uuid, $2, $3, 'link', $4)`, [videoId, p.userId, (input.title ?? "").slice(0, 200), input.link.trim()]);
    } else {
      if (!videoId) throw new AppError("validation_failed", "Upload a video or paste a link.");
      const v = await tx.maybe<{ upload_path: string | null; source_kind: string; deleted_at: string | null }>("SELECT upload_path, source_kind, deleted_at FROM blueprint.video WHERE id = $1", [videoId]);
      if (!v || v.deleted_at) throw new AppError("not_found", "Video not found.");
      const blocked = reuseBlocked(v);
      if (blocked) throw new AppError("validation_failed", blocked);
      if (v.upload_path) {
        const size = await objectSize(BUCKETS.inbox, v.upload_path);
        if (!size) throw new AppError("conflict", "The upload has not finished yet. Wait for it to complete, then try again.");
        if (size > maxUploadBytes()) throw new AppError("validation_failed", `That file is over ${env().BLUEPRINT_MAX_UPLOAD_MB} MB.`);
      }
      const open = await tx.maybe("SELECT 1 FROM blueprint.job WHERE video_id = $1 AND mode = $2 AND status IN ('queued','running')", [videoId, input.mode]);
      if (open) throw new AppError("conflict", "This video is already being analyzed.");
    }

    const jobId = randomUUID();
    let charged = 0, source: "free" | "allowance" | "seat" | "credits" = "free";
    if (input.mode === "breakdown") {
      const n = Number((await tx.one<{ n: string }>(`SELECT count(*) AS n FROM blueprint.job WHERE mode = 'breakdown' AND status NOT IN ('failed','cancelled') AND created_at >= ${monthStart}`)).n);
      if (n >= LIMITS.freeBreakdownsPerMonth) throw new AppError("insufficient_credits", COPY.breakdownCap);
    } else {
      const e = await entitlements(tx, p);
      if (!e.source) throw new AppError("insufficient_credits", COPY.capReached);
      source = e.source; charged = 1;
      if (source === "credits") {
        await tx.query(`INSERT INTO blueprint.credit_ledger(workspace_id, user_id, delta, reason, ref)
          VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, -1, 'consumption', $2)`, [p.userId, `job:${jobId}`]);
      }
    }
    await tx.query(`INSERT INTO blueprint.job(id, workspace_id, video_id, user_id, mode, attestation, credits_charged, charge_source, progress)
      VALUES ($1, nullif(current_setting('app.workspace_id', true), '')::uuid, $2, $3, $4, $5, $6, $7, '{"label":"Waiting for a worker"}')`,
      [jobId, videoId, p.userId, input.mode, input.attestation === true, charged, source]);
    await recordAudit(tx, { action: "blueprint.job_submitted", actorKind: "user", actorId: p.userId, targetKind: "blueprint_job", targetId: jobId,
      data: { mode: input.mode, source: input.link ? "link" : "upload", charge: source, credits: charged } });
    return { jobId, videoId, chargeSource: source, credits: charged };
  });
}

export interface JobRow { id: string; video_id: string; mode: string; status: string; stage: string | null; progress: { label?: string; done?: number; total?: number };
  error: string | null; credits_charged: string; charge_source: string | null; blueprint_id: string | null; created_at: string; delivered_at: string | null;
  title: string; duration_sec: number | null; source_kind: string; preview?: JobPreview; claimed_at?: string | null; queue?: QueueInfo | null }
/** Early results the worker writes as stages finish (migration 0027). */
export interface JobPreview { shots?: number; duration_sec?: number; cuts_per_minute?: number | null; avg_shot_sec?: number | null; speech_lines?: number;
  scenes?: { at: string; what: string }[] }
/** Place in line and a time estimate for a queued or running job. */
export interface QueueInfo { position: number | null; minutesLeft: number | null; workers: number }

const TYPICAL_SECONDS = { blueprint: 8 * 60, breakdown: 3 * 60 } as const;
/**
 * Estimate from blueprint.queue_status: one job per worker instance. A queued job starts when the jobs ahead of it
 * (plus those running) have cleared the live workers; a running job has the typical duration minus its elapsed time.
 */
export function estimateQueue(q: { ahead: number; running: number; workers: number; avg_seconds: number | null }, job: { status: string; mode: string; claimed_at?: string | null },
  now = Date.now()): QueueInfo {
  const typical = q.avg_seconds && q.avg_seconds > 0 ? q.avg_seconds : TYPICAL_SECONDS[job.mode === "breakdown" ? "breakdown" : "blueprint"];
  const workers = Math.max(1, q.workers);
  if (job.status === "running") {
    const elapsed = job.claimed_at ? (now - new Date(job.claimed_at).getTime()) / 1000 : 0;
    return { position: null, minutesLeft: Math.max(1, Math.ceil((typical - elapsed) / 60)), workers };
  }
  const rounds = Math.floor((q.ahead + q.running) / workers);
  return { position: q.ahead + 1, minutesLeft: Math.max(1, Math.ceil(((rounds + 1) * typical) / 60)), workers };
}

export async function listJobs(tx: Tx, limit = 50) {
  return B(tx)(() => tx.many<JobRow>(`SELECT j.id, j.video_id, j.mode, j.status, j.stage, j.progress, j.error, j.credits_charged, j.charge_source, j.blueprint_id,
      j.created_at, j.delivered_at, v.title, v.duration_sec, v.source_kind
    FROM blueprint.job j JOIN blueprint.video v ON v.id = j.video_id WHERE v.deleted_at IS NULL ORDER BY j.created_at DESC LIMIT $1`, [limit]));
}
export async function getJob(tx: Tx, id: string) {
  const j = await B(tx)(() => tx.maybe<JobRow>(`SELECT j.id, j.video_id, j.mode, j.status, j.stage, j.progress, j.error, j.credits_charged, j.charge_source, j.blueprint_id,
      j.created_at, j.delivered_at, j.claimed_at, j.preview, v.title, v.duration_sec, v.source_kind FROM blueprint.job j JOIN blueprint.video v ON v.id = j.video_id WHERE j.id = $1`, [id]));
  if (!j) throw new AppError("not_found", "Job not found.");
  j.queue = null;
  if (j.status === "queued" || j.status === "running") {
    const q = await B(tx)(() => tx.maybe<{ ahead: number; running: number; workers: number; avg_seconds: number | null }>("SELECT * FROM blueprint.queue_status($1)", [id]));
    if (q) j.queue = estimateQueue(q, j);
  }
  return j;
}

export interface BlueprintRow { id: string; job_id: string; video_id: string; kind: "breakdown" | "blueprint"; title: string; payload: any; package: Record<string, string>;
  version: string; created_at: string; library_opt_in: boolean }
export async function getBlueprint(tx: Tx, id: string) {
  const b = await B(tx)(() => tx.maybe<BlueprintRow>("SELECT id, job_id, video_id, kind, title, payload, package, version, created_at, library_opt_in FROM blueprint.blueprint WHERE id = $1", [id]));
  if (!b) throw new AppError("not_found", "Blueprint not found.");
  return b;
}
export async function listBlueprints(tx: Tx) {
  return B(tx)(() => tx.many<Omit<BlueprintRow, "payload">>(`SELECT b.id, b.job_id, b.video_id, b.kind, b.title, b.package, b.version, b.created_at, b.library_opt_in
    FROM blueprint.blueprint b JOIN blueprint.video v ON v.id = b.video_id WHERE v.deleted_at IS NULL ORDER BY b.created_at DESC LIMIT 200`));
}

/** Why this video can't be reused for a new run (its upload was removed after delivery), or null when it can. */
export async function videoReuseBlocked(tx: Tx, videoId: string): Promise<string | null> {
  const v = await B(tx)(() => tx.maybe<{ upload_path: string | null; source_kind: string }>("SELECT upload_path, source_kind FROM blueprint.video WHERE id = $1 AND deleted_at IS NULL", [videoId]));
  return v ? reuseBlocked(v) : "Video not found.";
}

/** Signed download URLs (7 days) for every file in a package. */
export async function packageLinks(pkg: Record<string, string>, title: string) {
  const names: Record<string, string> = { pdf: "Blueprint.pdf", md: "BLUEPRINT.md", json: "blueprint.json", prompts: "prompts.zip", report: "report.html", video_md: "VIDEO.md", thumbs: "thumbs.jpg" };
  const out: Record<string, string> = {};
  const base = (title || "blueprint").replace(/[^\w-]+/g, "-").slice(0, 60) || "blueprint";
  for (const [k, path] of Object.entries(pkg ?? {})) if (path && names[k]) out[k] = await signedDownloadUrl(BUCKETS.packages, path, 7 * 86400, `${base}-${names[k]}`);
  return out;
}

/** Delete a video and everything derived from it, from storage and from the active database. */
/** Rename a video; its blueprints take the same name (History, the blueprint page and download file names). */
export async function renameVideo(tx: Tx, videoId: string, title: string) {
  const t = title.replace(/\s+/g, " ").trim().slice(0, 200);
  if (!t) throw new AppError("validation_failed", "Give the video a name.");
  return B(tx)(async () => {
    const v = await tx.maybe("UPDATE blueprint.video SET title = $2 WHERE id = $1 AND deleted_at IS NULL RETURNING id", [videoId, t]);
    if (!v) throw new AppError("not_found", "Video not found.");
    await tx.query("UPDATE blueprint.blueprint SET title = $2 WHERE video_id = $1", [videoId, t]);
    return { title: t };
  });
}

export async function deleteVideo(tx: Tx, p: Principal, videoId: string) {
  return B(tx)(async () => {
    const v = await tx.maybe<{ storage_path: string | null; upload_path: string | null }>("SELECT storage_path, upload_path FROM blueprint.video WHERE id = $1", [videoId]);
    if (!v) throw new AppError("not_found", "Video not found.");
    const running = await tx.maybe("SELECT 1 FROM blueprint.job WHERE video_id = $1 AND status IN ('queued','running')", [videoId]);
    if (running) throw new AppError("conflict", "Wait for the analysis to finish, then delete it.");
    const pkgs = await tx.many<{ package: Record<string, string> }>("SELECT package FROM blueprint.blueprint WHERE video_id = $1", [videoId]);
    await removeObjects(BUCKETS.inbox, [v.storage_path, v.upload_path].filter(Boolean) as string[]).catch(() => {});
    await removeObjects(BUCKETS.packages, pkgs.flatMap((x) => Object.values(x.package ?? {}))).catch(() => {});
    await tx.query("SELECT blueprint.cache_forget($1)", [`${p.workspaceId}/${videoId}/`]);
    await tx.query("DELETE FROM blueprint.blueprint WHERE video_id = $1", [videoId]);
    await tx.query("DELETE FROM blueprint.analysis WHERE video_id = $1", [videoId]);
    await tx.query("UPDATE blueprint.video SET deleted_at = now(), storage_path = NULL, upload_path = NULL, source_url = NULL, source_deleted = true WHERE id = $1", [videoId]);
    await recordAudit(tx, { action: "blueprint.video_deleted", actorKind: "user", actorId: p.userId, targetKind: "blueprint_video", targetId: videoId });
  });
}

// ── Library ──────────────────────────────────────────────────────────────────────────────────────────────────────
export interface LibraryItem { id: string; slug: string; title: string; niche: string; summary: string; duration_sec: number | null; version: string; created_at: string }
export async function listLibrary(tx: Tx) {
  return B(tx)(() => tx.many<LibraryItem>("SELECT id, slug, title, niche, summary, duration_sec, version, created_at FROM blueprint.library_item WHERE published ORDER BY niche, title"));
}
/** Full library blueprint: free with Student Pro or an academy seat, otherwise unlocked once for half a credit. */
export async function openLibraryItem(tx: Tx, p: Principal, slug: string, unlock = false) {
  return B(tx)(async () => {
    const item = await tx.maybe<LibraryItem & { payload: any; package: Record<string, string> }>("SELECT * FROM blueprint.library_item WHERE slug = $1 AND published", [slug]);
    if (!item) throw new AppError("not_found", "Not in the library.");
    const e = await entitlements(tx, p);
    const included = e.plan.blueprintMonthly > 0 || !!e.seat;
    const unlocked = included || !!(await tx.maybe("SELECT 1 FROM blueprint.credit_ledger WHERE reason = 'library_unlock' AND ref = $1", [`library:${item.id}`]));
    if (!unlocked && unlock) {
      await tx.query("SELECT pg_advisory_xact_lock(hashtext('blueprint:' || current_setting('app.workspace_id', true)))");
      if (e.credits < 0.5) throw new AppError("insufficient_credits", COPY.capReached);
      await tx.query(`INSERT INTO blueprint.credit_ledger(workspace_id, user_id, delta, reason, ref)
        VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, -0.5, 'library_unlock', $2) ON CONFLICT DO NOTHING`, [p.userId, `library:${item.id}`]);
      return { item, unlocked: true, included };
    }
    return { item: unlocked ? item : { ...item, payload: previewOnly(item.payload), package: {} }, unlocked, included };
  });
}
function previewOnly(payload: any) {
  return { meta: payload?.meta ?? {}, retention: { hook_pattern: payload?.retention?.hook_pattern ?? "" }, scenes: (payload?.scenes ?? []).slice(0, 2), locked: true };
}

// ── Academy: collections and cohort usage ────────────────────────────────────────────────────────────────────────
export async function academy(tx: Tx) {
  return B(tx)(async () => {
    const settings = await tx.maybe<{ seat_limit: number; monthly_seat_cap: number; active: boolean }>("SELECT seat_limit, monthly_seat_cap, active FROM blueprint.academy");
    const usage = await tx.many<{ user_id: string; name: string; email: string; role: string; blueprints: string; breakdowns: string }>(
      `SELECT m.user_id, u.display_name AS name, u.email, m.role,
              coalesce(sum(j.credits_charged) FILTER (WHERE j.mode = 'blueprint'), 0) AS blueprints,
              count(j.*) FILTER (WHERE j.mode = 'breakdown' AND j.status NOT IN ('failed','cancelled')) AS breakdowns
         FROM core.membership m JOIN core."user" u ON u.id = m.user_id
         LEFT JOIN blueprint.job j ON j.user_id = m.user_id AND j.created_at >= ${monthStart} AND j.status NOT IN ('failed','cancelled')
        GROUP BY 1, 2, 3, 4 ORDER BY 2`);
    const collections = await tx.many<{ id: string; name: string; description: string; items: string }>(
      "SELECT c.id, c.name, c.description, (SELECT count(*) FROM blueprint.collection_item i WHERE i.collection_id = c.id) AS items FROM blueprint.collection c ORDER BY c.created_at");
    return { settings, usage, collections };
  });
}
export async function createCollection(tx: Tx, p: Principal, name: string, description = "") {
  if (!name.trim() || name.length > 120) throw new AppError("validation_failed", "Give the collection a name (up to 120 characters).");
  return B(tx)(() => tx.one<{ id: string }>(`INSERT INTO blueprint.collection(workspace_id, name, description, created_by)
    VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3) RETURNING id`, [name.trim(), description.slice(0, 1000), p.userId]));
}
export async function addToCollection(tx: Tx, collectionId: string, ref: { libraryId?: string; blueprintId?: string }) {
  if (!!ref.libraryId === !!ref.blueprintId) throw new AppError("validation_failed", "Choose a library or your own blueprint.");
  return B(tx)(async () => {
    if (!(await tx.maybe("SELECT 1 FROM blueprint.collection WHERE id = $1", [collectionId]))) throw new AppError("not_found", "Collection not found.");
    if (ref.blueprintId && !(await tx.maybe("SELECT 1 FROM blueprint.blueprint WHERE id = $1", [ref.blueprintId]))) throw new AppError("not_found", "Blueprint not found.");
    if (ref.libraryId && !(await tx.maybe("SELECT 1 FROM blueprint.library_item WHERE id = $1 AND published", [ref.libraryId]))) throw new AppError("not_found", "Not in the library.");
    await tx.query(`INSERT INTO blueprint.collection_item(workspace_id, collection_id, library_id, blueprint_id, position)
      VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, (SELECT coalesce(max(position), 0) + 1 FROM blueprint.collection_item WHERE collection_id = $1))`,
      [collectionId, ref.libraryId ?? null, ref.blueprintId ?? null]);
  });
}
export async function collectionItems(tx: Tx, collectionId: string) {
  return B(tx)(() => tx.many<{ id: string; title: string; kind: string; ref: string }>(
    `SELECT i.id, coalesce(l.title, b.title) AS title, CASE WHEN l.id IS NOT NULL THEN 'library' ELSE 'own' END AS kind, coalesce(l.slug, b.id::text) AS ref
       FROM blueprint.collection_item i LEFT JOIN blueprint.library_item l ON l.id = i.library_id LEFT JOIN blueprint.blueprint b ON b.id = i.blueprint_id
      WHERE i.collection_id = $1 ORDER BY i.position`, [collectionId]));
}

export async function ledger(tx: Tx, limit = 50) {
  return B(tx)(() => tx.many<{ delta: string; reason: string; ref: string; created_at: string }>("SELECT delta, reason, ref, created_at FROM blueprint.credit_ledger ORDER BY created_at DESC LIMIT $1", [limit]));
}
