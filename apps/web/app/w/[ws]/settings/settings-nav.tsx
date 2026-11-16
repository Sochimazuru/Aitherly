"use client";
/** Settings section index (Efferd settings-2 pattern): icons, the section in view is highlighted, horizontal on mobile. */
import { useEffect, useState } from "react";
import { SlidersHorizontalIcon, UserIcon, BuildingIcon, UsersIcon, BellIcon, GaugeIcon, CpuIcon, ShieldIcon, LifeBuoyIcon, PlugIcon, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  general: SlidersHorizontalIcon, profile: UserIcon, workspace: BuildingIcon, team: UsersIcon, notifications: BellIcon,
  usage: GaugeIcon, ai: CpuIcon, security: ShieldIcon, help: LifeBuoyIcon, integrations: PlugIcon,
};

export function SettingsNav({ sections }: { sections: readonly (readonly [string, string])[] }) {
  const [active, setActive] = useState(sections[0]?.[0]);
  useEffect(() => {
    const els = sections.map(([id]) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (visible) setActive(visible.target.id);
    }, { rootMargin: "-10% 0px -70% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [sections]);
  return (
    <nav aria-label="Settings sections" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:sticky lg:top-6 lg:flex-col lg:self-start lg:overflow-visible lg:pb-0">
      {sections.map(([id, label]) => {
        const Icon = ICONS[id] ?? SlidersHorizontalIcon;
        const on = active === id;
        return (
          <a key={id} href={`#${id}`} aria-current={on ? "true" : undefined}
            className={cn("flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] transition-colors", on ? "bg-surface-2 text-ink ring-1 ring-line" : "text-muted hover:bg-surface-2 hover:text-ink")}>
            <Icon className={cn("size-4 shrink-0", on ? "text-spruce" : "text-faint")} />{label}
          </a>
        );
      })}
    </nav>
  );
}
