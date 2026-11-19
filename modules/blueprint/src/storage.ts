/**
 * Private object storage for Blueprint: Supabase Storage over its REST API with the service role (server-only).
 * Browsers never get a bucket URL: uploads use a short-lived signed upload URL for one exact path, downloads a
 * signed URL that expires. BLUEPRINT_STORAGE=local stores files under a local directory (development and tests).
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, rm, writeFile, readFile, stat } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { env } from "@aitherly/config";

export const BUCKETS = { inbox: "videos-inbox", packages: "packages" } as const;
export type Bucket = (typeof BUCKETS)[keyof typeof BUCKETS];
/** The upload limit in bytes (BLUEPRINT_MAX_UPLOAD_MB; the spec's 500 MB needs a Supabase plan that allows it). */
export const maxUploadBytes = () => env().BLUEPRINT_MAX_UPLOAD_MB * 1024 * 1024;
const SAFE_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[A-Za-z0-9._/-]{1,120}$/;

function cfg() {
  const e = env();
  if (e.BLUEPRINT_STORAGE === "local") return { local: true as const, dir: resolve(e.BLUEPRINT_LOCAL_STORAGE_DIR), secret: e.AUTH_SECRET ?? "local" };
  if (!e.SUPABASE_URL || !e.SUPABASE_SERVICE_ROLE) throw new Error("Blueprint storage is not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE).");
  return { local: false as const, base: e.SUPABASE_URL.replace(/\/$/, ""), key: e.SUPABASE_SERVICE_ROLE };
}

function assertPath(path: string) {
  if (!SAFE_PATH.test(path) || path.includes("..")) throw new Error("Unsafe storage path");
}

async function api(method: string, path: string, body?: unknown) {
  const c = cfg(); if (c.local) throw new Error("local storage has no API");
  const r = await fetch(`${c.base}/storage/v1${path}`, { method, headers: { authorization: `Bearer ${c.key}`, apikey: c.key, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30_000) });
  const text = await r.text();
  let json: any = null; try { json = JSON.parse(text); } catch { /* not json */ }
  if (!r.ok) throw new Error(`Storage ${method} ${path.split("?")[0]} failed (${r.status})`);
  return json;
}

/** Local-mode signatures (HMAC over bucket, path and expiry), so the local upload/download routes stay authorised. */
export function localSignature(bucket: string, path: string, exp: number) {
  const c = cfg(); if (!c.local) throw new Error("not local");
  return createHmac("sha256", c.secret).update(`${bucket}\n${path}\n${exp}`).digest("hex");
}
export function verifyLocalSignature(bucket: string, path: string, exp: number, sig: string) {
  if (!Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  const a = Buffer.from(localSignature(bucket, path, exp)), b = Buffer.from(String(sig));
  return a.length === b.length && timingSafeEqual(a, b);
}
function localFile(bucket: string, path: string) {
  const c = cfg(); if (!c.local) throw new Error("not local");
  const full = resolve(join(c.dir, bucket, path));
  if (!full.startsWith(c.dir + sep)) throw new Error("Unsafe storage path");
  return full;
}

/** A URL the browser can PUT the file to (one path, expires in 2 hours). */
export async function signedUploadUrl(bucket: Bucket, path: string): Promise<{ url: string; method: "PUT"; headers: Record<string, string> }> {
  assertPath(path);
  const c = cfg();
  if (c.local) {
    const exp = Math.floor(Date.now() / 1000) + 7200;
    return { url: `/api/v1/blueprint/local-storage?bucket=${bucket}&path=${encodeURIComponent(path)}&exp=${exp}&sig=${localSignature(bucket, path, exp)}`, method: "PUT", headers: {} };
  }
  const j = await api("POST", `/object/upload/sign/${bucket}/${path}`);
  const url = new URL(`${c.base}/storage/v1${String(j.url ?? "").replace(/^\/storage\/v1/, "")}`);
  return { url: url.toString(), method: "PUT", headers: { "x-upsert": "false" } };
}

/** A download URL that expires (default 7 days for packages). */
export async function signedDownloadUrl(bucket: Bucket, path: string, expiresIn = 7 * 86400, downloadName?: string): Promise<string> {
  assertPath(path);
  const c = cfg();
  if (c.local) {
    const exp = Math.floor(Date.now() / 1000) + expiresIn;
    return `/api/v1/blueprint/local-storage?bucket=${bucket}&path=${encodeURIComponent(path)}&exp=${exp}&sig=${localSignature(bucket, path, exp)}`;
  }
  const j = await api("POST", `/object/sign/${bucket}/${path}`, { expiresIn });
  const u = new URL(`${c.base}/storage/v1${String(j.signedURL ?? j.signedUrl).replace(/^\/storage\/v1/, "")}`);
  if (downloadName) u.searchParams.set("download", downloadName);
  return u.toString();
}

export async function objectSize(bucket: Bucket, path: string): Promise<number | null> {
  assertPath(path);
  const c = cfg();
  if (c.local) { try { return (await stat(localFile(bucket, path))).size; } catch { return null; } }
  try { const j = await api("GET", `/object/info/${bucket}/${path}`); return Number(j?.size ?? j?.metadata?.size ?? 0) || null; } catch { return null; }
}

export async function removeObjects(bucket: Bucket, paths: string[]) {
  const list = paths.filter(Boolean); if (!list.length) return;
  list.forEach(assertPath);
  const c = cfg();
  if (c.local) { for (const p of list) await rm(localFile(bucket, p), { force: true }); return; }
  await api("DELETE", `/object/${bucket}`, { prefixes: list });
}

/** Local mode only: write/read bytes for the signed local routes and tests. */
export async function localPut(bucket: string, path: string, bytes: Uint8Array) { const f = localFile(bucket, path); await mkdir(dirname(f), { recursive: true }); await writeFile(f, bytes); }
export async function localGet(bucket: string, path: string) { return readFile(localFile(bucket, path)); }
