import { ToastProvider } from "@/components/ui/client";
import type { Metadata } from "next";
import { env } from "@aitherly/config";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AdminSidebar } from "@/components/admin/sidebar";
import { AdminHeader } from "@/components/admin/header";
import { adminPage } from "@/lib/server/admin";
import { serviceFacts } from "@/lib/server/site-facts";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Private operating console. Every page re-checks access on the server; this layout only frames it. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const a = await adminPage();
  const e = env();
  return (
    <SidebarProvider className="bg-background text-foreground">
      <AdminSidebar email={a.email} environment={e.AITHERLY_ENV} />
      <SidebarInset className="min-w-0 bg-background">
        <AdminHeader environment={e.AITHERLY_ENV} paymentMode={serviceFacts().payments} />
        <main id="main" className="mx-auto flex w-full max-w-[1320px] min-w-0 flex-1 flex-col gap-6 p-4 md:p-6"><ToastProvider>{children}</ToastProvider></main>
      </SidebarInset>
    </SidebarProvider>
  );
}
