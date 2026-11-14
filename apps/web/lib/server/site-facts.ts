/**
 * Facts the public site states about the service. Company identity comes from CLASSY-TEK
 * LTD's CAC record (core COMPANY); service facts are derived from this deployment's own
 * configuration, so statements about providers and modes are true in every environment.
 */
import "server-only";
import { env } from "@aitherly/config";
import { COMPANY, LEGAL_VERSIONS, legal } from "@aitherly/core";

export { COMPANY, LEGAL_VERSIONS };

/** Effective date shown on the documents (the version string is the date it took effect). */
export const EFFECTIVE = "14 November 2026";

export function contacts() {
  const i = legal.inboxes();
  return { support: i.support, privacy: i.privacy, billing: i.billing };
}

export interface Processor { name: string; purpose: string; data: string; location: string; active: boolean; note?: string }

/** Every third party the service is built to use, with whether it is active in this deployment. */
export function processors(): Processor[] {
  const e = env();
  const deployed = e.AITHERLY_ENV !== "local";
  const live = e.AITHERLY_PROVIDER_MODE === "live";
  const out: Processor[] = [
    { name: "Supabase", purpose: "Database hosting", data: "All account, workspace and billing records", location: "European Union (Ireland)", active: deployed },
    { name: "Vercel", purpose: "Web application hosting", data: "Requests to the web app, including IP address and browser details", location: "European Union (Ireland) for application processing; global network for delivery", active: deployed },
    { name: "Render", purpose: "Background processing and hosting of published landing pages", data: "Workspace data processed by AI tasks; visits and sign-ups on published pages", location: "European Union (Germany)", active: deployed },
    { name: "Anthropic", purpose: "AI model processing", data: "The workspace content an AI task needs (for example your venture brief, numbers and instructions) and the generated result", location: "United States", active: live, note: live ? undefined : "Used when real AI processing is switched on" },
    { name: "Resend", purpose: "Account email delivery", data: "Email address, name and message content of account emails and contact notifications", location: "United States", active: e.EMAIL_PROVIDER === "resend" },
    { name: "Zoho Mail", purpose: "Business inbox for support, billing and privacy requests", data: "Messages you send us and our replies", location: "Depends on the Zoho data centre of the company's account", active: !!(e.SUPPORT_EMAIL || e.PRIVACY_EMAIL || e.BILLING_EMAIL || e.CONTACT_INBOX) },
    { name: "Google", purpose: "Sign in with Google, only if you choose it", data: "Your Google account identifier, name and email", location: "Global", active: !!e.GOOGLE_CLIENT_ID },
    { name: "GitHub", purpose: "Sign in with GitHub, only if you choose it", data: "Your GitHub account identifier, name and email", location: "United States", active: !!e.GITHUB_CLIENT_ID },
  ];
  if (e.PAYMENTS_PROVIDER === "paystack" || e.PAYMENTS_PROVIDER === "mock") {
    const liveOn = e.PAYMENTS_PROVIDER === "paystack" && e.PAYSTACK_MODE === "live" && e.PAYMENTS_LIVE_APPROVED;
    out.push({ name: "Paystack", purpose: "Payment processing", data: "Billing email, payment reference, plan and amount. Card details are entered with Paystack and never reach Aitherly.", location: "Nigeria", active: liveOn,
      note: liveOn ? undefined : "Integrated; live payments are not switched on yet" });
  }
  if (e.PAYMENTS_PROVIDER === "flutterwave") out.push({ name: "Flutterwave", purpose: "Payment processing", data: "Billing email, payment reference, plan and amount. Card details never reach Aitherly.", location: "Nigeria", active: e.FLUTTERWAVE_MODE === "live" && e.PAYMENTS_LIVE_APPROVED });
  return out;
}

/** One honest note about payments for the billing page, from the configured mode. */
export function paymentsNote(): string {
  const e = env();
  if (e.PAYMENTS_PROVIDER === "mock") return "Payments are simulated in this environment. Checkout opens a confirmation page and nothing is charged.";
  const mode = e.PAYMENTS_PROVIDER === "paystack" ? e.PAYSTACK_MODE : e.FLUTTERWAVE_MODE;
  if (mode !== "live" || !e.PAYMENTS_LIVE_APPROVED) return "Payments run in test mode in this environment. No real card is charged.";
  return "Payments are processed securely by our payment provider. Card details never reach Aitherly.";
}

/** One honest sentence about what this deployment is, for the footer and About page. */
export function deploymentStatus(): { stage: "local" | "staging" | "production"; line: string; items: string[] } {
  const e = env();
  const ai = e.AITHERLY_PROVIDER_MODE === "live" ? "AI responses come from Anthropic models." : "AI responses come from simulated providers, so nothing is sent to an AI company.";
  const mail = e.EMAIL_PROVIDER === "resend" ? "Account emails are delivered for real." : "Account emails are captured locally and not sent.";
  if (e.AITHERLY_ENV === "local") return { stage: "local", line: "This is a local build. AI, payments, email and hosting may be simulated.", items: ["It runs on your own machine for evaluation.", ai, paymentsNote(), mail, "Pricing shown on this site is provisional."] };
  if (e.AITHERLY_ENV === "staging") return { stage: "staging", line: "Staging preview for testing. Not open to the public yet.", items: ["This is a pre-launch staging environment.", ai, paymentsNote(), mail, "Pricing shown on this site is provisional."] };
  return { stage: "production", line: "", items: [ai, "Prices are shown before you pay, and you can cancel a plan at any time."] };
}

/** What is switched on in this deployment, for in-app wording that must stay true. */
export function serviceFacts() {
  const e = env();
  const payMode = e.PAYMENTS_PROVIDER === "mock" ? "simulated" : ((e.PAYMENTS_PROVIDER === "paystack" ? e.PAYSTACK_MODE : e.FLUTTERWAVE_MODE) === "live" && e.PAYMENTS_LIVE_APPROVED ? "live" : "test");
  return {
    stage: e.AITHERLY_ENV,
    aiLive: e.AITHERLY_PROVIDER_MODE === "live",
    emailLive: e.EMAIL_PROVIDER === "resend",
    payments: payMode as "simulated" | "test" | "live",
    oauth: { google: !!e.GOOGLE_CLIENT_ID, github: !!e.GITHUB_CLIENT_ID },
    siteHost: e.SITE_HOST_URL,
  };
}

/** Short badge text for billing views; null when payments are live (nothing to qualify). */
export function paymentsBadge(): string | null {
  const p = serviceFacts().payments;
  return p === "simulated" ? "Simulated payments · nothing is charged" : p === "test" ? "Test mode · no real card is charged" : null;
}
