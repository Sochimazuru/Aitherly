"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CaretUpDown, List, X, SignOut, Check, Plus, UserCircle } from "@phosphor-icons/react";
import {
  LayoutDashboardIcon, LightbulbIcon, CompassIcon, PenToolIcon, MegaphoneIcon, BotIcon, ActivityIcon, StampIcon,
  CreditCardIcon, BellIcon, SettingsIcon, LifeBuoyIcon, SignpostIcon, ChevronDownIcon, type LucideIcon,
} from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Avatar, Badge, Credits, Logo, cx } from "@/components/ui";
import { api } from "@/lib/client/api";
import { Button, Dialog, Field, Input } from "@/components/ui/client";
import { replayTour } from "./product-tour";

interface Props {
  ws: { slug: string; name: string; plan: string; role: string };
  workspaces: { slug: string; name: string; role: string }[];
  user: { name: string; email: string };
  counts: { approvals: number; notifications: number };
  credits: number;
  /** Environment badge (hidden in production). */
  stage: "local" | "staging" | "production";
}

type NavItem = { href: string; label: string; icon: LucideIcon; count?: keyof Props["counts"]; tour?: string };
/**
 * Navigation grouped by the founder's order of work: the workspace, building the venture, the AI work that supports it,
 * and account administration. Every item is a real route.
 */
const GROUPS: { id: string; label: string; items: NavItem[] }[] = [
  { id: "workspace", label: "Workspace", items: [
    { href: "", label: "Overview", icon: LayoutDashboardIcon },
    { href: "/projects", label: "Ventures", icon: LightbulbIcon, tour: "nav-projects" },
  ] },
  { id: "build", label: "Build", items: [
    { href: "/founder", label: "Founder Intelligence", icon: CompassIcon, tour: "nav-founder" },
    { href: "/design", label: "Design", icon: PenToolIcon, tour: "nav-design" },
    { href: "/growth", label: "Growth", icon: MegaphoneIcon, tour: "nav-growth" },
  ] },
  { id: "ai", label: "AI workspace", items: [
    { href: "/agents", label: "Agents", icon: BotIcon, tour: "nav-agents" },
    { href: "/runs", label: "Runs", icon: ActivityIcon },
    { href: "/approvals", label: "Approvals", icon: StampIcon, count: "approvals" },
  ] },
  { id: "account", label: "Account", items: [
    { href: "/billing", label: "Billing and usage", icon: CreditCardIcon },
    { href: "/notifications", label: "Notifications", icon: BellIcon, count: "notifications" },
    { href: "/settings", label: "Settings", icon: SettingsIcon },
  ] },
];

const rowCls = (on: boolean) => cx("group relative flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] transition-colors duration-200",
  on ? "bg-surface-2 font-medium text-ink ring-1 ring-line" : "text-ink-2 hover:bg-paper-2 hover:text-ink");

function NavLinks({ base, counts, onNavigate }: { base: string; counts: Props["counts"]; onNavigate?: () => void }) {
  const path = usePathname();
  const active = (href: string) => (href === "" ? path === base : path === base + href || path.startsWith(base + href + "/"));
  const item = (n: NavItem) => {
    const Icon = n.icon;
    const on = active(n.href);
    const c = n.count ? counts[n.count] : 0;
    return (
      <li key={n.href}>
        <Link href={base + n.href} onClick={onNavigate} aria-current={on ? "page" : undefined} data-tour={n.tour} className={rowCls(on)}>
          {on && <span aria-hidden="true" className="absolute inset-y-1.5 -left-3 w-[3px] rounded-r-full bg-spruce" />}
          <Icon className={cx("size-4 shrink-0 stroke-[1.75]", on ? "text-spruce" : "text-muted group-hover:text-ink-2")} />
          <span className="truncate">{n.label}</span>
          {c > 0 && <span className={cx("ml-auto mono rounded-md px-1.5 text-[11px] leading-5", n.count === "approvals" ? "bg-ember-soft text-ember" : "bg-paper-2 text-ink-2")}>{c}</span>}
        </Link>
      </li>
    );
  };
  return (
    <nav aria-label="Workspace" className="flex flex-col gap-3">
      {GROUPS.map((g) => (
        <Collapsible key={g.id} defaultOpen className="group/nav flex flex-col gap-1">
          <CollapsibleTrigger className="flex h-6 items-center justify-between rounded-md px-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-faint transition-colors hover:text-muted">
            {g.label}
            <ChevronDownIcon className="size-3.5 transition-transform duration-200 group-data-[state=closed]/nav:-rotate-90" />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="flex flex-col gap-0.5">{g.items.map(item)}</ul>
          </CollapsibleContent>
        </Collapsible>
      ))}
      <Collapsible defaultOpen className="group/nav flex flex-col gap-1">
        <CollapsibleTrigger className="flex h-6 items-center justify-between rounded-md px-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-faint transition-colors hover:text-muted">
          Help
          <ChevronDownIcon className="size-3.5 transition-transform duration-200 group-data-[state=closed]/nav:-rotate-90" />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ul className="flex flex-col gap-0.5">
            <li><Link href="/faq" onClick={onNavigate} className={rowCls(false)}><LifeBuoyIcon className="size-4 shrink-0 stroke-[1.75] text-muted group-hover:text-ink-2" />Help and FAQ</Link></li>
            <li><button type="button" onClick={() => { onNavigate?.(); setTimeout(replayTour, 250); }} data-testid="replay-tour" className={cx(rowCls(false), "w-full text-left")}><SignpostIcon className="size-4 shrink-0 stroke-[1.75] text-muted group-hover:text-ink-2" />Replay product tour</button></li>
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </nav>
  );
}

function WorkspaceSwitcher({ ws, workspaces }: Pick<Props, "ws" | "workspaces">) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, []);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu"
        className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors duration-200 hover:bg-paper-2">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-ink text-[12px] font-semibold text-surface">{ws.name.slice(0, 1).toUpperCase()}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[13.5px] font-medium text-ink">{ws.name}</span>
          <span className="truncate text-[11.5px] text-muted">{ws.plan} plan · {ws.role}</span>
        </span>
        <CaretUpDown size={14} className="shrink-0 text-faint" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="menu" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }} transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-0 right-0 top-full z-40 mt-1 flex flex-col gap-0.5 rounded-xl border border-line bg-surface p-1 shadow-float">
            {workspaces.map((w) => (
              <button key={w.slug} role="menuitem" type="button" onClick={() => { setOpen(false); window.location.assign(`/api/v1/workspaces/select?slug=${w.slug}&next=/app`); }}
                className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-paper-2">
                <span className="flex size-5 items-center justify-center rounded bg-paper-2 text-[10px] font-semibold">{w.name.slice(0, 1)}</span>
                <span className="flex-1 truncate">{w.name}</span>
                <span className="caption">{w.role}</span>
                {w.slug === ws.slug && <Check size={14} className="text-spruce" />}
              </button>
            ))}
            <div className="my-1 border-t border-line" />
            <button role="menuitem" type="button" onClick={() => { setOpen(false); setCreating(true); }}
              className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] text-ink-2 hover:bg-paper-2"><Plus size={14} />New workspace</button>
          </motion.div>
        )}
      </AnimatePresence>
      <Dialog open={creating} onClose={() => setCreating(false)} title="New workspace" description="A separate tenant with its own ventures, credits and members. Starts on the Starter plan."
        footer={<><Button variant="ghost" onClick={() => setCreating(false)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!name.trim()} onClick={async () => { setBusy(true); try { const r = await api<{ redirect: string }>("/api/v1/workspaces", { body: { name } }); window.location.assign(r.redirect); setCreating(false); } finally { setBusy(false); } }}>Create workspace</Button></>}>
        <Field label="Workspace name"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Harbour Street Bakery" /></Field>
      </Dialog>
    </div>
  );
}

function Footer({ user, base, credits }: { user: Props["user"]; base: string; credits: number }) {
  return (
    <div className="flex flex-col gap-2">
      <Link href={`${base}/billing`} data-tour="credits" className="flex items-center justify-between rounded-lg border border-line bg-surface px-2.5 py-2 text-[12.5px] transition-colors hover:border-line-strong">
        <span className="text-muted">Credits available</span><Credits value={credits} className="text-ink" />
      </Link>
      <div className="flex items-center gap-2 rounded-lg px-1.5 py-1">
        <Avatar name={user.name} size={28} />
        <Link href={`${base}/profile`} className="flex min-w-0 flex-1 flex-col hover:underline-offset-2">
          <span className="truncate text-[13px] font-medium text-ink">{user.name}</span>
          <span className="truncate text-[11.5px] text-muted">{user.email}</span>
        </Link>
        <button type="button" title="Sign out" aria-label="Sign out" onClick={async () => { const r = await api<{ redirect: string }>("/api/v1/auth/signout", { method: "POST" }); window.location.assign(r.redirect); }}
          className="rounded-md p-1.5 text-muted hover:bg-paper-2 hover:text-ink"><SignOut size={16} /></button>
      </div>
    </div>
  );
}

export function Sidebar(props: Props) {
  const base = `/app`;
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col gap-5 border-r border-line bg-paper px-3 py-4 lg:flex">
        <div className="flex items-center justify-between px-1.5"><Logo />{props.stage !== "production" && <Badge tone="ember">{props.stage === "staging" ? "Staging" : "Local"}</Badge>}</div>
        <WorkspaceSwitcher ws={props.ws} workspaces={props.workspaces} />
        <div className="flex-1 overflow-y-auto"><NavLinks base={base} counts={props.counts} /></div>
        <Footer user={props.user} base={base} credits={props.credits} />
      </aside>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-paper/90 px-4 backdrop-blur-sm lg:hidden">
        <Link href={base}><Logo /></Link>
        <div className="flex items-center gap-2">
          {props.stage !== "production" && <Badge tone="ember">{props.stage === "staging" ? "Staging" : "Local"}</Badge>}
          <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open} data-tour="mobile-menu" className="rounded-md p-2 text-ink hover:bg-paper-2"><List size={20} /></button>
        </div>
      </header>
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 flex flex-col bg-paper/95 px-4 pb-6 pt-3 backdrop-blur-md lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} transition={{ duration: 0.2 }}>
            <div className="flex h-11 items-center justify-between"><Logo /><button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="rounded-md p-2 hover:bg-paper-2"><X size={20} /></button></div>
            <motion.div className="mt-3 flex flex-1 flex-col gap-5 overflow-y-auto" initial={reduce ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
              <WorkspaceSwitcher ws={props.ws} workspaces={props.workspaces} />
              <NavLinks base={base} counts={props.counts} onNavigate={() => setOpen(false)} />
            </motion.div>
            <Footer user={props.user} base={base} credits={props.credits} />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export { UserCircle };
