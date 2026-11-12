"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";

export function Tabs({ items, exact }: { items: { href: string; label: string; badge?: string | number }[]; exact?: string }) {
  const path = usePathname();
  return (
    <nav className="-mb-px flex gap-1 overflow-x-auto border-b border-line" aria-label="Sections">
      {items.map((t) => {
        const on = t.href === exact ? path === t.href : path === t.href || path.startsWith(t.href + "/");
        return (
          <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined}
            className={cx("relative flex h-10 shrink-0 items-center gap-1.5 px-3 text-[13.5px] transition-colors duration-200", on ? "font-medium text-ink" : "text-muted hover:text-ink")}>
            {t.label}{t.badge != null && <span className="mono rounded bg-paper-2 px-1 text-[11px] text-ink-2">{t.badge}</span>}
            <span className={cx("absolute inset-x-2 -bottom-px h-0.5 origin-center rounded-full bg-ink transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]", on ? "scale-x-100" : "scale-x-0")} />
          </Link>
        );
      })}
    </nav>
  );
}
