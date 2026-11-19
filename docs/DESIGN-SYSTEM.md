# Aitherly design system

Source of truth: CSS variables in `apps/web/app/globals.css`, exposed to Tailwind as `bg-surface`, `text-ink`,
`border-line`, `text-spruce` and so on. `apps/web/styles/tokens.ts` mirrors the values for places CSS cannot reach
(the worker's PDF stylesheet in `worker/pipeline/package_pdf.py`, emails). Blueprint pages use these tokens only:
no new colours or fonts.

| Group | Tokens | Use |
|---|---|---|
| Surfaces | `paper` #050505, `paper-2`, `surface` #0a0a0a, `surface-2` | Page, panels, cards |
| Lines | `line` #1f1f1f, `line-strong` | Borders, dividers |
| Text | `ink` #f5f5f5, `ink-2`, `muted` #a1a1aa, `faint` | Headings, body, secondary, captions |
| Accent | `spruce` #6fb59a (+ `-strong`, `-soft`, `-ink`) | Primary actions, active state, success |
| Status | `ember` (attention), `amber` (warning), `slate` (info), `danger` | Badges and notices only |
| Type | Geist (sans), Geist Mono (numbers, code), Silkscreen (display metrics) | 14/20 body, `heading-page`, `heading-section` |
| Shape | radius 0.75rem (cards), pill for primary CTAs | |
| Motion | `--ease-out`, `--ease-move`, 160/240/400 ms; `prefers-reduced-motion` respected | |

Components (`apps/web/components/ui`): `PageHeader` (breadcrumb, icon, title, one sentence, actions), `Section`,
`Card`, `Badge`, `Disclosure` (secondary content), `Button` (`celebrate` = the "Let's make it happen" plane CTA for
start-the-work actions), `PlaneCta` (link version), `EmptyState`, `Dialog`.
