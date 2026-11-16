/**
 * Admin console building blocks, adapted from Efferd dashboard-2: hairline grids of flat cards,
 * tabular numbers, a delta against the previous period. Values that are not tracked render as
 * "Not tracked", never as a zero.
 */
import Link from "next/link";
import type * as React from "react";
import { InboxIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Delta, DeltaIcon, DeltaValue } from "./delta";

// ── Formatting
export const fmt = {
  int: (n: number | string | null | undefined) => (n == null ? "–" : new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Number(n))),
  usdCents: (c: number | string | null | undefined) => (c == null ? "–" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: Number(c) % 100 ? 2 : 0 }).format(Number(c) / 100)),
  usdMicros: (m: number | string | null | undefined, digits = 2) => (m == null ? "–" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: Math.max(digits, 4) }).format(Number(m) / 1e6)),
  minor: (amount: number | string, currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD", maximumFractionDigits: 2 }).format(Number(amount) / 100),
  pct: (num: number, den: number, digits = 1) => (den > 0 ? `${((num / den) * 100).toFixed(digits)}%` : "–"),
  ms: (ms: number | string | null | undefined) => (ms == null ? "–" : Number(ms) >= 60000 ? `${(Number(ms) / 60000).toFixed(1)} min` : Number(ms) >= 1000 ? `${(Number(ms) / 1000).toFixed(1)} s` : `${Math.round(Number(ms))} ms`),
  date: (d: string | Date | null | undefined) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "–"),
  dateTime: (d: string | Date | null | undefined) => (d ? new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "–"),
};

/** Percentage change versus the previous period; null when there is no base to compare with. */
export function change(cur: number, prev: number): number | null {
  if (!prev) return null;
  return Math.round(((cur - prev) / prev) * 1000) / 10;
}

// ── Layout
export function PageTitle({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Efferd's hairline grid: cards separated by 1px borders. */
export function Grid({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-4", className)}>{children}</div>;
}

export function Panel({ title, description, action, className, children, flush }: { title?: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; className?: string; children: React.ReactNode; flush?: boolean }) {
  return (
    <Card className={cn("gap-0 rounded-none border-0 bg-background py-0 shadow-none ring-0", className)}>
      {(title || description || action) && (
        <CardHeader className="flex flex-row items-start justify-between gap-3 border-b px-4 py-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            {title && <CardTitle className="text-sm font-semibold">{title}</CardTitle>}
            {description && <CardDescription className="text-xs">{description}</CardDescription>}
          </div>
          {action}
        </CardHeader>
      )}
      <CardContent className={cn(flush ? "p-0" : "p-4")}>{children}</CardContent>
    </Card>
  );
}

export function Stat({ label, value, delta, hint, tone, unavailable }: { label: string; value: React.ReactNode; delta?: number | null; hint?: React.ReactNode; tone?: "warn"; unavailable?: string }) {
  return (
    <Card className="gap-0 rounded-none border-0 bg-background py-0 shadow-none ring-0">
      <CardHeader className="px-4 pt-4 pb-1"><CardTitle className="text-xs font-normal tracking-wide text-muted-foreground">{label}</CardTitle></CardHeader>
      <CardContent className="px-4">
        {unavailable ? <p className="text-sm text-muted-foreground" title={unavailable}>Not tracked</p>
          : <p className={cn("text-2xl font-semibold tabular-nums", tone === "warn" && "text-ember")}>{value}</p>}
      </CardContent>
      <CardFooter className="min-h-8 gap-1.5 px-4 pt-1 pb-4 text-xs">
        {delta != null && <Delta value={delta}><DeltaIcon /><DeltaValue /></Delta>}
        {delta != null && <span className="text-muted-foreground">vs previous period</span>}
        {delta == null && (hint || unavailable) && <span className="truncate text-muted-foreground">{unavailable ?? hint}</span>}
      </CardFooter>
    </Card>
  );
}

export function NoData({ title = "Nothing yet", children }: { title?: string; children?: React.ReactNode }) {
  return (
    <Empty className="border-0 py-10">
      <EmptyHeader>
        <EmptyMedia variant="icon"><InboxIcon /></EmptyMedia>
        <EmptyTitle className="text-sm">{title}</EmptyTitle>
        {children && <EmptyDescription className="text-xs">{children}</EmptyDescription>}
      </EmptyHeader>
    </Empty>
  );
}

export interface Column<T> { key: string; label: string; align?: "right"; className?: string; render: (row: T) => React.ReactNode }
export function DataTable<T>({ rows, columns, empty, rowKey, minWidth = 720 }: { rows: T[]; columns: Column<T>[]; empty?: React.ReactNode; rowKey: (r: T, i: number) => string; minWidth?: number }) {
  if (!rows.length) return <NoData>{empty ?? "No records match these filters."}</NoData>;
  return (
    <div className="overflow-x-auto">
      <Table style={{ minWidth }} className="text-[13px]">
        <TableHeader><TableRow className="hover:bg-transparent">{columns.map((c) => <TableHead key={c.key} className={cn("h-9 px-4 text-xs font-medium text-muted-foreground", c.align === "right" && "text-right", c.className)}>{c.label}</TableHead>)}</TableRow></TableHeader>
        <TableBody>
          {rows.map((r, i) => (
            <TableRow key={rowKey(r, i)}>{columns.map((c) => <TableCell key={c.key} className={cn("px-4 py-2.5", c.align === "right" && "text-right tabular-nums", c.className)}>{c.render(r)}</TableCell>)}</TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Simple key/value list for breakdowns. */
export function Breakdown({ items, empty, format = fmt.int }: { items: [string, number][]; empty?: string; format?: (n: number) => string }) {
  const max = Math.max(1, ...items.map(([, v]) => v));
  if (!items.length) return <NoData>{empty ?? "No data in this period."}</NoData>;
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map(([k, v]) => (
        <li key={k} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3 text-[13px]"><span className="truncate text-foreground/85">{k}</span><span className="tabular-nums text-muted-foreground">{format(v)}</span></div>
          <span className="h-1 rounded-full bg-secondary"><span className="block h-1 rounded-full bg-spruce/70" style={{ width: `${(v / max) * 100}%` }} /></span>
        </li>
      ))}
    </ul>
  );
}

export function StatusPill({ status }: { status: string | null | undefined }) {
  const s = (status ?? "unknown").toLowerCase();
  const tone = ["success", "succeeded", "active", "processed", "sent", "done", "approved", "ok", "healthy", "connected", "live"].includes(s) ? "bg-spruce/12 text-spruce"
    : ["failed", "abandoned", "past_due", "cancelled", "suspended", "rejected", "error", "denied", "down"].includes(s) ? "bg-ember/12 text-ember"
    : "bg-secondary text-muted-foreground";
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium capitalize", tone)}>{s.replace(/_/g, " ")}</span>;
}

export function Pager({ page, total, size, href }: { page: number; total: number; size: number; href: (p: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return <p className="px-4 py-3 text-xs text-muted-foreground">{fmt.int(total)} {total === 1 ? "record" : "records"}</p>;
  return (
    <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground">
      <span>{fmt.int(total)} records · page {page} of {pages}</span>
      <div className="flex gap-2">
        {page > 1 ? <Link className="rounded-md border px-2.5 py-1 hover:bg-secondary" href={href(page - 1)}>Previous</Link> : <span className="rounded-md border px-2.5 py-1 opacity-40">Previous</span>}
        {page < pages ? <Link className="rounded-md border px-2.5 py-1 hover:bg-secondary" href={href(page + 1)}>Next</Link> : <span className="rounded-md border px-2.5 py-1 opacity-40">Next</span>}
      </div>
    </div>
  );
}

/** Builds a URL that keeps the current filters and changes some. */
export function withParams(base: string, sp: Record<string, string | string[] | undefined>, changes: Record<string, string | number | null>) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) { const x = Array.isArray(v) ? v[0] : v; if (x != null && x !== "") u.set(k, x); }
  for (const [k, v] of Object.entries(changes)) { if (v == null || v === "") u.delete(k); else u.set(k, String(v)); }
  const q = u.toString();
  return q ? `${base}?${q}` : base;
}

export function Note({ children }: { children: React.ReactNode }) {
  return <p className="text-xs leading-relaxed text-muted-foreground">{children}</p>;
}
