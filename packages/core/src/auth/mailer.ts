/**
 * Account email: templates plus the core.email_outbox. Every message is written to the outbox
 * inside the caller's transaction (so a rolled-back action sends nothing). Delivery:
 *  - capture (local/test): status "captured", visible at the development-only /dev/mail page;
 *  - resend: deliverOutbox() sends queued messages through Resend's HTTPS API.
 * Real sending needs RESEND_API_KEY, EMAIL_FROM and a verified sending domain (owner action).
 */
import { env, authUrl } from "@aitherly/config";
import type { Tx } from "@aitherly/db";

export type AccountTemplate =
  | { kind: "verify_email"; name: string; link: string }
  | { kind: "reset_password"; name: string; link: string }
  | { kind: "reset_no_password"; name: string; link: string; providers: string[] }
  | { kind: "change_email_confirm"; name: string; link: string; newEmail: string }
  | { kind: "oauth_signup_confirm"; link: string; provider: string }
  | { kind: "account_exists"; name: string; signInLink: string; resetLink: string }
  | { kind: "security_notice"; name: string; event: string; detail: string }
  | { kind: "workspace_invitation"; inviter: string; workspace: string; role: string; link: string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const PROVIDER = (p: string) => (p === "google" ? "Google" : p === "github" ? "GitHub" : p);

export function render(t: AccountTemplate): { subject: string; text: string; cta?: { label: string; href: string } } {
  const hi = "name" in t && t.name ? `Hi ${t.name.split(" ")[0]},` : "Hello,";
  switch (t.kind) {
    case "verify_email":
      return { subject: "Confirm your email for Aitherly", text: `${hi}\n\nConfirm your email address to finish creating your Aitherly account. The link works once and expires in 24 hours.\n\nIf you did not create an account, you can ignore this email.`, cta: { label: "Confirm email", href: t.link } };
    case "reset_password":
      return { subject: "Reset your Aitherly password", text: `${hi}\n\nUse this link to choose a new password. It works once and expires in 30 minutes. Your other sessions will be signed out.\n\nIf you did not ask for this, ignore this email: your password stays the same.`, cta: { label: "Choose a new password", href: t.link } };
    case "reset_no_password":
      return { subject: "Set a password for Aitherly", text: `${hi}\n\nYour account signs in with ${t.providers.map(PROVIDER).join(" or ")} and has no password yet. You can keep using ${t.providers.map(PROVIDER).join(" or ")}, or set a password with this link (it works once and expires in 30 minutes).\n\nIf you did not ask for this, ignore this email.`, cta: { label: "Set a password", href: t.link } };
    case "change_email_confirm":
      return { subject: "Confirm your new email for Aitherly", text: `${hi}\n\nConfirm that ${t.newEmail} should become the email for your Aitherly account. The link works once and expires in 1 hour.\n\nIf you did not ask for this, ignore this email.`, cta: { label: "Confirm new email", href: t.link } };
    case "oauth_signup_confirm":
      return { subject: "Confirm your email to finish signing up", text: `Hello,\n\nYou are creating an Aitherly account with ${PROVIDER(t.provider)}. Confirm this email address to finish. The link works once and expires in 1 hour.\n\nIf this was not you, ignore this email: no account is created.`, cta: { label: "Confirm and continue", href: t.link } };
    case "account_exists":
      return { subject: "You already have an Aitherly account", text: `${hi}\n\nSomeone tried to create an Aitherly account with this email address, which already has one. Nothing was changed and no accounts were joined.\n\nSign in: ${t.signInLink}\nForgot your password: ${t.resetLink}\n\nIf this was not you, you can ignore this email.` };
    case "workspace_invitation":
      return { subject: `${t.inviter} invited you to ${t.workspace} on Aitherly`, text: `Hello,\n\n${t.inviter} invited you to join the workspace "${t.workspace}" on Aitherly as ${t.role}. Sign in or create an account with this email address, then accept the invitation. The link expires in 14 days.\n\nIf you were not expecting this, you can ignore this email.`, cta: { label: "Accept invitation", href: t.link } };
    case "security_notice":
      return { subject: `Security notice: ${t.event}`, text: `${hi}\n\n${t.detail}\n\nIf this was you, no action is needed. If not, reset your password and review your sign-in methods in Settings, Security.` };
  }
}

function html(subject: string, text: string, cta?: { label: string; href: string }) {
  const paras = text.split(/\n\n+/).map((p) => `<p style="margin:0 0 16px">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const button = cta ? `<p style="margin:24px 0"><a href="${esc(cta.href)}" style="display:inline-block;background:#f5f5f5;color:#050505;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">${esc(cta.label)}</a></p><p style="margin:0 0 16px;color:#8a8a8a;font-size:13px">Or paste this link into your browser:<br>${esc(cta.href)}</p>` : "";
  return `<!doctype html><html><body style="margin:0;background:#050505;color:#f5f5f5;font-family:Geist,-apple-system,Segoe UI,Roboto,sans-serif;font-size:15px;line-height:1.55"><div style="max-width:520px;margin:0 auto;padding:40px 24px"><p style="margin:0 0 32px;font-weight:600;letter-spacing:-0.02em">aitherly</p><h1 style="font-size:20px;margin:0 0 20px">${esc(subject)}</h1>${paras}${button}<p style="margin:32px 0 0;color:#6b6b6b;font-size:12px">Aitherly account email. You receive this because of activity on your account.</p></div></body></html>`;
}

/** Queue (or capture) one account email in the current transaction. */
export async function sendAccountEmail(tx: Tx, to: string, t: AccountTemplate) {
  const r = render(t);
  const text = r.cta ? `${r.text}\n\n${r.cta.label}: ${r.cta.href}` : r.text;
  const status = env().EMAIL_PROVIDER === "capture" ? "captured" : "queued";
  await tx.as("app_auth", () => tx.query(
    `INSERT INTO core.email_outbox(to_email, template, subject, text_body, html_body, status, provider) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [to, t.kind, r.subject, text, html(r.subject, r.text, r.cta), status, env().EMAIL_PROVIDER]));
}

export const link = (path: string, params: Record<string, string>) => `${authUrl()}${path}?${new URLSearchParams(params)}`;

/**
 * Deliver queued messages through Resend (https://resend.com/docs/api-reference/emails/send-email).
 * Called by the worker; a no-op unless EMAIL_PROVIDER=resend. Never logs addresses or bodies.
 *
 * Each message is claimed and sent inside its own transaction, which keeps the row lock
 * (FOR UPDATE SKIP LOCKED) until the outcome is recorded: two workers or overlapping sweeps can
 * never send the same message. The outbox id is the Resend Idempotency-Key as a second guard.
 * Outcomes: 2xx → sent (provider id stored). 408, 429, 5xx, timeout or network error → stays queued
 * with the error recorded, retried on the next sweep. Any other 4xx → failed (not retried).
 */
export async function deliverOutbox(withTxFn: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>, limit = 20): Promise<number> {
  const e = env();
  if (e.EMAIL_PROVIDER !== "resend") return 0;
  const endpoint = `${(e.RESEND_API_BASE ?? "https://api.resend.com").replace(/\/$/, "")}/emails`;
  let sent = 0;
  for (let i = 0; i < limit; i++) {
    const outcome = await withTxFn((tx) => tx.as("app_auth", async () => {
      const m = await tx.maybe<{ id: string; to_email: string; subject: string; text_body: string; html_body: string; reply_to: string | null }>(
        "SELECT id, to_email, subject, text_body, html_body, reply_to FROM core.email_outbox WHERE status = 'queued' ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED");
      if (!m) return "empty" as const;
      let status: "sent" | "queued" | "failed" = "queued", providerId: string | null = null, error: string | null = null;
      try {
        const res = await fetch(endpoint, {
          method: "POST", signal: AbortSignal.timeout(15_000),
          headers: { Authorization: `Bearer ${e.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": m.id },
          body: JSON.stringify({ from: e.EMAIL_FROM, to: [m.to_email], subject: m.subject, text: m.text_body, html: m.html_body, ...(m.reply_to ? { reply_to: m.reply_to } : {}) }),
        });
        const j = (await res.json().catch(() => ({}))) as { id?: string };
        if (res.ok) { status = "sent"; providerId = j.id ?? null; }
        else { error = `HTTP ${res.status}`; status = res.status === 408 || res.status === 429 || res.status >= 500 ? "queued" : "failed"; }
      } catch (err) { error = (err as Error).name; status = "queued"; }
      await tx.query("UPDATE core.email_outbox SET status = $2, provider_id = $3, error = $4, sent_at = CASE WHEN $2 = 'sent' THEN now() END WHERE id = $1",
        [m.id, status, providerId, error]);
      return status;
    }));
    if (outcome === "empty") break;
    if (outcome === "sent") sent++;
    if (outcome === "queued") break; // provider unavailable or rate-limited: retry on the next sweep
  }
  return sent;
}
