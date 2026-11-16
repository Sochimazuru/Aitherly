"use client";
import { usePathname } from "next/navigation";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { currentLabel } from "./sidebar";

export function AdminHeader({ environment, paymentMode }: { environment: string; paymentMode: string }) {
  const { group, label } = currentLabel(usePathname() ?? "/admin");
  return (
    <header className="sticky top-0 z-40 flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-background/80 px-4 backdrop-blur-sm md:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <SidebarTrigger />
        <Separator orientation="vertical" className="h-4 data-[orientation=vertical]:self-center" />
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
          <span className="hidden text-muted-foreground sm:inline">{group}</span>
          {label && <span className="hidden text-muted-foreground sm:inline">/</span>}
          <span className="truncate font-medium">{label || "Admin"}</span>
        </nav>
      </div>
      <div className="hidden items-center gap-2 text-[11px] sm:flex">
        <span className="rounded-full border px-2 py-0.5 capitalize text-muted-foreground">{environment}</span>
        <span className={paymentMode === "live" ? "rounded-full border border-spruce/40 bg-spruce/10 px-2 py-0.5 text-spruce" : "rounded-full border px-2 py-0.5 text-muted-foreground"}>Payments: {paymentMode}</span>
      </div>
    </header>
  );
}
