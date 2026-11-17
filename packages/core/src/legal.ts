/**
 * Legal documents, consent records and contact routing.
 * Versions identify the exact text a user accepted (the date it took effect). Changing a
 * document's substance means changing its version here, so new acceptances are traceable.
 */
import { env } from "@aitherly/config";
import type { Tx } from "@aitherly/db";
import { ipKey } from "./auth/primitives";

export const LEGAL_VERSIONS = {
  terms: "2026-11-14",
  privacy: "2026-11-17",
  dpa: "2026-11-17",
  billing: "2026-11-14",
} as const;
export type LegalDocument = keyof typeof LEGAL_VERSIONS;

/**
 * Operator of Aitherly. Public identity, as approved by the founder: name, RC number and country
 * only. No physical address is published (founder's instruction); contact goes through the
 * business inboxes or the contact form.
 */
export const COMPANY = {
  name: "CLASSY-TEK LTD",
  brand: "Aitherly",
  registration: "RC 1002758",
  country: "Nigeria",
  /** The one-line public identity used on every page. */
  identity: "CLASSY-TEK LTD (RC 1002758), Nigeria",
  website: "https://theaitherly.com",
} as const;

/** Records acceptance of the given documents at their current versions. */
export async function recordConsent(tx: Tx, input: { userId: string; workspaceId?: string | null; documents: LegalDocument[]; context: "signup" | "oauth_signup" | "checkout"; ip?: string | null; userAgent?: string | null }) {
  await tx.query("SELECT core.record_consent($1, $2, $3, $4, $5, $6, $7)", [
    input.userId, input.workspaceId ?? null, input.documents, input.documents.map((d) => LEGAL_VERSIONS[d]), input.context,
    ipKey(input.ip), input.userAgent?.slice(0, 400) ?? null,
  ]);
}

/** Business inboxes (Zoho Mail), from configuration. Null when not configured. */
export function inboxes() {
  const e = env();
  return {
    support: e.SUPPORT_EMAIL ?? null,
    privacy: e.PRIVACY_EMAIL ?? e.SUPPORT_EMAIL ?? null,
    billing: e.BILLING_EMAIL ?? e.SUPPORT_EMAIL ?? null,
    contact: e.CONTACT_INBOX ?? e.SUPPORT_EMAIL ?? null,
  };
}

/** Inbox that receives a contact-form message for a topic, or null when none is configured. */
export function inboxForTopic(topic: string): string | null {
  const i = inboxes();
  if (topic === "privacy") return i.privacy;
  if (topic === "billing" || topic === "pricing") return i.billing ?? i.contact;
  return i.contact;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Queues a notification of a contact-form message to the business inbox, with Reply-To set to
 * the visitor so a reply from the inbox goes straight to them. Returns false when no inbox is set.
 */
export async function routeContactMessage(tx: Tx, m: { name: string; email: string; company?: string; topic: string; message: string }): Promise<boolean> {
  const to = inboxForTopic(m.topic);
  if (!to) return false;
  const subject = `[Aitherly contact · ${m.topic}] ${m.name}`.slice(0, 200);
  const text = `From: ${m.name} <${m.email}>${m.company ? `\nCompany: ${m.company}` : ""}\nTopic: ${m.topic}\n\n${m.message}\n\nReply to this email to answer the sender directly.`;
  const html = `<p><strong>From:</strong> ${esc(m.name)} &lt;${esc(m.email)}&gt;${m.company ? `<br><strong>Company:</strong> ${esc(m.company)}` : ""}<br><strong>Topic:</strong> ${esc(m.topic)}</p><p>${esc(m.message).replace(/\n/g, "<br>")}</p>`;
  const provider = env().EMAIL_PROVIDER;
  await tx.as("app_auth", () => tx.query(
    `INSERT INTO core.email_outbox(to_email, template, subject, text_body, html_body, status, provider, reply_to) VALUES ($1, 'contact_notice', $2, $3, $4, $5, $6, $7)`,
    [to, subject, text, html, provider === "capture" ? "captured" : "queued", provider, m.email]));
  return true;
}

/** Days between a deletion request and its completion (time to cancel a mistaken request). */
export const DELETION_GRACE_DAYS = 30;

/** Completes due account deletions. Called by the worker sweep. */
export async function purgeDeletedAccounts(tx: Tx): Promise<number> {
  const r = await tx.as("app_auth", () => tx.one<{ n: number }>("SELECT core.purge_deleted_users(make_interval(days => $1)) AS n", [DELETION_GRACE_DAYS]));
  return r.n;
}
