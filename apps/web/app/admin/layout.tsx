import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/ui";
import { adminPage } from "@/lib/server/admin";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const NAV = [["/admin", "Overview"], ["/admin/users", "Users"], ["/admin/workspaces", "Workspaces"], ["/admin/messages", "Messages"], ["/admin/audit", "Audit log"]] as const;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const a = await adminPage();
  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-8">
          <Link href="/admin" className="flex items-center gap-2"><Logo /><span className="caption">Admin</span></Link>
          <nav aria-label="Admin" className="-mx-1 flex flex-1 gap-1 overflow-x-auto px-1">
            {NAV.map(([href, label]) => <Link key={href} href={href} className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] text-ink-2 hover:bg-paper-2 hover:text-ink">{label}</Link>)}
          </nav>
          <span className="caption">{a.email}</span>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-[1240px] px-4 py-8 sm:px-8">{children}</main>
    </div>
  );
}
