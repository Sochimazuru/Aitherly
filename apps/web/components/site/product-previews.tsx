/**
 * Product previews for the public site, composed from the app's own design language (tokens, layout, icons and
 * section names of the real dashboard, Founder Intelligence and Design Studio) for a generic workspace,
 * "Your Business". They show structure and flow, never customer data or invented results.
 */
import {
  LayoutDashboardIcon, FolderKanbanIcon, CompassIcon, PenToolIcon, BotIcon, MegaphoneIcon, StampIcon, CreditCardIcon, SettingsIcon,
  SearchCheckIcon, UsersIcon, CalculatorIcon, TargetIcon, FileTextIcon, CheckCircle2Icon, CircleIcon, ActivityIcon, ArrowRightIcon,
  SendIcon, GavelIcon, MonitorIcon, SmartphoneIcon, TypeIcon, PaletteIcon, MousePointer2Icon,
} from "lucide-react";
import { Logo } from "@/components/ui";
import { cn } from "@/lib/utils";

const Bar = ({ w, className }: { w: string; className?: string }) => <span className={cn("block h-2 rounded-full bg-white/[0.08]", className)} style={{ width: w }} />;

function Window({ children, className, title = "app.theaitherly.com" }: { children: React.ReactNode; className?: string; title?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-xl border border-white/10 bg-[#070707] shadow-[0_40px_120px_-40px_rgb(111_181_154/0.4)]", className)}>
      <div className="flex items-center gap-1.5 border-b border-white/[0.06] px-3 py-2">
        <span className="size-2 rounded-full bg-white/15" /><span className="size-2 rounded-full bg-white/15" /><span className="size-2 rounded-full bg-white/15" />
        <span className="mx-auto rounded-md bg-white/[0.04] px-3 py-0.5 text-[10px] text-white/40">{title}</span>
      </div>
      {children}
    </div>
  );
}

/** Hero: the new workspace dashboard. Desktop shows the full composition; small screens get a focused single column. */
export function DashboardPreview() {
  const nav: [typeof LayoutDashboardIcon, string, boolean?][] = [[LayoutDashboardIcon, "Overview", true], [FolderKanbanIcon, "Projects"]];
  const build: [typeof LayoutDashboardIcon, string][] = [[CompassIcon, "Founder Intelligence"], [PenToolIcon, "Design Studio"], [BotIcon, "AI Agents"], [MegaphoneIcon, "Growth"], [StampIcon, "Approvals"]];
  const steps: [typeof LayoutDashboardIcon, string, boolean][] = [[SearchCheckIcon, "Research the opportunity", true], [UsersIcon, "Understand your customers", true], [CalculatorIcon, "Shape pricing and numbers", false], [TargetIcon, "Shape your offer", false], [FileTextIcon, "Build a business plan", false]];
  return (
    <Window>
      <div className="flex text-left">
        {/* sidebar (desktop only) */}
        <aside className="hidden w-[200px] shrink-0 flex-col gap-4 border-r border-white/[0.06] p-3 lg:flex">
          <span className="px-1 text-white"><Logo size={16} /></span>
          <div className="flex items-center gap-2 rounded-lg px-1.5 py-1"><span className="flex size-6 items-center justify-center rounded bg-white text-[10px] font-semibold text-black">Y</span><span className="flex flex-col"><span className="text-[11.5px] font-medium text-white">Your Business</span><span className="text-[9.5px] text-white/40">Builder plan</span></span></div>
          <div className="flex flex-col gap-1">
            <span className="px-1.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-white/30">Workspace</span>
            {nav.map(([I, l, on]) => <span key={l} className={cn("flex items-center gap-2 rounded-md px-1.5 py-1 text-[11px]", on ? "bg-white/[0.06] text-white ring-1 ring-white/10" : "text-white/55")}><I className={cn("size-3.5", on ? "text-[#6fb59a]" : "")} />{l}</span>)}
          </div>
          <div className="flex flex-col gap-1">
            <span className="px-1.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-white/30">Build your business</span>
            {build.map(([I, l]) => <span key={l} className="flex items-center gap-2 rounded-md px-1.5 py-1 text-[11px] text-white/55"><I className="size-3.5" />{l}</span>)}
          </div>
          <div className="mt-auto flex flex-col gap-1">
            <span className="px-1.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-white/30">Account</span>
            <span className="flex items-center gap-2 rounded-md px-1.5 py-1 text-[11px] text-white/55"><CreditCardIcon className="size-3.5" />Billing and usage</span>
            <span className="flex items-center gap-2 rounded-md px-1.5 py-1 text-[11px] text-white/55"><SettingsIcon className="size-3.5" />Settings</span>
          </div>
        </aside>
        {/* main */}
        <div className="flex min-w-0 flex-1 flex-col gap-3 p-3 sm:p-4">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-white sm:text-[15px]">Good morning</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#6fb59a] px-3 py-1 text-[10.5px] font-medium text-[#04110c]">Start building<SendIcon className="size-3" /></span>
          </div>
          <div className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#0b0b0b] p-3 sm:p-4">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_90%_at_0%_0%,rgb(111_181_154/0.16),transparent)]" />
            <div className="relative grid gap-3 sm:grid-cols-[minmax(0,1fr)_170px]">
              <div className="flex flex-col gap-2.5">
                <span className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[#6fb59a]">You are building</span>
                <span className="text-[15px] font-semibold text-white sm:text-lg">Your Business</span>
                <div className="flex gap-1">{["Idea", "Validation", "Strategy", "Design", "Launch"].map((s, i) => <span key={s} className="flex flex-1 flex-col gap-1"><span className={cn("h-1 rounded-full", i < 2 ? "bg-[#6fb59a]" : "bg-white/10")} /><span className={cn("hidden text-[9px] sm:block", i === 1 ? "text-white" : "text-white/35")}>{s}</span></span>)}</div>
              </div>
              <div className="flex flex-col justify-between gap-2 rounded-lg border border-white/[0.08] bg-black/50 p-2.5">
                <span className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-white/40">Next step</span>
                <span className="text-[11.5px] font-medium text-white">Shape pricing and numbers</span>
                <span className="inline-flex items-center justify-center gap-1 rounded-full bg-[#6fb59a] py-1 text-[10px] font-medium text-[#04110c]">Continue<ArrowRightIcon className="size-3" /></span>
              </div>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <div className="rounded-xl border border-white/[0.08] bg-[#0b0b0b]">
              <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-2"><CompassIcon className="size-3.5 text-[#6fb59a]" /><span className="text-[11px] font-semibold text-white">Explore and validate</span></div>
              <ul className="flex flex-col p-1.5">{steps.map(([I, l, d]) => <li key={l} className="flex items-center gap-2 px-1.5 py-1 text-[10.5px] text-white/75"><I className="size-3 text-white/40" /><span className="flex-1 truncate">{l}</span>{d ? <CheckCircle2Icon className="size-3 text-[#6fb59a]" /> : <CircleIcon className="size-3 text-white/20" />}</li>)}</ul>
            </div>
            <div className="hidden rounded-xl border border-white/[0.08] bg-[#0b0b0b] sm:block">
              <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-2"><PenToolIcon className="size-3.5 text-[#6fb59a]" /><span className="text-[11px] font-semibold text-white">Design your product</span></div>
              <div className="grid grid-cols-2 gap-2 p-2.5">{[0, 1].map((i) => <div key={i} className="flex aspect-[4/3] flex-col gap-1 rounded-md bg-[#f6f7f5] p-1.5"><span className="h-1 w-8 rounded bg-black/70" /><span className="h-1.5 w-12 rounded bg-black/80" /><span className="h-1 w-10 rounded bg-black/25" /><span className="mt-auto h-1.5 w-6 rounded-full bg-[#2f8c69]" /></div>)}</div>
            </div>
            <div className="hidden rounded-xl border border-white/[0.08] bg-[#0b0b0b] xl:block">
              <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-2"><BotIcon className="size-3.5 text-[#6fb59a]" /><span className="text-[11px] font-semibold text-white">Manage your AI work</span></div>
              <ul className="flex flex-col gap-1.5 p-2.5">{["Research the market", "Draft the launch plan", "Prepare outreach drafts"].map((l, i) => <li key={l} className="flex items-center gap-2 text-[10.5px] text-white/75"><ActivityIcon className="size-3 text-white/40" /><span className="flex-1 truncate">{l}</span><span className={cn("rounded-full px-1.5 text-[9px]", i === 1 ? "bg-[#6fb59a]/15 text-[#a9dcc6]" : "bg-white/[0.06] text-white/50")}>{i === 1 ? "Running" : "Done"}</span></li>)}</ul>
            </div>
          </div>
        </div>
      </div>
    </Window>
  );
}

/** Founder Intelligence: the real section order of a project's workspace, with the shape of its outputs. */
export function FounderPreview() {
  const tabs = ["Overview", "Validation", "Buyer Panel", "Advisory Board", "Numbers", "Strategy", "Business Plan"];
  return (
    <Window>
      <div className="flex flex-col gap-3 p-4 text-left">
        <div className="flex flex-col gap-0.5">
          <span className="text-[10px] text-white/40">Projects / <span className="text-[#6fb59a]">Founder Intelligence</span></span>
          <span className="text-base font-semibold text-white">Your Business</span>
        </div>
        <div className="flex gap-1 overflow-hidden border-b border-white/[0.06] pb-2">{tabs.map((t, i) => <span key={t} className={cn("shrink-0 rounded-md px-2 py-1 text-[10.5px]", i === 1 ? "bg-white/[0.07] text-white" : "text-white/45")}>{t}</span>)}</div>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-2 rounded-lg border border-white/[0.08] bg-[#0b0b0b] p-3">
            <span className="flex items-center gap-2 text-[11.5px] font-semibold text-white"><SearchCheckIcon className="size-3.5 text-[#6fb59a]" />Market analysis</span>
            <Bar w="92%" /><Bar w="84%" /><Bar w="70%" />
            <span className="mt-1 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-white/35">Demand signals to collect</span>
            <Bar w="78%" /><Bar w="60%" />
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2 rounded-lg border border-white/[0.08] bg-[#0b0b0b] p-3">
              <span className="flex items-center gap-2 text-[11.5px] font-semibold text-white"><UsersIcon className="size-3.5 text-[#6fb59a]" />Customer segments</span>
              {["58%", "26%", "16%"].map((w) => <span key={w} className="h-1.5 rounded-full bg-[#6fb59a]/60" style={{ width: w }} />)}
            </div>
            <div className="flex flex-col gap-2 rounded-lg border border-white/[0.08] bg-[#0b0b0b] p-3">
              <span className="flex items-center gap-2 text-[11.5px] font-semibold text-white"><GavelIcon className="size-3.5 text-[#6fb59a]" />Advisory board</span>
              <div className="flex -space-x-1.5">{["F", "M", "O", "P"].map((x) => <span key={x} className="flex size-5 items-center justify-center rounded-full border border-black bg-white/15 text-[9px] text-white">{x}</span>)}</div>
            </div>
          </div>
        </div>
      </div>
    </Window>
  );
}

/** Design Studio: generated screens on a canvas next to the visual editor's inspector. */
export function DesignPreview() {
  return (
    <Window title="Design Studio · Your Business">
      <div className="grid gap-0 sm:grid-cols-[minmax(0,1fr)_180px]">
        <div className="relative grid grid-cols-2 gap-3 bg-[radial-gradient(circle_at_1px_1px,rgb(255_255_255/0.07)_1px,transparent_0)] bg-[length:14px_14px] p-4">
          <div className="flex flex-col gap-1.5 rounded-lg bg-[#f6f7f5] p-3 shadow-[0_20px_40px_-20px_rgb(0_0_0/0.8)] ring-2 ring-[#6fb59a]">
            <span className="flex items-center gap-1 text-[8px] font-medium text-black/50"><MonitorIcon className="size-2.5" />Landing page</span>
            <span className="text-[13px] font-semibold leading-tight text-black">Your Business, ready when you are</span>
            <span className="h-1 w-4/5 rounded bg-black/20" /><span className="h-1 w-3/5 rounded bg-black/20" />
            <span className="mt-1 inline-flex w-fit rounded-full bg-[#2f8c69] px-2 py-0.5 text-[8px] font-medium text-white">Get started</span>
            <div className="mt-1 grid grid-cols-3 gap-1">{[0, 1, 2].map((i) => <span key={i} className="h-6 rounded bg-black/[0.06]" />)}</div>
          </div>
          <div className="flex flex-col gap-1.5 rounded-lg bg-[#f6f7f5] p-3 shadow-[0_20px_40px_-20px_rgb(0_0_0/0.8)]">
            <span className="flex items-center gap-1 text-[8px] font-medium text-black/50"><SmartphoneIcon className="size-2.5" />App home</span>
            <span className="text-[11px] font-semibold text-black">Good morning</span>
            <div className="grid grid-cols-2 gap-1">{[0, 1, 2, 3].map((i) => <span key={i} className="h-7 rounded bg-black/[0.06]" />)}</div>
            <span className="h-1 w-3/4 rounded bg-black/20" /><span className="mt-auto h-4 rounded-md bg-black/80" />
          </div>
          <MousePointer2Icon className="absolute bottom-6 left-[38%] size-4 fill-white text-black" />
        </div>
        <div className="hidden flex-col gap-3 border-l border-white/[0.06] p-3 text-left sm:flex">
          <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/40">Inspect</span>
          {[[TypeIcon, "Text", "Your Business, ready…"], [PaletteIcon, "Fill", "#2F8C69"]].map(([I, l, v]) => {
            const Icon = I as typeof TypeIcon;
            return <div key={l as string} className="flex flex-col gap-1"><span className="flex items-center gap-1.5 text-[10.5px] text-white/60"><Icon className="size-3" />{l as string}</span><span className="truncate rounded-md border border-white/10 bg-black/40 px-2 py-1 text-[10.5px] text-white">{v as string}</span></div>;
          })}
          <div className="flex flex-col gap-1"><span className="text-[10.5px] text-white/60">Versions</span>{["v3 · Current", "v2", "v1"].map((v, i) => <span key={v} className={cn("rounded-md px-2 py-1 text-[10.5px]", i === 0 ? "bg-[#6fb59a]/15 text-[#a9dcc6]" : "text-white/45")}>{v}</span>)}</div>
        </div>
      </div>
    </Window>
  );
}
