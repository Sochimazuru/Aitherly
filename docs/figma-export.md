# Figma export: extension path

Aitherly exports designs as `.aitherly-design.json` files that follow the `layer-tree/1`
schema. This build does **not** include a Figma plugin. The source product's Figma plugin
was never inspected, and nothing here reproduces it.

## What the export contains

```jsonc
{
  "schema": "layer-tree/1",
  "generator": "Aitherly Design (local build)",
  "exportedAt": "2026-11-12T10:00:00.000Z",
  "designSystem": { "name": "...", "version": 3, "tokens": { "colors": {...}, "fonts": {...}, "radius": 10, "spacing": 8 } },
  "screens": [{ "name": "Landing page", "platform": "web", "width": 1280, "height": 2410, "tree": LayerNode }]
}
```

`LayerNode` (see `packages/contracts/src/index.ts`) is one of `FRAME`, `TEXT`, `IMAGE` or `SVG`:

- `x`, `y`, `width`, `height`: **absolute** CSS-pixel coordinates in the rendered screen.
- `fills` / `strokes`: sRGB colours normalised through the browser canvas (0–1 channels).
- `radius`, `layout` (flex direction, gap and padding, when the element is a flex container).
- `text`: characters, font family, size, weight, line height, alignment and colour.
- `svg`: inline SVG markup for icons.
- `aid`: the element's stable `data-aid`, so a re-import can be matched to the source element.

The tree is produced inside the sandboxed editor frame (`design-frame/1` `export` message),
validated by the server (`ExportBody` in `modules/design/src/service.ts`) and stored as a
design export.

## Writing an importer

1. Read the file and check `schema === "layer-tree/1"`.
2. Walk each screen's tree. Convert absolute coordinates to parent-relative coordinates:
   `child.x - parent.x`, `child.y - parent.y`.
3. `FRAME` → `figma.createFrame()`; set fills, strokes, corner radius. When `layout` is present,
   set `layoutMode`, `itemSpacing` and padding.
4. `TEXT` → load the font with a fallback map (`Geist` → `Inter` if not installed), then
   `figma.createText()`.
5. `SVG` → `figma.createNodeFromSvg(node.svg)`.
6. `IMAGE` → a placeholder rectangle (generated screens contain no external images).

Fidelity should be measured per feature (frames, text, fills, borders, radii, icons and
auto-layout) in a plugin test harness before any claim is made (implementation spec §6).
