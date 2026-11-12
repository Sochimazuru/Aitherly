"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PageHeader, cx } from "@/components/ui";

const TABS = [
  { href: "/app/growth", label: "Overview", match: /\/growth$/ },
  { href: "/app/growth/sites", label: "Landing pages", match: /\/growth\/(sites|pages)/ },
  { href: "/app/growth/waitlist", label: "Waitlist", match: /\/growth\/waitlist/ },
  { href: "/app/growth/outreach", label: "Outreach", match: /\/growth\/outreach/ },
];

export function GrowthTabs() {
  const path = usePathname();
  const editing = /\/growth\/pages\//.test(path); // the page editor has its own header
  return (
    <>
    {!editing && <PageHeader eyebrow="Module" title="Growth" description="Find your first customers with a landing page, an opt-in waitlist and outreach you send yourself." />}
    <nav aria-label="Growth" className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
      {TABS.map((t) => {
        const on = t.match.test(path);
        return (
          <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined}
            className={cx("relative shrink-0 px-3 pb-2.5 pt-1 text-[13.5px] font-medium transition-colors", on ? "text-ink" : "text-muted hover:text-ink")}>
            {t.label}{on && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-ink" />}
          </Link>
        );
      })}
    </nav>
    </>
  );
}
