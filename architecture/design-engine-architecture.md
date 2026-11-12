# Design engine architecture (Aitherly Design)

Status: PROPOSED, 2026-11-11. Where each capability came from is recorded in [build-versus-reuse.md](build-versus-reuse.md) (BR-D*).

## 1. Document model

| Concept | Representation |
|---|---|
| Screen version | A sanitised HTML fragment using Tailwind utility classes and `<i data-icon="name">` placeholders. Every element carries a stable `data-aid` (a short random id, unique within the screen). |
| Design system | `{ colors: Record<token, color>, fonts: {heading, body, mono}, radius, spacing?, version }`. It is compiled into a Tailwind v4 `@theme` block. |
| Screen history | `screen_version` rows form a linked list (`parent_version_id`). Each version records its source: `agent`, `op` or `restore`. |
| Editable operation | `EditOp` (api-contracts §4), addressed by `data-aid`, never by positional path. |

### Why stable ids rather than positional paths

* Positional child-index paths shift after every delete, duplicate or move, and the source works around this by re-selecting elements (research `visionpeek/02`).
* Stable ids make ops replayable on the server, which enables conflict detection and audit.

## 2. Components

```mermaid
flowchart TB
  subgraph Browser
    CANVAS[Canvas: pan/zoom, screen frames]
    INSPECT[Inspector: text, classes, colour/size/weight pickers, icon, order, AI edit]
    HIST[History: undo/redo = version navigation]
    subgraph FRAME["Sandboxed iframe · opaque origin · CSP"]
      RT[design-frame runtime: select, highlight, apply op, serialize ops, layer-tree export]
    end
    CANVAS <-->|MessageChannel design-frame/1| RT
    INSPECT --> CANVAS
  end
  subgraph Server
    OPS[Ops service: replay ops on base version in headless DOM → sanitise → new version]
    GEN[Generation agents: screen_generator, screen_editor, element_editor]
    SAN[render.sanitize - allowlist]
    EXP[Exporters: layer-tree/1 → .aitherly-design.json · HTML+CSS · PNG]
    REF[Reference analyser tool: fetch via egress proxy → extract tokens]
  end
  CANVAS -->|POST ops| OPS --> SAN
  INSPECT -->|AI edit / prompt| GEN --> SAN
  GEN --> REF
  RT -->|export-result| EXP
  EXP --> FIG[Figma plugin: figma-import]
```

## 3. Editing flows

| Operation | Where it runs | Credits | Persistence |
|---|---|---|---|
| Text, class, icon, delete, duplicate, move | Applied optimistically in the frame, then `POST /ops` | 0 | The server replays the ops on `baseVersionId`. On a version mismatch it returns `409` and the client rebases. |
| Undo / redo | Client navigation over versions, then `POST /restore` | 0 | Creates a new version pointing at the old content |
| AI element edit | `screen_editor` agent run with `targetAid` and an instruction: "change only this element" | `design.edit` | A new version, with an agent-run link |
| Prompt edit (whole screen or several screens) | `screen_editor` run | `design.edit` × screens | New versions |
| Generate new screens | `screen_generator` pipeline run: brief → (optional reference analysis) → direction → per-screen drawing, saved one screen at a time | `design.generate` per screen | Each completed screen is saved immediately. Cancelling keeps the screens already done. |

## 4. Rendering and isolation

The frame is built by `render.buildSrcdoc(html, designSystem, profile='editor')`:

* **`sandbox="allow-scripts"` only.** Never `allow-same-origin`.
* **A CSP `<meta>` restricts what the frame can load and contact:**

  ```
  default-src 'none';
  script-src 'sha256-<inline-runtime>' <aitherly-assets>;   # pinned files, loaded with SRI integrity attributes
  style-src 'unsafe-inline' <aitherly-assets>;
  font-src <aitherly-assets>;
  img-src data: https:;
  connect-src 'none';
  ```

* **Self-hosted, version-pinned libraries:** Tailwind browser runtime and icons. No third-party CDNs (fixes research VP-S4).
* **No model-authored scripts:** generated HTML has every `<script>`, `on*` attribute and `javascript:` URL removed by `render.sanitize` *before* storage, so even the editor never runs model-authored script (fixes VP-S1 and VP-S2 at the root).
* **Frame runtime:** it verifies the init nonce and speaks only over the transferred `MessageChannel` port. It never uses `window.parent.postMessage('*')`.
* **Public share pages** are served by `site-host` on the separate domain with `profile='public'`: no runtime script at all, just static HTML and compiled CSS.

## 5. Export

Specification: `layer-tree/1`.

* **Base:** the source walker (research `visionpeek/03`) is reused, with these improvements:
  * Colours are normalised through canvas to sRGB RGBA, which fixes the loss of `oklch()` values.
  * Gradients are emitted as `GRADIENT_LINEAR` fills.
  * Per-side borders are captured.
  * Every shadow in the list is emitted.
  * Flex and grid containers emit `layout: {mode, gap, padding, align}` so the plugin can create auto-layout.
* **File format:** `.aitherly-design.json` = `{ schema:'layer-tree/1', exportedAt, designSystem, screens:[{name, platform, width, height, tree}] }`.
* **Figma plugin:** `plugins/figma-import` is published to the Figma Community.
  * It reads the file, or fetches it with a scoped token.
  * It loads fonts with fallback mapping.
  * It fetches images through signed URLs.
  * It converts absolute coordinates to coordinates relative to each parent.
  * It creates frames, text, vectors (`createNodeFromSvg`) and images.
* **Fidelity:** each feature gets a fidelity matrix in the test suite; nothing is claimed until it is tested.

## 6. [OWNER-DEPENDENT]

* The source persistence and versioning model (G-VP-1). It decides whether existing screens can be imported as version 1 with ids assigned.
* The source generation prompts and the design-quality rules (V3). The candidate for adaptation is the rule set "no lorem ipsum, paywall after the value moment".
* The source Figma plugin code (G-VP-4). It decides between adapting it and rebuilding against `layer-tree/1`.
