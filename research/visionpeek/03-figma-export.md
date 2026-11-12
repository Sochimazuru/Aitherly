# VisionPeek — Figma export specification

Phase 2 · 2026-11-11 · browser side CONFIRMED from `evidence/vp_1hiir-y7ah95m.js` l.1029–1101. Plugin side **not inspected**: no plugin source was available in any authorized repository.

## Pipeline mechanism

The export is a **proprietary JSON intermediate format, downloaded as a file and imported by a development-mode Figma plugin**. It does not use the clipboard or any Figma-native import.

Evidence (CONFIRMED UI strings, `studio.figma.*`):

* *"Your file has been downloaded."*
* *"In Figma Desktop, open Plugins → Development → Import plugin from manifest…"*
* *"Select the **figma-plugin/manifest.json** file in the project (one-time setup)."*
* *"Run the **VisionPeek Import** plugin and upload the downloaded **.visionpeek.json** file."*
* *"Screens are created as editable frame, text, and vector layers; fonts and colors are preserved."*

What this implies:

* **INFERRED:** the plugin is shipped as a local development plugin (a `figma-plugin/` folder inside the downloaded project or bundle), **not** a Figma Community plugin.
* **UNKNOWN:** where users get `figma-plugin/manifest.json`. No download link for it appears in the public chunks.

```mermaid
flowchart LR
  A[Studio: Export to Figma] -->|ref.exportTree per screen| B[iframe: vp:export]
  B --> C["exportTree(): getComputedStyle + getBoundingClientRect walk"]
  C -->|vp:export-result tree| D[Studio collects screens]
  D -->|serialize UNKNOWN wrapper| E[[file.visionpeek.json download]]
  E --> F[Figma Desktop: VisionPeek Import dev plugin]
  F -->|UNKNOWN reconstruction| G[Frames / Text / Vectors / Images]
  style F stroke-dasharray: 5 5
  style G stroke-dasharray: 5 5
```

## Intermediate layer tree (CONFIRMED schema)

```ts
type RGBA = { r: number; g: number; b: number; a: number }   // 0..1, from rgb()/rgba() only
type Shadow = { color: RGBA|null; x: number; y: number; blur: number; spread: number }
type FrameNode = { type: "FRAME"; name: string; x; y; w; h: number;
  fill: RGBA|null; stroke?: RGBA|null; strokeWidth?: number; dashed?: boolean;
  radius: [tl, tr, br, bl]; opacity?: number; clip: boolean; shadow?: Shadow|null;
  children: Node[] }
type TextNode = { type: "TEXT"; characters: string; x; y; w; h: number;
  font: string; size: number; weight: number; italic: boolean; color: RGBA|null;
  lineHeight: number|null; letterSpacing: number; align: string; wrap: boolean;
  decoration: string }
type ImageNode = { type: "IMAGE"; name: string; src: string; x; y; w; h; radius: number }
type SvgNode = { type: "SVG"; name: "icon"; svg: string; x; y; w; h }
type Node = FrameNode | TextNode | ImageNode | SvgNode
```

### Root

* `exportTree()` (l.1088) takes `#root.firstElementChild` as the screen.
* It emits `{type:"FRAME", name:"Screen", x:0, y:0, w, h, fill, radius:[0,0,0,0], clip:true}`.
* `fill` is the element background, or the body background if that is unset.

### Identification and nesting (`walk`, l.1060)

* **Hidden elements are skipped:** anything with `display:none`, `visibility:hidden` or `opacity:0`.
* **`<svg>` becomes an SVG node.** The `outerHTML` gets explicit width and height, and `currentColor` is replaced by the computed `color`. The walk does not descend into it.
* **`<img>` becomes an IMAGE node** carrying `currentSrc`/`src` (a URL, not bytes), `alt` as its name, and the top-left radius only.
* **Other elements become a FRAME only if "visual":** a background fill, a border, a box-shadow or `overflow:hidden`.
  * **Non-visual wrappers are flattened:** their children are hoisted into the nearest visual ancestor.
  * There are **no GROUP nodes**.
* **Naming:** frames are named by `aria-label`, otherwise by tag name. No class or semantic name is kept.
* **Text:** each non-empty DOM **text node** becomes a TEXT node and inherits its **parent element's** computed style. Mixed inline styles inside one text run are lost, and `<b>` inside a `<p>` becomes a separate TEXT node.

### Coordinates

* All coordinates are **absolute, relative to the screen's top-left** (`rect − base`). They are **not** relative to the parent frame.
* INFERRED: the plugin must convert them when nesting.
* Text boxes use a `Range` bounding rect plus 2 px of width slack.
* `wrap = height > 1.5 × lineHeight` (or > 1.6 × fontSize) flags multi-line text.

### Styling captured

* **Fill and stroke:** background colour as solid RGBA. Stroke and width come from the **top border only**, and `dashed` is a boolean.
* **Corners and effects:** four independent corner radii, opacity, and the first box-shadow (regex on computed `box-shadow`).
* **Text:** font family = the first entry in `font-family`. Size, numeric weight, italic, colour, line-height (px), letter-spacing, alignment, `text-decoration-line`, and uppercase/lowercase `text-transform` applied to the characters.

### Lost or approximated

From reading the code; nothing was verified in Figma.

| Property | Status |
|---|---|
| Gradients and background images | **Lost.** `rgba()` only parses `rgb/rgba`. Tailwind v4 may emit `oklch()` colours; those also return `null` and the fill is **lost**. This is a significant fidelity risk, INFERRED. |
| Per-side borders | Only the top border is read. |
| Multiple shadows, inset shadows | Only the first match is kept. Inset is not distinguished. |
| Auto-layout (flex, grid, gap, padding) | **Lost.** Everything is absolutely positioned. |
| Constraints, responsiveness | Lost |
| Images | URL only. The plugin must fetch it (UNKNOWN). Cross-origin and `object-fit` are lost. |
| Fonts | Family name only. Availability in Figma depends on the user's machine, and fallback behaviour is UNKNOWN. |
| Rich text runs | Split into separate TEXT nodes |
| Transforms, blend modes, filters | Lost |
| Pseudo-elements (`::before`/`::after`) | Lost, because they are not DOM nodes |

## Serialization and plugin

* **Per-screen output:** `exportTree()` returns a plain JS object through `postMessage` (structured clone).
* **UNKNOWN:** the multi-screen wrapper, the schema version and the file naming beyond `*.visionpeek.json`. That code is in the unseen studio chunk.
* **UNKNOWN:** plugin-side reconstruction, including `figma.createFrame`/`createText`/`createNodeFromSvg`, font loading, image fetch, and the coordinate transform.
* **Fidelity claims:** none are made.

## Reusable components

* The DOM-to-tree walker (about 45 lines) is directly reusable, and is runtime-agnostic apart from requiring a rendered DOM.
* Recommended for Aitherly: add a `version` field, colour parsing for `oklch`/`color()` (canvas-based normalisation), auto-layout inference, and ship an official Community plugin.
