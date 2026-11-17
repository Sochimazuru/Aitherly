"use client";
/**
 * Post-signup product tour: a spotlight on real controls (located by data-tour attributes),
 * a pointer, a popover with a step counter, Back / Next / Skip / Finish, and progress saved to
 * the account (POST /api/v1/tour) so an interrupted tour resumes where it stopped.
 * Mobile: the sidebar is hidden, so module steps point at the menu button and the popover
 * becomes a bottom sheet. Keyboard: Left/Right to move, Escape to close (resumable later).
 * Focus moves into the dialog and returns afterwards. Honours prefers-reduced-motion.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/client";

export interface TourStep { id: string; title: string; body: string; target?: string; mobileTarget?: string; cta?: { label: string; href: string } }

export const TOUR_STEPS: TourStep[] = [
  { id: "welcome", title: "Welcome to Aitherly", body: "This is your workspace for developing, designing and growing ventures. Each venture keeps its brief, numbers, research, designs and pages together, and every AI task reads that saved context, so you never start from scratch." },
  { id: "founder", target: "nav-founder", mobileTarget: "mobile-menu", title: "Founder Intelligence", body: "Validate the idea before you build: draft a market analysis, map the alternatives your customers use today, run a simulated buyer panel to find a price range, calculate break-even from your numbers, and compile a business plan you can download." },
  { id: "design", target: "nav-design", mobileTarget: "mobile-menu", title: "Design Studio", body: "Generate web or mobile screens from your venture, then select any element to rewrite it with AI or by hand. Screens keep versions and export as HTML, PNG or an Aitherly design file." },
  { id: "agents", target: "nav-agents", mobileTarget: "mobile-menu", title: "AI Agents", body: "Message an analyst, a copywriter and a planner in threads. They draft, plan and hand work to each other, and you follow every run live. Anything with outside effects waits for your approval." },
  { id: "growth", target: "nav-growth", mobileTarget: "mobile-menu", title: "Growth", body: "Publish a waitlist landing page, collect sign-ups with recorded consent and export them as CSV. Aitherly drafts outreach messages for the people you choose; you send them yourself." },
  { id: "projects", target: "nav-projects", mobileTarget: "mobile-menu", title: "Your ventures", body: "Projects lists your ventures. Open one to see its brief, assumptions, numbers, validation, strategy and plan, with every result labelled by its source." },
  { id: "credits", target: "credits", mobileTarget: "mobile-menu", title: "Credits and usage", body: "AI steps use credits: 1 for a fast step, 2 for a standard step and 4 for a deep step. A run reserves credits up front and is charged only for the work it completes. Usage and billing shows your balance, plan and a full ledger." },
  { id: "start", target: "start", title: "Let's get started", body: "Create a venture with a few sentences about your idea, then run its validation. You can replay this tour any time from Help.", cta: { label: "Create a venture", href: "/app/projects?new=1" } },
];

type Rect = { top: number; left: number; width: number; height: number };
const PAD = 6;
const find = (id?: string) => (id ? document.querySelector<HTMLElement>(`[data-tour="${id}"]`) : null);
const visible = (el: HTMLElement | null) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";

async function save(status: string, step: number) {
  try { await fetch("/api/v1/tour", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ status, step }) }); } catch { /* progress is best-effort; the tour still works */ }
}

export function ProductTour({ initialStep, autoStart }: { initialStep: number; autoStart: boolean }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const path = usePathname();
  const [pendingStart, setPendingStart] = useState(autoStart);
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(Math.min(initialStep, TOUR_STEPS.length - 1));
  const [rect, setRect] = useState<Rect | null>(null);
  const [mobile, setMobile] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const step = TOUR_STEPS[i];

  // Replay from Help or Settings: a window event starts the tour from step 1.
  useEffect(() => {
    const start = () => { returnFocus.current = document.activeElement as HTMLElement; setI(0); setOpen(true); save("in_progress", 0); };
    window.addEventListener("aitherly:tour", start);
    return () => window.removeEventListener("aitherly:tour", start);
  }, []);
  // Starts automatically for a new account once it has left the onboarding form.
  useEffect(() => {
    if (!pendingStart || path.endsWith("/onboarding")) return;
    setPendingStart(false);
    const t = setTimeout(() => { returnFocus.current = document.activeElement as HTMLElement; setOpen(true); save("in_progress", i); }, 400);
    return () => clearTimeout(t);
  }, [pendingStart, path, i]);

  const measure = useCallback(() => {
    const isMobile = window.matchMedia("(max-width: 1023px)").matches;
    setMobile(isMobile);
    const el = [find(isMobile ? step.mobileTarget ?? step.target : step.target), find(step.target)].find(visible) ?? null;
    if (!el) { setRect(null); return; }
    const r = el.getBoundingClientRect();
    setRect({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 });
  }, [step]);

  useLayoutEffect(() => {
    if (!open) return;
    const el = find(window.matchMedia("(max-width: 1023px)").matches ? step.mobileTarget ?? step.target : step.target);
    if (el && visible(el)) el.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
    measure();
    let raf = 0;
    const onChange = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); };
    window.addEventListener("resize", onChange);
    window.addEventListener("scroll", onChange, { passive: true, capture: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", onChange); window.removeEventListener("scroll", onChange, true); };
  }, [open, step, measure, reduce]);

  useEffect(() => { if (open) dialog.current?.focus(); }, [open, i]);

  /**
   * Ends the tour: unmounts every overlay at once, cancels a pending auto-start, and persists the outcome
   * BEFORE any navigation so the next page cannot read a stale "in progress" state and start it again.
   * Focus returns to where it was only when staying on the page and the element still exists.
   */
  const close = useCallback(async (status: "completed" | "skipped" | "paused", navigateTo?: string) => {
    setOpen(false);
    setPendingStart(false);
    setRect(null);
    if (status !== "paused") await save(status, status === "completed" ? TOUR_STEPS.length - 1 : i);
    if (navigateTo) { router.push(navigateTo); return; }
    const back = returnFocus.current;
    if (back && back.isConnected) back.focus?.();
  }, [i, router]);
  const go = useCallback((n: number) => { const next = Math.max(0, Math.min(TOUR_STEPS.length - 1, n)); setI(next); save("in_progress", next); }, []);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close("paused"); }
      else if (e.key === "ArrowRight" && i < TOUR_STEPS.length - 1) go(i + 1);
      else if (e.key === "ArrowLeft" && i > 0) go(i - 1);
      else if (e.key === "Tab" && dialog.current) {
        const f = dialog.current.querySelectorAll<HTMLElement>("button, a[href]");
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open, i, go, close]);

  if (!open) return null;
  const last = i === TOUR_STEPS.length - 1;
  const t = reduce ? "none" : "top 260ms cubic-bezier(.22,1,.36,1), left 260ms cubic-bezier(.22,1,.36,1), width 260ms cubic-bezier(.22,1,.36,1), height 260ms cubic-bezier(.22,1,.36,1), opacity 200ms";

  // Popover placement: right of a sidebar target, else below or above it; centred without a target; bottom sheet on mobile.
  const W = 360;
  let pop: React.CSSProperties;
  let arrow: { x: number; y: number; dir: "left" | "up" | "down" } | null = null;
  if (mobile) pop = { left: 12, right: 12, bottom: 12 };
  else if (!rect) pop = { left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: W };
  else if (rect.left + rect.width + W + 40 < window.innerWidth && rect.left < window.innerWidth / 3) {
    const top = Math.max(16, Math.min(rect.top - 8, window.innerHeight - 280));
    pop = { left: rect.left + rect.width + 22, top, width: W };
    arrow = { x: rect.left + rect.width + 4, y: rect.top + rect.height / 2 - 8, dir: "left" };
  } else {
    const below = rect.top + rect.height + 260 < window.innerHeight;
    const left = Math.max(16, Math.min(rect.left, window.innerWidth - W - 16));
    pop = below ? { left, top: rect.top + rect.height + 22, width: W } : { left, top: Math.max(16, rect.top - 22 - 240), width: W };
    arrow = below ? { x: rect.left + rect.width / 2 - 8, y: rect.top + rect.height + 4, dir: "up" } : { x: rect.left + rect.width / 2 - 8, y: rect.top - 20, dir: "down" };
  }

  return (
    <div className="fixed inset-0 z-[70]" data-testid="product-tour" data-step={step.id}>
      {/* Dimmed backdrop with a spotlight cut-out around the target (the box-shadow covers the rest of the screen). */}
      {rect
        ? <div aria-hidden="true" className="pointer-events-none fixed rounded-xl ring-2 ring-white/70" style={{ ...rect, boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.62)", transition: t }} data-testid="tour-spotlight" />
        : <div aria-hidden="true" className="fixed inset-0 bg-black/60" />}
      <div aria-hidden="true" className="fixed inset-0" onClick={() => close("paused")} />
      {arrow && (
        <span aria-hidden="true" data-testid="tour-pointer" className={reduce ? "fixed" : "fixed motion-safe:animate-[tour-nudge_1.2s_ease-in-out_infinite]"}
          style={{ left: arrow.x, top: arrow.y, transition: t, width: 16, height: 16, ["--nudge" as string]: arrow.dir === "left" ? "translateX(4px)" : arrow.dir === "up" ? "translateY(4px)" : "translateY(-4px)" }}>
          <svg viewBox="0 0 16 16" width="16" height="16" className="text-white" style={{ transform: arrow.dir === "left" ? "rotate(-90deg)" : arrow.dir === "down" ? "rotate(180deg)" : undefined }}><path d="M8 1 15 13H1z" fill="currentColor" /></svg>
        </span>
      )}
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body" tabIndex={-1}
        className="fixed flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5 text-ink shadow-float outline-none" style={{ ...pop, transition: reduce ? "none" : "top 260ms, left 260ms" }}>
        <div className="flex items-center justify-between gap-3">
          <span className="caption" aria-live="polite" data-testid="tour-counter">Step {i + 1} of {TOUR_STEPS.length}</span>
          <button type="button" onClick={() => close("skipped")} className="text-[12.5px] text-muted underline-offset-4 hover:text-ink hover:underline" data-testid="tour-skip">Skip tour</button>
        </div>
        <h2 id="tour-title" className="text-[17px] font-semibold tracking-tight">{step.title}</h2>
        <p id="tour-body" className="text-[13.5px] leading-6 text-ink-2">{step.body}</p>
        {mobile && step.mobileTarget && !find(step.target)?.getClientRects().length && <p className="caption">On a phone, open the menu at the top right to find it.</p>}
        <div className="mt-1 flex items-center justify-between gap-2">
          <div className="flex gap-1" aria-hidden="true">{TOUR_STEPS.map((s, k) => <span key={s.id} className={k === i ? "h-1.5 w-4 rounded-full bg-ink" : "h-1.5 w-1.5 rounded-full bg-line-strong"} style={{ transition: reduce ? "none" : "width 200ms" }} />)}</div>
          <div className="flex gap-2">
            {i > 0 && <Button variant="ghost" size="sm" onClick={() => go(i - 1)} data-testid="tour-back">Back</Button>}
            {last
              ? <Button variant="primary" size="sm" data-testid="tour-finish" onClick={() => { void close("completed", step.cta?.href); }}>{step.cta?.label ?? "Finish"}</Button>
              : <Button variant="primary" size="sm" onClick={() => go(i + 1)} data-testid="tour-next">Next</Button>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Starts the tour from anywhere (Help menu, Settings). */
export function replayTour() { window.dispatchEvent(new Event("aitherly:tour")); }
