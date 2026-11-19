import type { Metadata } from "next";
import Link from "next/link";
import { blueprint } from "@aitherly/module-blueprint";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsTx } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Library" };
export const dynamic = "force-dynamic";

export default async function Library({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const [items, e] = await wsTx(principal, "app_blueprint", async (tx) => [await blueprint.listLibrary(tx), await blueprint.entitlements(tx, principal)] as const);
  const included = e.plan.blueprintMonthly > 0 || !!e.seat;
  const niches = [...new Set(items.map((i) => i.niche))];
  return (
    <div className="flex flex-col gap-8">
      <PageHeader {...intro("bpLibrary")} actions={<Badge tone={included ? "spruce" : "neutral"}>{included ? "Full library included" : "Half a credit per blueprint"}</Badge>} />
      {!items.length ? <EmptyState title="The library is being filled" description="Canonical blueprints for folktales, Nollywood recaps, relationship stories, Bible stories, African history and finance stories are added here as they are made." /> :
        niches.map((n) => (
          <section key={n} className="flex flex-col gap-3" aria-labelledby={`n-${n}`}>
            <h2 id={`n-${n}`} className="heading-section capitalize">{n}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.filter((i) => i.niche === n).map((i) => (
                <Link key={i.id} href={`/dashboard/library/${i.slug}`} className="card flex flex-col gap-2 p-4 transition-colors hover:border-line-strong" data-testid={`library-${i.slug}`}>
                  <span className="title-card">{i.title}</span>
                  <span className="line-clamp-3 text-[13px] text-ink-2">{i.summary}</span>
                  <span className="caption mt-auto">{i.duration_sec ? `${Math.round(i.duration_sec / 6) / 10} min reference` : ""}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
    </div>
  );
}
