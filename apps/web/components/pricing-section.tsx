import Link from "next/link";
import { CheckCircle2, Sprout, Rocket, Building2 } from "lucide-react";
import type { Plan } from "@aitherly/core";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import * as PricingCard from "@/components/pricing-card";
import { Reveal } from "@/components/ui/reveal";

/**
 * Pricing (Efferd pricing-3 adapted). Plans, prices, credits and quotas come straight from the billing catalogue
 * (billing.plan), so what is shown always matches what checkout charges. Plans are billed monthly.
 * Signed-in visitors go to their workspace billing page (the real checkout); others create an account first.
 */
const FEATURE_LABEL: Record<string, string> = {
  founder: "Founder Intelligence", design: "Design Studio", agents: "AI Agents", growth: "Growth tools",
  byok: "Bring your own AI provider key", exports: "Exports", team: "Team roles and permissions",
};
const SUMMARY: Record<string, string> = {
  starter: "Explore every module on one idea.",
  builder: "For a founder actively validating and launching.",
  studio: "For small teams running several ventures.",
};
const ICON: Record<string, React.ReactNode> = { starter: <Sprout />, builder: <Rocket />, studio: <Building2 /> };

export function PricingSection({ plans, signedIn = false, heading = true }: { plans: Plan[]; signedIn?: boolean; heading?: boolean }) {
  const featured = plans.find((p) => p.key === "builder")?.key ?? plans[Math.min(1, plans.length - 1)]?.key;
  return (
    <section className="w-full px-5 sm:px-8" id="pricing">
      {heading && (
        <Reveal className="mx-auto mb-6 max-w-xl space-y-3 text-center">
          <div className="flex justify-center"><div className="rounded-full border px-4 py-1 text-muted-foreground text-xs uppercase tracking-[0.16em]">Pricing</div></div>
          <h2 className="font-heading font-semibold text-3xl tracking-tight md:text-4xl">Plans for every stage of the idea.</h2>
          <p className="text-muted-foreground text-sm md:text-base">Every plan includes the core modules and a monthly credit allowance. Upgrade, downgrade or cancel from your workspace at any time.</p>
        </Reveal>
      )}
      <div className="mx-auto grid w-full max-w-5xl gap-5 py-6 md:grid-cols-3 md:gap-4">
        {plans.map((plan, i) => {
          const popular = plan.key === featured;
          const price = plan.price_cents === 0 ? "Free" : `$${(plan.price_cents / 100).toFixed(plan.price_cents % 100 ? 2 : 0)}`;
          const href = signedIn ? "/app/billing" : "/login?mode=new";
          return (
            <Reveal key={plan.key} delay={i * 80} className="h-full">
              <PricingCard.Card className={cn("h-full w-full max-w-full transition-transform duration-300", popular && "border-spruce/40 md:-translate-y-2 md:shadow-[0_30px_80px_-30px_rgb(111_181_154/0.45)]")}>
                <PricingCard.Header isPopular={popular}>
                  <PricingCard.Plan>
                    <PricingCard.PlanName><span className="text-spruce [&_svg]:size-4">{ICON[plan.key] ?? <Sprout />}</span><span>{plan.name}</span></PricingCard.PlanName>
                    {popular && <PricingCard.Badge className="border-spruce/40 text-spruce">Most chosen</PricingCard.Badge>}
                  </PricingCard.Plan>
                  <PricingCard.Price>
                    <PricingCard.MainPrice>{price}</PricingCard.MainPrice>
                    {plan.price_cents > 0 && <PricingCard.Period>/month</PricingCard.Period>}
                  </PricingCard.Price>
                  <p className="mb-4 text-sm text-foreground/80"><span className="mono text-foreground">{plan.monthly_credits.toLocaleString("en-US")}</span> credits every month</p>
                  <Button asChild className="w-full font-semibold" variant={popular ? "default" : "outline"}>
                    <Link href={href}>{signedIn ? (plan.price_cents ? `Choose ${plan.name}` : "Go to billing") : `Start with ${plan.name}`}</Link>
                  </Button>
                </PricingCard.Header>
                <PricingCard.Body>
                  <PricingCard.Description>{SUMMARY[plan.key] ?? ""}</PricingCard.Description>
                  <PricingCard.List>
                    {[...plan.features.map((f) => FEATURE_LABEL[f] ?? f),
                      plan.quotas.published_pages != null ? `${plan.quotas.published_pages} published ${plan.quotas.published_pages === 1 ? "page" : "pages"}` : null,
                      plan.quotas.design_spaces != null ? `${plan.quotas.design_spaces} design spaces` : null,
                      plan.quotas.panel_size_max != null ? `Buyer panels up to ${plan.quotas.panel_size_max}` : null,
                    ].filter(Boolean).map((item) => (
                      <PricingCard.ListItem className="text-[13px]" key={item as string}>
                        <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-spruce" /><span>{item}</span>
                      </PricingCard.ListItem>
                    ))}
                  </PricingCard.List>
                </PricingCard.Body>
              </PricingCard.Card>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
