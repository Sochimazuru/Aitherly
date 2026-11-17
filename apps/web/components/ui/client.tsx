"use client";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X, CheckCircle, WarningCircle, Info } from "@phosphor-icons/react";
import { SendIcon } from "lucide-react";
import { buttonClass, cx, Spinner, type ButtonSize, type ButtonVariant } from "./index";

/**
 * `celebrate` (primary/accent "start the work" actions only, never destructive or neutral ones): on hover or keyboard
 * focus the label swaps to a short progress phrase and the paper plane flies off, loops back and repeats
 * (globals.css `[data-plane-cta]`). Both labels share one grid cell, so the button never changes size. The swap is
 * aria-hidden (the accessible name stays the real action); loading and disabled states show no motion;
 * prefers-reduced-motion keeps the label swap and drops the flight; touch devices see the normal label.
 */
export function Button({ variant, size, loading, className, children, disabled, celebrate, ...rest }: { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean; celebrate?: string | boolean } & ComponentProps<"button">) {
  const inactive = disabled || loading;
  if (celebrate && (variant === "primary" || variant === "accent")) {
    const phrase = typeof celebrate === "string" ? celebrate : "Let's make it happen!";
    return (
      <button className={buttonClass(variant, size, cx("group/plane", className))} disabled={inactive} aria-busy={loading || undefined} data-plane-cta={inactive ? undefined : ""} {...rest}>
        <span className="grid items-center [grid-template-areas:'stack']">
          <span className={cx("inline-flex items-center justify-center gap-1.5 [grid-area:stack] transition-[opacity,transform] duration-300 ease-out",
            !inactive && "[@media(hover:hover)]:group-hover/plane:-translate-y-1.5 [@media(hover:hover)]:group-hover/plane:opacity-0 group-focus-visible/plane:-translate-y-1.5 group-focus-visible/plane:opacity-0")}>{children}</span>
          <span aria-hidden="true" className={cx("inline-flex items-center justify-center [grid-area:stack] translate-y-1.5 opacity-0 transition-[opacity,transform] duration-300 ease-out",
            !inactive && "[@media(hover:hover)]:group-hover/plane:translate-y-0 [@media(hover:hover)]:group-hover/plane:opacity-100 group-focus-visible/plane:translate-y-0 group-focus-visible/plane:opacity-100")}>{phrase}</span>
        </span>
        <span className="relative inline-flex size-4 shrink-0 items-center justify-center" data-testid="plane-slot">
          {loading ? <Spinner /> : <SendIcon aria-hidden="true" className="plane-icon size-4" />}
        </span>
      </button>
    );
  }
  return (
    <button className={buttonClass(variant, size, className)} disabled={inactive} aria-busy={loading || undefined} {...rest}>
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, children, className }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <label className={cx("flex flex-col gap-1.5", className)}>
      <span className="text-[13px] font-medium text-ink">{label}</span>
      {children}
      {error ? <span className="text-[12px] text-danger" role="alert">{error}</span> : hint ? <span className="caption">{hint}</span> : null}
    </label>
  );
}

const inputCls = "w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-faint transition-[border-color,box-shadow] duration-200 hover:border-faint focus:border-spruce focus:outline-none focus:ring-2 focus:ring-spruce/20 disabled:bg-paper-2 disabled:text-muted";
export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cx(inputCls, "h-9", className)} {...rest} />;
}
export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea className={cx(inputCls, "min-h-[84px] py-2 leading-5", className)} {...rest} />;
}
export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return <select className={cx(inputCls, "h-9 appearance-none bg-[length:12px] bg-[right_10px_center] bg-no-repeat pr-8", className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2374716a' stroke-width='2.5'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }} {...rest}>{children}</select>;
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-line bg-paper-2 p-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cx("h-7 rounded-md px-2.5 text-[13px] font-medium transition-colors duration-200", value === o.value ? "bg-surface text-ink shadow-[0_1px_2px_rgb(0_0_0/0.5)]" : "text-muted hover:text-ink")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={cx("relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200 disabled:opacity-50", checked ? "bg-spruce" : "bg-line-strong")}>
      <span className={cx("absolute left-0.5 top-0.5 size-4 rounded-full bg-surface shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]", checked && "translate-x-4")} />
    </button>
  );
}

// ── Dialog ─────────────────────────────────────────────────────────────────────
export function Dialog({ open, onClose, title, description, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const reduce = useReducedMotion();
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  // Callers pass inline closures; keep the latest in a ref so the open/close effect runs once per
  // opening. (Depending on onClose re-ran the effect on every keystroke: its cleanup moved focus back
  // to the trigger and the timer refocused the first field, so typing lost focus.)
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); closeRef.current(); return; }
      if (e.key !== "Tab" || !panel.current) return;
      // Keep keyboard focus inside the dialog.
      const items = [...panel.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    const body = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => {
      const root = panel.current;
      if (!root || root.contains(document.activeElement)) return;
      (root.querySelector<HTMLElement>("[data-autofocus],input:not([type=hidden]):not([disabled]),textarea:not([disabled]),select:not([disabled])") ?? root).focus();
    }, 30);
    return () => { clearTimeout(t); document.removeEventListener("keydown", onKey); document.body.style.overflow = body; prev?.focus?.(); };
  }, [open]);
  // Portal to <body>: a transformed ancestor (the route transition wrapper) would otherwise become the
  // containing block for position:fixed, centring the dialog in the page instead of the viewport.
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        // Above the app header, sidebar and drawers (z-50); below toasts (z-60) and the product tour (z-70).
        <div className="fixed inset-0 z-[55] flex items-end justify-center p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby={id}>
          <motion.div className="absolute inset-0 bg-black/70 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={() => closeRef.current()} />
          <motion.div ref={panel} tabIndex={-1} data-testid="dialog-panel"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.15, ease: [0.7, 0, 0.84, 0] } }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className={cx("relative flex max-h-[calc(100dvh-1rem)] w-full flex-col overflow-hidden rounded-t-2xl border border-line bg-surface shadow-float outline-none sm:max-h-[calc(100dvh-3rem)] sm:rounded-2xl", wide ? "sm:max-w-2xl" : "sm:max-w-lg")}>
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-4">
              <div className="flex min-w-0 flex-col gap-0.5">
                <h2 id={id} className="text-base font-semibold">{title}</h2>
                {description && <p className="text-[13px] text-muted">{description}</p>}
              </div>
              <button type="button" onClick={() => closeRef.current()} className="-mr-1 shrink-0 rounded-md p-1 text-muted hover:bg-paper-2 hover:text-ink" aria-label="Close"><X size={16} /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4" data-testid="dialog-body">{children}</div>
            {footer && <div className="flex shrink-0 justify-end gap-2 border-t border-line bg-surface-2 px-5 py-3">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

// ── Toasts ─────────────────────────────────────────────────────────────────────
type Toast = { id: number; tone: "success" | "error" | "info"; text: string };
const ToastCtx = createContext<(t: Omit<Toast, "id">) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    // The same message already on screen is not repeated.
    setToasts((x) => (x.some((y) => y.text === t.text && y.tone === t.tone) ? x : [...x.slice(-3), { ...t, id }]));
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), t.tone === "error" ? 7000 : 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(380px,calc(100vw-32px))] flex-col gap-2" aria-live="polite">
        <AnimatePresence mode="popLayout">
          {toasts.map((t) => (
            <motion.div key={t.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 24, transition: { duration: 0.15 } }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto flex items-start gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-3 text-sm shadow-float" role={t.tone === "error" ? "alert" : "status"}>
              {t.tone === "success" ? <CheckCircle size={18} weight="fill" className="mt-px shrink-0 text-spruce" /> : t.tone === "error" ? <WarningCircle size={18} weight="fill" className="mt-px shrink-0 text-danger" /> : <Info size={18} weight="fill" className="mt-px shrink-0 text-slate" />}
              <span className="text-ink-2">{t.text}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

/** Small helper for one-off async actions with loading state and error toasts. */
export function useAction<A extends unknown[], R>(fn: (...a: A) => Promise<R>, opts: { success?: string | ((r: R) => string); onDone?: (r: R) => void; onError?: (e: Error) => void } = {}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (...a: A) => {
    setBusy(true);
    try {
      const r = await fn(...a);
      if (opts.success) toast({ tone: "success", text: typeof opts.success === "function" ? opts.success(r) : opts.success });
      opts.onDone?.(r);
      return r;
    } catch (e) {
      toast({ tone: "error", text: (e as Error).message || "Something went wrong" });
      opts.onError?.(e as Error);
      return undefined;
    } finally {
      setBusy(false);
    }
  }, [fn, opts, toast]);
  return [run, busy] as const;
}
