import type { Metadata } from "next";
import { blueprint } from "@aitherly/module-blueprint";
import { PageHeader } from "@/components/ui";
import { BlueprintViewer } from "@/components/blueprint/viewer";
import { UnlockButton } from "@/components/blueprint/unlock";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsTx } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Library blueprint" };
export const dynamic = "force-dynamic";

export default async function LibraryItem({ params }: { params: Promise<{ ws: string; slug: string }> }) {
  const { ws, slug } = await params;
  const { principal } = await requireWorkspace(ws);
  const r = await wsTx(principal, "app_blueprint", (tx) => blueprint.openLibraryItem(tx, principal, slug));
  // Scene thumbnails are frames of someone else's upload: the shared library never shows them.
  const signed = r.unlocked ? await blueprint.packageLinks(r.item.package, r.item.title) : {};
  const links = Object.fromEntries(Object.entries(signed).filter(([k]) => k !== "thumbs"));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader {...intro("bpLibrary", { parents: [{ label: "Library", href: "/dashboard/library" }], title: r.item.title, description: r.item.summary || undefined })}
        actions={!r.unlocked && <UnlockButton ws={ws} slug={slug} />} />
      {!r.unlocked && <p className="rounded-lg border border-line bg-surface-2 px-4 py-3 text-[13px] text-ink-2">You&apos;re seeing a preview. Unlock the full blueprint for half a credit, or get Student Pro for the whole library.</p>}
      <BlueprintViewer payload={r.item.payload} kind="blueprint" links={links} storageKey={`library-${slug}`} />
    </div>
  );
}
