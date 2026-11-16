import { env } from "@aitherly/config";
import { PageTitle, Panel, Note } from "@/components/admin/kit";
import { adminPage, adminRead } from "@/lib/server/admin";
import { serviceFacts } from "@/lib/server/site-facts";

export const metadata = { title: "Platform settings" };

export default async function Platform() {
  const a = await adminPage("view");
  const i = await adminRead(a, "platform_settings", (tx, api) => api.integrations(tx));
  const e = env(); const f = serviceFacts();
  const groups: [string, [string, string][]][] = [
    ["Environment", [["Stage", e.AITHERLY_ENV], ["App URL", e.WEB_URL ?? "–"], ["Auth URL", e.AUTH_URL ?? "–"], ["Published sites", e.SITE_HOST_URL ?? "–"]]],
    ["Payments", [["Provider", e.PAYMENTS_PROVIDER], ["Effective mode", f.payments], ["Paystack mode", e.PAYSTACK_MODE ?? "–"], ["Live payments approved", e.PAYMENTS_LIVE_APPROVED ? "Yes" : "No"], ["Charge currency", e.PAYSTACK_CURRENCY ?? "–"], ["Approved plan prices", String(i.approved_prices)], ["Draft prices", String(i.draft_prices)], ["Review-only reviewers", e.PAYMENTS_LIVE_REVIEWERS ? `${e.PAYMENTS_LIVE_REVIEWERS.split(",").filter(Boolean).length} accounts` : "None"]]],
    ["AI", [["Provider mode", e.AITHERLY_PROVIDER_MODE], ["Net revenue per credit", `$${e.AI_CREDIT_NET_USD}`], ["Monthly platform budget", e.AI_PLATFORM_MONTHLY_USD ? `$${e.AI_PLATFORM_MONTHLY_USD}` : "–"]]],
    ["Email and sign-in", [["Email provider", e.EMAIL_PROVIDER], ["From", e.EMAIL_FROM ?? "–"], ["Support inbox", e.SUPPORT_EMAIL ?? "–"], ["Google sign-in", f.oauth.google ? "On" : "Off"], ["GitHub sign-in", f.oauth.github ? "On" : "Off"], ["Demo sign-in", e.AITHERLY_DEMO_AUTH ? "On" : "Off"]]],
  ];
  return (
    <>
      <PageTitle title="Platform settings" description="Current configuration of this deployment, read on the server. Values that are secrets are never displayed." />
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-2">
        {groups.map(([title, items]) => (
          <Panel key={title} title={title}>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">{items.map(([k, v]) => [<dt key={`${k}t`} className="text-muted-foreground">{k}</dt>, <dd key={`${k}d`} className="min-w-0 break-words">{v}</dd>])}</dl>
          </Panel>
        ))}
      </div>
      <Note>Settings are changed in the hosting provider's environment variables (Vercel for the web app, Render for the worker), then redeployed. Editing them from the browser is deliberately not possible.</Note>
    </>
  );
}
