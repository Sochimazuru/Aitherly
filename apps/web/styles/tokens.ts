/**
 * Aitherly design tokens: a typed mirror of the CSS variables in app/globals.css (the source of truth).
 * Use the CSS variables / Tailwind classes in components; use these values only where CSS cannot reach
 * (the worker's PDF stylesheet, emails, canvas). Keep both in sync; docs/DESIGN-SYSTEM.md describes their use.
 */
export const color = {
  paper: "#050505", paper2: "#111111", surface: "#0a0a0a", surface2: "#141414",
  line: "#1f1f1f", lineStrong: "#2e2e2e",
  ink: "#f5f5f5", ink2: "#d4d4d8", muted: "#a1a1aa", faint: "#71717a",
  spruce: "#6fb59a", spruceStrong: "#8ccab0", spruceSoft: "#10221b", spruceInk: "#a9dcc6",
  ember: "#f08a5d", emberSoft: "#2a150c", amber: "#e2b866", amberSoft: "#251c0c",
  slate: "#9ab7dc", slateSoft: "#101a26", danger: "#f2766a", dangerSoft: "#2a100e",
} as const;
export const font = {
  sans: '"Geist", ui-sans-serif, system-ui, sans-serif',
  display: '"Silkscreen", "Geist", ui-monospace, monospace',
  mono: '"Geist Mono", ui-monospace, "SFMono-Regular", monospace',
} as const;
export const radius = { base: "0.75rem", sm: "0.5rem", lg: "1rem", pill: "9999px" } as const;
export const motion = { easeOut: "cubic-bezier(0.22, 1, 0.36, 1)", easeMove: "cubic-bezier(0.65, 0, 0.35, 1)", dur1: "160ms", dur2: "240ms", dur3: "400ms" } as const;
export const type = { body: "14px/20px", page: "28px", section: "18px" } as const;
