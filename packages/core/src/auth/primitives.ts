/**
 * Authentication primitives: Argon2id password hashing and policy, single-use tokens, rate
 * limiting and the sealed (encrypted + authenticated) OAuth transaction cookie.
 */
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";
import { hash as argonHash, verify as argonVerify } from "@node-rs/argon2";
import { authSecret } from "@aitherly/config";
import type { Tx } from "@aitherly/db";
import { AppError } from "../errors";

// ── Passwords ────────────────────────────────────────────────────────────────────
/** OWASP baseline for Argon2id: m=19 MiB, t=2, p=1. Parameters are embedded in the PHC string. */
// algorithm 2 = Algorithm.Argon2id (a const enum, not importable under isolatedModules).
const ARGON = { algorithm: 2 as const, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;
export const hashPassword = (pw: string) => argonHash(pw, ARGON);
export async function verifyPassword(hash: string, pw: string) {
  try { return await argonVerify(hash, pw); } catch { return false; }
}
// Verified when no user exists, so the response time does not reveal which emails have accounts.
let dummy: Promise<string> | null = null;
export async function burnPasswordCheck(pw: string) { dummy ??= hashPassword("not-a-real-password-aitherly"); await verifyPassword(await dummy, pw); }

const COMMON = new Set(["password", "password1", "password123", "12345678", "123456789", "1234567890", "qwerty123", "qwertyuiop", "iloveyou", "letmein123", "welcome123", "admin12345", "abc12345", "11111111", "00000000", "aitherly123", "passw0rd", "changeme123"]);
export function passwordProblem(pw: string, email?: string): string | null {
  if (typeof pw !== "string" || pw.length < 10) return "Use at least 10 characters.";
  if (pw.length > 128) return "Use at most 128 characters.";
  if (COMMON.has(pw.toLowerCase())) return "That password is too common. Choose another.";
  const local = email?.split("@")[0]?.toLowerCase();
  if (local && local.length >= 3 && pw.toLowerCase().includes(local)) return "Your password should not contain your email address.";
  if (/^(.)\1+$/.test(pw)) return "Choose a less predictable password.";
  return null;
}

export const normaliseEmail = (e: string) => e.trim().toLowerCase();
export const EMAIL_RX = /^[^@\s]{1,64}@[^@\s]+\.[a-z]{2,}$/i;

// ── Tokens ───────────────────────────────────────────────────────────────────────
export type TokenPurpose = "verify_email" | "reset_password" | "change_email" | "oauth_signup";
export const TOKEN_TTL_MIN: Record<TokenPurpose, number> = { verify_email: 24 * 60, reset_password: 30, change_email: 60, oauth_signup: 60 };
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Issue a single-use token. Earlier unused tokens of the same purpose for the user are voided. */
export async function issueToken(tx: Tx, t: { purpose: TokenPurpose; userId: string | null; email: string; data?: Record<string, unknown> }) {
  const raw = randomBytes(32).toString("base64url");
  await tx.as("app_auth", async () => {
    if (t.userId) await tx.query("UPDATE core.auth_token SET used_at = now() WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL", [t.userId, t.purpose]);
    await tx.query(`INSERT INTO core.auth_token(token_hash, purpose, user_id, email, data, expires_at)
                    VALUES ($1, $2, $3, $4, $5, now() + make_interval(mins => $6))`,
      [sha256(raw), t.purpose, t.userId, t.email, JSON.stringify(t.data ?? {}), TOKEN_TTL_MIN[t.purpose]]);
  });
  return raw;
}

export interface TokenRow { id: string; purpose: TokenPurpose; user_id: string | null; email: string; data: Record<string, any>; expires_at: string; used_at: string | null }
/** Consume a token exactly once. Expired, used, unknown or wrong-purpose tokens all fail alike. */
export async function consumeToken(tx: Tx, purpose: TokenPurpose, raw: string): Promise<TokenRow> {
  if (typeof raw !== "string" || raw.length < 20 || raw.length > 100) throw invalidLink();
  return tx.as("app_auth", async () => {
    const row = await tx.maybe<TokenRow>("SELECT * FROM core.auth_token WHERE token_hash = $1 FOR UPDATE", [sha256(raw)]);
    if (!row || row.purpose !== purpose || row.used_at || new Date(row.expires_at) <= new Date()) throw invalidLink();
    await tx.query("UPDATE core.auth_token SET used_at = now() WHERE id = $1", [row.id]);
    return row;
  });
}
const invalidLink = () => new AppError("validation_failed", "This link is invalid or has expired. Request a new one.");

// ── Rate limiting (database-backed) ──────────────────────────────────────────────
/** Records an attempt and throws rate_limited when `key` exceeds `limit` within `windowMin`. */
export async function throttle(tx: Tx, key: string, limit: number, windowMin: number) {
  await tx.as("app_auth", async () => {
    const { n } = await tx.one<{ n: number }>("SELECT count(*)::int AS n FROM core.auth_attempt WHERE key = $1 AND at > now() - make_interval(mins => $2)", [key, windowMin]);
    if (n >= limit) throw new AppError("rate_limited", "Too many attempts. Wait a few minutes and try again.");
    await tx.query("INSERT INTO core.auth_attempt(key) VALUES ($1)", [key]);
  });
}
export async function clearThrottle(tx: Tx, key: string) {
  await tx.as("app_auth", () => tx.query("DELETE FROM core.auth_attempt WHERE key = $1", [key]));
}
export const ipKey = (ip: string | null | undefined) => sha256(`ip:${ip ?? "unknown"}`).slice(0, 32);

// ── Sealed cookies (AES-256-GCM, key from AUTH_SECRET via HKDF) ──────────────────
function key(purpose: string) {
  return Buffer.from(hkdfSync("sha256", authSecret(), Buffer.from("aitherly-auth-v1"), Buffer.from(purpose), 32));
}
export function seal(purpose: string, value: unknown, ttlSec: number): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(purpose), iv);
  const body = Buffer.concat([c.update(JSON.stringify({ v: value, exp: Date.now() + ttlSec * 1000 }), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}
export function unseal<T>(purpose: string, sealed: string | undefined | null): T | null {
  if (!sealed || sealed.length > 8192) return null;
  try {
    const buf = Buffer.from(sealed, "base64url");
    const d = createDecipheriv("aes-256-gcm", key(purpose), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    const out = JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8")) as { v: T; exp: number };
    return out.exp > Date.now() ? out.v : null;
  } catch { return null; }
}
