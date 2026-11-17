/**
 * Aitherly component library (server-safe primitives). Interactive pieces live in
 * ./client.tsx. All values resolve to the tokens in app/globals.css.
 */
import Link from "next/link";
import type { ComponentProps, ComponentType, ReactNode } from "react";
import {
  CheckCircle, SealCheck, Sparkle, Equals, UsersThree, Question, CircleNotch, ArrowRight, MagnifyingGlass,
} from "@/components/icons";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ── Buttons ────────────────────────────────────────────────────────────────────
export type ButtonVariant = "primary" | "accent" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md", extra?: string) {
  return cx(
    "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium select-none",
    "transition-[background-color,border-color,color,transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
    "active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
    size === "sm" ? "h-8 px-2.5 text-[13px]" : "h-9 px-3 text-sm",
    variant === "primary" && "bg-ink text-surface hover:bg-ink-2",
    variant === "accent" && "bg-spruce text-surface hover:bg-spruce-strong",
    variant === "secondary" && "border border-line-strong bg-surface text-ink hover:border-faint hover:bg-surface-2",
    variant === "ghost" && "text-ink-2 hover:bg-paper-2 hover:text-ink",
    variant === "danger" && "border border-line-strong bg-surface text-danger hover:border-danger/40 hover:bg-danger-soft",
    extra,
  );
}

export function ButtonLink({ href, variant, size, className, children, ...rest }: { href: string; variant?: ButtonVariant; size?: ButtonSize; className?: string; children: ReactNode } & Omit<ComponentProps<typeof Link>, "href" | "className">) {
  return <Link href={href} className={buttonClass(variant, size, className)} {...rest}>{children}</Link>;
}

// ── Layout ─────────────────────────────────────────────────────────────────────
export type Crumb = { label: string; href?: string };
/**
 * Every signed-in page opens the same way: where you are (breadcrumb), what this is (title), one sentence on what it
 * does, then the primary action on the right. Supporting content follows in the page body.
 */
export function PageHeader({ eyebrow, crumbs, icon: Icon, title, description, actions, children }: {
  eyebrow?: ReactNode; crumbs?: Crumb[]; icon?: ComponentType<{ className?: string; "aria-hidden"?: boolean }>; title: ReactNode; description?: ReactNode; actions?: ReactNode; children?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 pb-6 animate-enter" data-testid="page-header">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          {crumbs?.length ? (
            <nav aria-label="Breadcrumb" className="eyebrow">
              <ol className="flex flex-wrap items-center gap-1.5">
                {crumbs.map((c, i) => (
                  <li key={c.label + i} className="flex items-center gap-1.5">
                    {i > 0 && <span aria-hidden="true" className="text-faint">/</span>}
                    {c.href ? <Link href={c.href} className="hover:text-ink">{c.label}</Link> : <span aria-current={i === crumbs.length - 1 ? "page" : undefined}>{c.label}</span>}
                  </li>
                ))}
              </ol>
            </nav>
          ) : eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
          <div className="flex min-w-0 items-center gap-2.5">
            {Icon && <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-spruce/12 text-spruce"><Icon aria-hidden className="size-[18px] stroke-[1.75]" /></span>}
            <h1 className="heading-page min-w-0">{title}</h1>
          </div>
          {description && <p className="max-w-[680px] text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

/**
 * Progressive disclosure for genuinely secondary content (methodology, sources, metadata, history). The summary says
 * what is inside so nobody has to open it to find out. Never use it for warnings, amounts, consequences or next steps.
 */
export function Disclosure({ title, summary, defaultOpen, children, className }: { title: ReactNode; summary?: ReactNode; defaultOpen?: boolean; children: ReactNode; className?: string }) {
  return (
    <details open={defaultOpen} className={cx("group/disc rounded-xl border border-line bg-surface", className)} data-testid="disclosure">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-spruce/50 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-medium text-ink">{title}</span>
          {summary && <span className="caption">{summary}</span>}
        </span>
        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5 shrink-0 text-faint transition-transform duration-200 group-open/disc:rotate-180"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </summary>
      <div className="border-t border-line px-4 py-3 text-[13.5px] text-ink-2">{children}</div>
    </details>
  );
}

export function Section({ title, description, actions, children, className }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("flex flex-col gap-3", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            {title && <h2 className="heading-section">{title}</h2>}
            {description && <p className="text-[13px] text-muted">{description}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Card({ children, className, ...rest }: { children: ReactNode; className?: string } & ComponentProps<"div">) {
  return <div className={cx("card", className)} {...rest}>{children}</div>;
}

export function CardHeader({ title, meta, actions }: { title: ReactNode; meta?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="title-card truncate">{title}</div>
        {meta && <div className="caption">{meta}</div>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
    </div>
  );
}

export function KeyValue({ label, value, hint, mono }: { label: ReactNode; value: ReactNode; hint?: ReactNode; mono?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="caption">{label}</div>
      <div className={cx("text-xl font-semibold tracking-tight text-ink", mono && "mono")}>{value}</div>
      {hint && <div className="caption">{hint}</div>}
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <hr className={cx("border-0 border-t border-line", className)} />;
}

// ── Badges and status ──────────────────────────────────────────────────────────
export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "spruce" | "ember" | "amber" | "slate" | "danger" | "ink"; className?: string }) {
  const tones: Record<string, string> = {
    neutral: "bg-paper-2 text-ink-2", spruce: "bg-spruce-soft text-spruce-ink", ember: "bg-ember-soft text-ember",
    amber: "bg-amber-soft text-amber", slate: "bg-slate-soft text-slate", danger: "bg-danger-soft text-danger", ink: "bg-ink text-surface",
  };
  return <span className={cx("inline-flex h-5 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium leading-none", tones[tone], className)}>{children}</span>;
}

export type ProvenanceKind = "verified" | "assumption" | "simulated" | "ai_generated" | "calculated" | "web_researched" | "tool_result";
const PROV: Record<ProvenanceKind, { label: string; cls: string; icon: ReactNode; title: string }> = {
  verified: { label: "Verified", cls: "bg-spruce-soft text-spruce-ink border-transparent", icon: <SealCheck size={12} weight="fill" />, title: "Backed by evidence you recorded" },
  assumption: { label: "Assumption", cls: "bg-amber-soft text-amber border-dashed border-amber/50", icon: <Question size={12} weight="bold" />, title: "Your belief, not yet tested" },
  simulated: { label: "Simulated", cls: "hatch bg-slate-soft text-slate border-transparent", icon: <UsersThree size={12} weight="bold" />, title: "Simulated buyer opinion, not real customer evidence" },
  ai_generated: { label: "AI generated", cls: "bg-graphite-soft text-graphite border-dotted border-graphite/40", icon: <Sparkle size={12} weight="fill" />, title: "Drafted by a model (mock provider in this build). Review before relying on it" },
  calculated: { label: "Calculated", cls: "bg-surface text-ink border-line-strong", icon: <Equals size={12} weight="bold" />, title: "Computed deterministically from your inputs" },
  web_researched: { label: "Web researched", cls: "bg-spruce-soft text-spruce-ink border-transparent", icon: <MagnifyingGlass size={12} />, title: "Grounded in retrieved public web sources; check the linked sources and dates" },
  tool_result: { label: "Tool result", cls: "bg-surface text-ink-2 border-line", icon: <MagnifyingGlass size={12} />, title: "Status or metadata returned by a research tool; no source-backed claim is implied" },
};

/** The provenance mark: every claim in Aitherly says where it came from. */
export function Provenance({ kind, className }: { kind: ProvenanceKind; className?: string }) {
  const p = PROV[kind];
  return (
    <span title={p.title} className={cx("inline-flex h-5 shrink-0 items-center gap-1 rounded-md border px-1.5 text-[11px] font-medium leading-none", p.cls, className)}>
      {p.icon}{p.label}
    </span>
  );
}

const STATUS: Record<string, { label: string; dot: string; text: string; live?: boolean }> = {
  queued: { label: "Queued", dot: "bg-faint", text: "text-ink-2" },
  running: { label: "Running", dot: "bg-spruce", text: "text-spruce-ink", live: true },
  waiting_input: { label: "Needs your reply", dot: "bg-amber", text: "text-amber", live: true },
  waiting_approval: { label: "Awaiting approval", dot: "bg-ember", text: "text-ember", live: true },
  succeeded: { label: "Succeeded", dot: "bg-spruce", text: "text-spruce-ink" },
  failed: { label: "Failed", dot: "bg-danger", text: "text-danger" },
  cancelled: { label: "Stopped", dot: "bg-faint", text: "text-muted" },
};

export function StatusPill({ status, className }: { status: string; className?: string }) {
  const s = STATUS[status] ?? STATUS.queued;
  return (
    <span className={cx("inline-flex h-6 items-center gap-1.5 rounded-full border border-line bg-surface px-2 text-[12px] font-medium", s.text, className)}>
      <span className={cx("size-1.5 rounded-full", s.dot, s.live && "live-dot")} />{s.label}
    </span>
  );
}
export const statusLabel = (s: string) => STATUS[s]?.label ?? s;

export function Credits({ value, className }: { value: number; className?: string }) {
  return <span className={cx("mono", className)}>{value.toLocaleString("en-US")}<span className="ml-0.5 text-muted">cr</span></span>;
}

export function Meter({ value, max, tone = "spruce", label }: { value: number; max: number; tone?: "spruce" | "ember" | "ink"; label?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-paper-2" role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={label}>
      <div className={cx("h-full origin-left rounded-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]", tone === "spruce" ? "bg-spruce" : tone === "ember" ? "bg-ember" : "bg-ink")} style={{ transform: `scaleX(${pct})` }} />
    </div>
  );
}

// ── States ─────────────────────────────────────────────────────────────────────
export function EmptyState({ icon, title, description, action, compact }: { icon?: ReactNode; title: ReactNode; description?: ReactNode; action?: ReactNode; compact?: boolean }) {
  return (
    <div className={cx("flex flex-col items-start gap-3 rounded-xl border border-dashed border-line-strong bg-surface-2", compact ? "p-4" : "p-6")}>
      {icon && <div className="flex size-9 items-center justify-center rounded-lg bg-paper-2 text-ink-2">{icon}</div>}
      <div className="flex flex-col gap-1">
        <div className="title-card">{title}</div>
        {description && <p className="max-w-[520px] text-[13px] text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("skeleton", className)} aria-hidden="true" />;
}

export function Spinner({ size = 14 }: { size?: number }) {
  return <CircleNotch size={size} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />;
}

export function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  const initials = name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-spruce-soft font-semibold text-spruce-ink" style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }} aria-hidden="true">
      {initials}
    </span>
  );
}

export function Logo({ size = 22, withWord = true, className }: { size?: number; withWord?: boolean; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2", className)}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeWidth="1.5" />
        <path d="M3.5 13.25h17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M12 2.75c2.3 2.6 3.4 5.6 3.5 10.5" stroke="var(--spruce)" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="15.5" cy="13.25" r="1.75" fill="var(--spruce)" />
      </svg>
      {withWord && <span className={cx("font-semibold tracking-[-0.02em]", size >= 24 ? "text-lg" : "text-[15px]")}>aitherly</span>}
    </span>
  );
}

export function NextStep({ href, title, description }: { href: string; title: string; description: string }) {
  return (
    <Link href={href} className="group flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 transition-colors duration-200 hover:border-line-strong hover:bg-surface-2">
      <div className="flex min-w-0 flex-col">
        <span className="text-sm font-medium text-ink">{title}</span>
        <span className="truncate text-[13px] text-muted">{description}</span>
      </div>
      <ArrowRight size={16} className="shrink-0 text-faint transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-ink" />
    </Link>
  );
}

export function CheckLine({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-sm text-ink-2">
      <CheckCircle size={16} weight={ok ? "fill" : "regular"} className={cx("mt-0.5 shrink-0", ok ? "text-spruce" : "text-danger")} />
      <span>{children}</span>
    </li>
  );
}

export function timeAgo(d: string | Date) {
  const t = typeof d === "string" ? new Date(d) : d;
  const s = Math.round((Date.now() - t.getTime()) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.round(s / 86400)} d ago`;
  return t.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
