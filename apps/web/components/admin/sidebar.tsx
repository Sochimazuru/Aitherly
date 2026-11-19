"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboardIcon, UsersIcon, BuildingIcon, RepeatIcon, BanknoteIcon, CoinsIcon, CompassIcon, PenToolIcon, BotIcon, MegaphoneIcon, ActivityIcon,
  CpuIcon, ReceiptIcon, WorkflowIcon, ListTreeIcon, UserPlusIcon, FilterIcon, CalendarCheckIcon, HeartPulseIcon, PlugIcon, WebhookIcon, BellRingIcon,
  ScrollTextIcon, ShieldCheckIcon, SettingsIcon, FileDownIcon, MailIcon, ChevronRightIcon, ArrowLeftIcon, ClapperboardIcon } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Logo } from "@/components/ui";

type Item = { href: string; label: string; icon: typeof UsersIcon };
export const ADMIN_NAV: { label: string; items: Item[] }[] = [
  { label: "Overview", items: [{ href: "/admin", label: "Executive overview", icon: LayoutDashboardIcon }] },
  { label: "Business", items: [
    { href: "/admin/users", label: "Users and customers", icon: UsersIcon },
    { href: "/admin/workspaces", label: "Workspaces and projects", icon: BuildingIcon },
    { href: "/admin/subscriptions", label: "Subscriptions", icon: RepeatIcon },
    { href: "/admin/payments", label: "Payments and revenue", icon: BanknoteIcon },
    { href: "/admin/credits", label: "Credits and usage", icon: CoinsIcon },
  ] },
  { label: "Product intelligence", items: [
    { href: "/admin/product/founder", label: "Founder Intelligence", icon: CompassIcon },
    { href: "/admin/product/design", label: "Design Studio", icon: PenToolIcon },
    { href: "/admin/product/agents", label: "AI Agents", icon: BotIcon },
    { href: "/admin/product/growth", label: "Growth", icon: MegaphoneIcon },
    { href: "/admin/engagement", label: "Product engagement", icon: ActivityIcon },
  ] },
  { label: "Aitherly Blueprint", items: [
    { href: "/admin/blueprint", label: "Jobs, costs and reports", icon: ClapperboardIcon },
  ] },
  { label: "AI operations", items: [
    { href: "/admin/ai/providers", label: "Model providers", icon: CpuIcon },
    { href: "/admin/ai/costs", label: "AI costs", icon: ReceiptIcon },
    { href: "/admin/ai/agents", label: "Agent execution", icon: WorkflowIcon },
    { href: "/admin/ai/runs", label: "Workflow monitoring", icon: ListTreeIcon },
  ] },
  { label: "Marketing and growth", items: [
    { href: "/admin/growth/acquisition", label: "Acquisition", icon: UserPlusIcon },
    { href: "/admin/growth/conversion", label: "Conversion", icon: FilterIcon },
    { href: "/admin/growth/retention", label: "Retention", icon: CalendarCheckIcon },
  ] },
  { label: "System", items: [
    { href: "/admin/system/health", label: "Infrastructure health", icon: HeartPulseIcon },
    { href: "/admin/system/integrations", label: "Integrations", icon: PlugIcon },
    { href: "/admin/system/webhooks", label: "Webhooks", icon: WebhookIcon },
    { href: "/admin/system/alerts", label: "Alerts", icon: BellRingIcon },
    { href: "/admin/messages", label: "Contact messages", icon: MailIcon },
    { href: "/admin/audit", label: "Audit log", icon: ScrollTextIcon },
  ] },
  { label: "Administration", items: [
    { href: "/admin/reports", label: "Reports and exports", icon: FileDownIcon },
    { href: "/admin/settings/admins", label: "Admins and permissions", icon: ShieldCheckIcon },
    { href: "/admin/settings/platform", label: "Platform settings", icon: SettingsIcon },
  ] },
];

const isActive = (path: string, href: string) => (href === "/admin" ? path === "/admin" : path === href || path.startsWith(`${href}/`));

export function AdminSidebar({ email, environment }: { email: string; environment: string }) {
  const path = usePathname() ?? "/admin";
  return (
    <Sidebar collapsible="icon" variant="sidebar" className="*:data-[slot=sidebar-inner]:bg-[radial-gradient(60%_18%_at_10%_0%,rgb(111_181_154/0.10),transparent)] *:data-[slot=sidebar-inner]:bg-background">
      <SidebarHeader className="h-14 justify-center border-b px-3">
        <Link href="/admin" className="flex items-center gap-2 overflow-hidden text-foreground">
          <Logo size={18} />
          <span className="rounded-md border border-spruce/30 bg-spruce/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-spruce group-data-[collapsible=icon]:hidden">Admin</span>
        </Link>
      </SidebarHeader>
      <SidebarContent className="gap-0">
        {ADMIN_NAV.map((g) => {
          const open = g.items.some((i) => isActive(path, i.href)) || g.label === "Overview" || g.label === "Business";
          return (
            <Collapsible key={g.label} defaultOpen={open} className="group/collapsible">
              <SidebarGroup className="py-1">
                <SidebarGroupLabel asChild className="text-[10.5px] uppercase tracking-[0.1em]">
                  <CollapsibleTrigger className="w-full">{g.label}<ChevronRightIcon className="ml-auto transition-transform group-data-[state=open]/collapsible:rotate-90" /></CollapsibleTrigger>
                </SidebarGroupLabel>
                <CollapsibleContent>
                  <SidebarGroupContent>
                    <SidebarMenu>
                      {g.items.map((i) => {
                        const on = isActive(path, i.href);
                        return (
                          <SidebarMenuItem key={i.href}>
                            <SidebarMenuButton asChild isActive={on} tooltip={i.label} className="data-[active=true]:bg-secondary data-[active=true]:text-foreground">
                              <Link href={i.href} aria-current={on ? "page" : undefined}><i.icon className={on ? "text-spruce" : undefined} /><span>{i.label}</span></Link>
                            </SidebarMenuButton>
                          </SidebarMenuItem>
                        );
                      })}
                    </SidebarMenu>
                  </SidebarGroupContent>
                </CollapsibleContent>
              </SidebarGroup>
            </Collapsible>
          );
        })}
      </SidebarContent>
      <SidebarFooter className="border-t p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="sm" tooltip="Back to the app" className="text-muted-foreground"><Link href="/app"><ArrowLeftIcon /><span>Back to the app</span></Link></SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <div className="px-2 pt-1 pb-1 group-data-[collapsible=icon]:hidden">
          <p className="truncate text-[11px] text-muted-foreground">{email}</p>
          <p className="text-[10px] uppercase tracking-[0.1em] text-muted-foreground/70">Owner · {environment}</p>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

export function currentLabel(path: string) {
  for (const g of ADMIN_NAV) for (const i of g.items) if (isActive(path, i.href)) return { group: g.label, label: i.label };
  return { group: "Admin", label: "" };
}
