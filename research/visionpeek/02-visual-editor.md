# VisionPeek — Visual editor architecture

Phase 2 · 2026-11-11 · line numbers refer to `evidence/vp_1hiir-y7ah95m.js`. UI strings come from the English catalogue embedded in the public RSC payload (`evidence/vp_i18n_en.tsv`, extracted from `/api` HTML, SHA-256 `c8b118bb…3802`).

## Editable representation

* **CONFIRMED:**
  * The canonical representation of a screen is an **HTML fragment string**: Tailwind classes plus `<i data-lucide="name">` icon placeholders.
  * The frame renders it inside `#root`. Elements are addressed by **child-index path from `#root`** (`pathOf`/`byPath`, l.990–991).
  * The serialiser (`serialize()`, l.996–1001) clones `#root`, removes `contenteditable`, and converts rendered lucide `<svg>` elements back to `<i data-lucide>`, keeping the non-lucide classes.
* **Path addresses are positional, not stable ids.** Any structural op shifts the paths of its siblings. INFERRED: the parent must re-read the selection after each op, and the frame does re-emit `vp:select` after each op (l.1014).
* **Theme:** a separate "design system" object (`colors`, `fonts.heading/body/mono`, `radius`) feeds the `@theme` block. It is not part of the HTML.

## Operations

| Operation | UI evidence (i18n key) | Mechanism | Client-only? | Credits |
|---|---|---|---|---|
| Text edit | `editor.text`, `editor.dblclickHint` | `vp:op{op:"text"}` → `el.innerText = value` (l.1005), **or** double-click → `contenteditable` → focusout → `changed()` (l.1018–1019). Enter commits, Shift+Enter inserts a newline. | **CONFIRMED** in frame | none seen |
| CSS class edit | `editor.classes`, `editor.textColor`, `editor.background`, `editor.size`, `editor.weight` | `op:"class"` → `setAttribute("class", value)` (l.1006). INFERRED: the colour, size and weight pickers compose Tailwind class strings in the unseen studio page. | **CONFIRMED** in frame | none seen |
| Icon change | `editor.icon` "Icon (Lucide name)" | `op:"icon"` → replaces the element with `<i data-lucide=value>`, keeps classes, runs `lucide.createIcons()`, then re-selects by `querySelector` on the first matching icon (l.1011). This can select a different instance of the same icon. | **CONFIRMED** | none seen |
| Delete | `common.delete`, Delete/Backspace key | `op:"delete"` → `el.remove()` (l.1007) | **CONFIRMED** | none seen |
| Duplicate | `editor.duplicate` | `op:"duplicate"` → `cloneNode(true)` placed after the element (l.1008) | **CONFIRMED** | none seen |
| Reorder | `editor.moveUp` / `moveDown` | `op:"up"/"down"` swaps with the previous or next element sibling (l.1009–1010). Moves never cross into another parent. | **CONFIRMED** | none seen |
| Undo | `editor.undo` | No undo exists in the frame. INFERRED: the parent keeps a history of `vp:changed` HTML snapshots. | parent, UNKNOWN | — |
| **AI element edit** | `editor.aiTitle`, `editor.aiApply` "Apply with AI · {n} credits", `editor.aiInstruction` = *On the "{screen}" screen, change ONLY the following element: {instruction}* | Builds a natural-language instruction and (INFERRED) sends it through the normal **design-edit** generation path. The frame's `vp:select.html` (outerHTML ≤ 1500 chars) is the likely element context. | **No:** server plus model | `edit = 2` (CONFIRMED constant; see [04](04-model-provider-credits.md)) |
| Design modification (prompt) | `studio.editPlaceholder`, `studio.suggestions.*` | Server-side generation, with progress strings `analyzingBrief → reviewingScreens → researching → planning → direction → drawing "{name}"` | **No** | `edit = 2` (INFERRED mapping) |
| New screen / first design | `studio.firstDesign`, `studio.costPerGen` "{n} credits / generation" | Server-side generation. `studio.readingReference` "Analyzing {host}: reading real colors and fonts…" shows that the **server fetches reference websites** to extract tokens. | **No** | `generate = 3` |

* **Failure handling (CONFIRMED string):** `errors.noScreens` reads *"The model did not generate a valid screen. Your credits have been refunded"*. That implies the server validates model output and refunds credits.
* **Stop handling (CONFIRMED string):** `studio.stopped` reads *"Stopped. Completed screens saved."* That implies generation is incremental and completed screens are saved one by one.

## State and persistence

* **Frame:** live DOM. Module variables hold `selected` and `editing`, and the hover and selection boxes are `data-vp-ui` overlay divs appended to `body`. Those overlays sit outside `#root`, so they are never serialised.
* **Component:** `v.current` holds the last HTML received through `vp:changed` or `setHtml`, so a reload in live mode restores it.
* **Studio page:** UNKNOWN. Which call writes edits to the server (server action, `fetch`, debounce, versioning) is not in any public chunk. Server actions seen elsewhere cover auth, profile and locale only.
* **Generation transport:** UNKNOWN. The strings `studio.connecting`, `common.connectionLost` and `team.typing` suggest a streaming connection (INFERRED). Every `getReader()` call in the public chunks is Next.js framework code.

```mermaid
flowchart LR
  subgraph Client["Browser: client-only (no credits)"]
    SEL[select / dblclick] --> OPS["vp:op text|class|icon|delete|duplicate|up|down"]
    OPS --> DOM[(frame DOM #root)]
    DOM --> SER["serialize()"]
    SER -->|vp:changed html| PARENT[studio state v.current]
    PARENT -->|save? UNKNOWN| API
  end
  subgraph Server["Server + model (credits)"]
    API[[design edit / generate endpoint UNKNOWN]] --> REF[fetch reference sites]
    API --> LLM[(Gemini default or BYOK provider)]
    LLM --> VAL{valid screen?}
    VAL -- no --> REFUND[refund credits]
    VAL -- yes --> STORE[(screens store)]
  end
  AIEDIT[AI element edit] -->|instruction + element| API
  PROMPT[Design prompt / new screen] --> API
  STORE -->|setHtml / vp:set| DOM
```

## Reusable components (for Aitherly design)

1. The in-frame editor kernel (l.983–1027): about 50 lines, dependency-free, path-addressed. It can be ported almost verbatim.
2. The srcdoc builder that turns a design-system object into a Tailwind v4 `@theme` block.
3. The AI-scoped-edit pattern: select an element, then send an instruction constrained to that element through the same generation pipeline.
