/**
 * Retrieval of one public web page with SSRF protection. Every hop (the URL and each redirect) is
 * validated: http(s) only, no credentials, default ports only, a permitted domain, and every address the
 * host resolves to must be public (no loopback, private, link-local, CGNAT, multicast, reserved or cloud
 * metadata ranges, IPv4 or IPv6). Redirects are followed manually (at most 3). Responses are limited in
 * time, size and content type; scripts and markup are removed and only plain text is returned.
 */
import { lookup } from "node:dns/promises";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { Readable } from "node:stream";

export type FetchFailure = "invalid_url" | "domain_not_allowed" | "private_address" | "too_many_redirects" | "bad_status" | "unsupported_type" | "too_large" | "timeout" | "network_error";
export interface FetchedPage { ok: true; url: string; finalUrl: string; contentType: string; title: string | null; text: string; bytes: number; truncated: boolean }
export interface FetchFailed { ok: false; reason: FetchFailure }

export const FETCH_LIMITS = { timeoutMs: 10_000, maxBytes: 1_500_000, maxTextChars: 12_000, maxRedirects: 3 } as const;
const TYPES = ["text/html", "text/plain", "application/xhtml+xml"];

function v4Private(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
}
/** True for any address that must never be contacted from the server. */
export function isPrivateAddress(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return v4Private(ip);
  if (kind !== 6) return true;
  const x = ip.toLowerCase();
  if (x === "::" || x === "::1") return true;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(x);
  if (mapped) return v4Private(mapped[1]);
  return /^f[cd]/.test(x) || /^fe[89ab]/.test(x) || x.startsWith("ff") || x.startsWith("2001:db8") || x.startsWith("64:ff9b") || x.startsWith("100:");
}

/** Static checks on a URL before any network activity. */
export function validateUrl(raw: string, domainOk: (host: string) => boolean): { ok: true; url: URL } | FetchFailed {
  let u: URL;
  try { u = new URL(raw); } catch { return { ok: false, reason: "invalid_url" }; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ok: false, reason: "invalid_url" };
  if (u.username || u.password) return { ok: false, reason: "invalid_url" };
  if (u.port && !["80", "443"].includes(u.port)) return { ok: false, reason: "invalid_url" };
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host === "metadata.google.internal") return { ok: false, reason: "private_address" };
  if (isIP(host)) return isPrivateAddress(host) ? { ok: false, reason: "private_address" } : { ok: false, reason: "domain_not_allowed" }; // raw IPs are never a permitted domain
  if (!domainOk(host)) return { ok: false, reason: "domain_not_allowed" };
  u.hash = "";
  return { ok: true, url: u };
}

export type Resolver = (host: string) => Promise<string[]>;
const systemResolver: Resolver = async (host) => (await lookup(host, { all: true, verbatim: true })).map((r) => r.address);

/** DNS lookup used by the socket itself: refuses private addresses, so a rebinding answer cannot slip through. */
const guardedLookup: LookupFunction = (host, options, cb) => {
  dnsLookup(host, { ...options, all: true, verbatim: true }, (err, addrs) => {
    if (err) return (cb as any)(err);
    const list = (addrs as unknown as LookupAddress[]).filter((a) => !isPrivateAddress(a.address));
    if (!list.length || list.length !== (addrs as unknown as LookupAddress[]).length) return (cb as any)(Object.assign(new Error("private address"), { code: "EPRIVATE" }));
    if ((options as any)?.all) return (cb as any)(null, list);
    (cb as any)(null, list[0].address, list[0].family);
  });
};

/** fetch-like GET over node:http(s) with the guarded lookup and no automatic redirects. */
function guardedFetch(url: string, init: { headers: Record<string, string>; signal: AbortSignal }): Promise<Response> {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = (u.protocol === "https:" ? httpsRequest : httpRequest)(u, { method: "GET", headers: init.headers, lookup: guardedLookup, signal: init.signal }, (res) => {
      const headers = new Headers();
      for (const [k, v] of Object.entries(res.headers)) if (v != null) headers.set(k, Array.isArray(v) ? v.join(", ") : String(v));
      const status = res.statusCode ?? 0;
      resolve(new Response(status === 204 || status === 304 || (status >= 300 && status < 400) ? null : (Readable.toWeb(res) as any), { status: status < 200 || status > 599 ? 502 : status, headers }));
    });
    req.on("error", reject);
    req.end();
  });
}

function htmlToText(html: string): { title: string | null; text: string } {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.replace(/\s+/g, " ").trim().slice(0, 200) ?? null;
  const text = html
    .replace(/<(script|style|noscript|template|svg|iframe|object|embed|form|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|br|section|article)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'")
    // eslint-disable-next-line no-control-regex -- deliberately strips control characters from third-party or user text
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ")
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  return { title, text };
}

type Transport = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>;
let testTransport: { transport: Transport; resolver: Resolver } | null = null;
/** Tests only: replaces DNS and HTTP so no real request is made. Ignored outside a test run. */
export function setWebTransportForTests(t: { transport: Transport; resolver: Resolver } | null) {
  if (process.env.NODE_ENV !== "test" && !process.env.VITEST) throw new Error("test-only");
  testTransport = t;
}

export async function safeFetch(raw: string, domainOk: (host: string) => boolean, opts: { resolver?: Resolver; fetchImpl?: (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response> } = {}): Promise<FetchedPage | FetchFailed> {
  const resolve = opts.resolver ?? testTransport?.resolver ?? systemResolver;
  const doFetch = opts.fetchImpl ?? testTransport?.transport ?? guardedFetch;
  let current = raw;
  const deadline = Date.now() + FETCH_LIMITS.timeoutMs;
  for (let hop = 0; hop <= FETCH_LIMITS.maxRedirects; hop++) {
    const v = validateUrl(current, domainOk);
    if (!v.ok) return v;
    let addrs: string[];
    try { addrs = await resolve(v.url.hostname); } catch { return { ok: false, reason: "network_error" }; }
    if (!addrs.length || addrs.some(isPrivateAddress)) return { ok: false, reason: "private_address" };
    let res: Response;
    try {
      res = await doFetch(v.url.toString(), {
        headers: { Accept: TYPES.join(", "), "User-Agent": "AitherlyResearch/1.0 (+https://www.theaitherly.com)" },
        signal: AbortSignal.timeout(Math.max(1000, deadline - Date.now())),
      });
    } catch (e) {
      const err = e as Error & { code?: string };
      if (err?.code === "EPRIVATE") return { ok: false, reason: "private_address" };
      return { ok: false, reason: err?.name === "TimeoutError" || err?.name === "AbortError" ? "timeout" : "network_error" };
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) return { ok: false, reason: "bad_status" };
      current = new URL(loc, v.url).toString();
      continue;
    }
    if (!res.ok) return { ok: false, reason: "bad_status" };
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!TYPES.includes(type)) return { ok: false, reason: "unsupported_type" };
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > FETCH_LIMITS.maxBytes) return { ok: false, reason: "too_large" };
    const reader = res.body?.getReader();
    if (!reader) return { ok: false, reason: "network_error" };
    const chunks: Uint8Array[] = []; let bytes = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > FETCH_LIMITS.maxBytes) { await reader.cancel().catch(() => {}); return { ok: false, reason: "too_large" }; }
        chunks.push(value);
      }
    } catch { return { ok: false, reason: "timeout" }; }
    const body = new TextDecoder("utf-8", { fatal: false }).decode(Buffer.concat(chunks));
    // eslint-disable-next-line no-control-regex -- deliberately strips control characters from third-party or user text
    const { title, text } = type === "text/plain" ? { title: null, text: body.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim() } : htmlToText(body);
    return { ok: true, url: raw, finalUrl: v.url.toString(), contentType: type, title, text: text.slice(0, FETCH_LIMITS.maxTextChars), bytes, truncated: text.length > FETCH_LIMITS.maxTextChars };
  }
  return { ok: false, reason: "too_many_redirects" };
}
