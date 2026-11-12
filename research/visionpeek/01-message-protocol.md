# VisionPeek — Preview-frame message protocol specification

Phase 2 · 2026-11-11 · static analysis of the public production bundles · no login, no runtime probing.

## Evidence base

| Item | Value |
|---|---|
| Source chunk | `/_next/static/chunks/1hiir-y7ah95m.js` (SHA-256 `94ee8f4f…5457`), also shipped as `1sal1ctvhdb2f.js` (`ae7e3989…b041`) on `/kesfet` and the public `/p/<slug>` share pages |
| Readable copy | `evidence/vp_1hiir-y7ah95m.js`, formatted with prettier 3.3.3. Every line number below refers to this file |
| Turbopack modules | `54703` exports `r` (viewport sizes) and `d` (srcDoc builder). `77813` exports `f` (the `<iframe>` React component). `ScreenThumb` is in the same chunk |
| Not available | The logged-in studio page that *consumes* `77813` and supplies `onChanged` / `onSelect` and the `op()` calls. The server redirects `/panel` and the project routes to `/giris` (307), so that chunk was never served |

## 1. Frame creation

* **CONFIRMED, l.923–1104:** `d(system, html)` returns a complete HTML document string. The parent passes it as `srcDoc`.
  * **Head:** Google Fonts stylesheet (families from `system.fonts.heading/body/mono`), `@tailwindcss/browser@4.3.3` from jsDelivr, and `lucide@1.59.0` UMD from unpkg. None of these scripts has an SRI hash.
  * **Theme:** a `<style type="text/tailwindcss">` `@theme` block built from `system.colors`, the fonts and `system.radius`. Each value has `<`, `>` and `"` stripped (l.932–945), which is the only sanitisation applied.
  * **Body:** `<div id="root">${html}</div>`. The design HTML is interpolated raw, with no escaping. Inline `<script>`s in generated HTML therefore execute on the first load.
  * **Editor script:** one IIFE (l.959–1102) that runs inside the frame.
* **CONFIRMED, l.1196–1218:** `<iframe name={frameId} sandbox="allow-scripts" srcDoc={…}>`.
  * Without `allow-same-origin`, the frame gets an **opaque origin** (`"null"`). It cannot read the parent DOM, cookies or storage.
  * Without `allow-top-navigation`, `allow-popups` or `allow-forms`, the frame cannot navigate the top window, open windows or submit forms.
  * The frame can still make network requests: the scripts and fonts load from three third-party origins, and nothing in the document sets a CSP.
* **CONFIRMED, l.1124:** `srcDoc` is memoised as `useMemo(() => d(system, live ? v.current : html), [system, live ? null : html])`.
  * In **live mode** the document is built once. Later content arrives through `vp:set`, and `onLoad` (l.1203–1208) re-posts the latest HTML.
  * In **non-live mode** every HTML change rebuilds `srcDoc`, which fully reloads the frame.
* **CONFIRMED:** the frame identifies itself by `window.name`, which equals the `frameId` prop, and copies that value into the `id` field of every outbound message.

## 2. Message catalogue

### Parent → frame

The parent sends each of these with `contentWindow.postMessage(msg, "*")`.

| type | Payload | Sent by (l.) | Frame handler (l.) | Effect |
|---|---|---|---|---|
| `vp:set` | `{html: string}` | `setHtml()` 1166; `onLoad` 1205 | 978 | `root.innerHTML = html`. Clears the selection, re-runs lucide, reports the height. `<script>` tags inserted this way do **not** run; inline event-handler attributes do. |
| `vp:edit` | `{on: boolean}` | `setEditing()` 1174 | 980 | Toggles edit mode. Turning it off blurs any contenteditable element and clears the selection and hover boxes. |
| `vp:op` | `{op, path: number[] \| null, value?}` | `op(e,t,r)` 1180 | 981 → `op()` 1003 | Mutates the DOM. See [the visual editor doc](02-visual-editor.md). |
| `vp:export` | `{}` | `exportTree()` 1187 | 979 | Replies with `vp:export-result`. |

### Frame → parent

The frame sends each of these with `parent.postMessage(msg, "*")`.

| type | Payload | Emitted at (l.) | Parent handling (l.) |
|---|---|---|---|
| `vp:rendered` | `{id, height: number, cursor: {x,y,w,h} \| null}` | `report()` 968–971, after rAF×2, 350 ms after `vp:set`, and on load at 400 ms and 1200 ms | `onRendered(height ?? minHeight, cursor ?? null)`, l.1138 |
| `vp:select` | `{id, path: number[] \| null, tag, cls, text \| null, icon \| null, html (outerHTML ≤ 1500 chars)}` | `select()` 995 and focusout 1019 | When `path` is truthy, builds a normalised object with defaults. Otherwise passes `null`. l.1140–1152 |
| `vp:changed` | `{id, html: string}` (serialised root, contenteditable removed, lucide `<svg>` collapsed back to `<i data-lucide>`) | `changed()` 1002 | **Only if `typeof html === "string"`**: stores it in `v.current` and calls `onChanged(html)`, l.1153–1155 |
| `vp:wheel` | `{id, dx, dy}` | wheel in edit mode, 1027 | `onWheel(dx ?? 0, dy ?? 0)`, l.1156 |
| `vp:export-result` | `{id, tree: FrameNode \| null}` | 979 | Resolves **all** pending `exportTree()` promises with `tree`. A 5 s timeout resolves `null`. l.1158 and l.1185–1192 |

Unknown `type` values are ignored on both sides because each handler is a chain of equality checks.

## 3. Validation and trust

| Check | Parent (`window` listener, l.1135–1163) | Frame (l.976–982) |
|---|---|---|
| Source check | **Yes:** `if (e.source !== g.current?.contentWindow) return;` (CONFIRMED, l.1136) | **No.** Any window holding a reference to the frame can drive it. |
| Origin check | No. A srcdoc sandbox's origin is always `"null"`, so the check would add little. | No |
| Allowlist | Implicit, by fixed `type` comparisons | Implicit |
| Schema validation | Minimal. Only `vp:changed` checks the `html` type, other fields get `??` defaults, and `tree` is passed through unvalidated. | None. `path` indexes are followed blindly (`byPath`). `value` is coerced with `String()`. |
| `targetOrigin` | `"*"` | `"*"` |
| Correlation | None. `id`/`window.name` is sent but never compared on the parent side, and export replies have no request id. | n/a |
| Errors | Silent: no `try` around handlers, no error message type. `exportTree()` falls back to `null` after 5 s. | `icons()` swallows errors. `op()` returns silently if the element is missing. |

### Can a message trigger server-side work?

* Nothing in the frame or the component calls `fetch` or a server action (CONFIRMED for this chunk).
* Persistence happens only if the unseen studio page's `onChanged` saves (UNKNOWN; see the gap register, item G-VP-1).

### Does frame navigation or replacement change trust?

INFERRED from the code; nothing was tested.

* **Navigation keeps the source check passing.** Generated HTML runs scripts inside the frame, so it can call `location = "https://x"`, and the sandbox allows the frame to navigate itself.
  * `contentWindow` stays the same `WindowProxy`, so messages from the new document still pass the source check.
  * In live mode the parent's `onLoad` handler then posts the current design HTML to that document with `targetOrigin "*"`.
  * Marginal impact is low, because a script able to navigate the frame could already read that HTML.
* **Sibling frames can drive each other.** The canvas renders several screens as separate frames in one parent.
  * Script in screen A can reach screen B through `parent.frames[i].postMessage({type:"vp:op",…})`; cross-origin `WindowProxy` objects still expose `frames` and `postMessage`.
  * B would apply the op and emit a genuine `vp:changed`, which passes the parent's source check for B.
  * The result is cross-screen tampering inside one project, with no privilege gain over the parent origin.

### Verdict

Neither "secure" nor "vulnerable" from a single check.

* **Isolation holds:** opaque-origin sandbox, no same-origin, no top navigation, and a parent source check. This is the primary boundary.
* **Weak:** frame-side sender authentication, payload validation and message correlation.
* **Residual risk:**
  * Generated, untrusted HTML runs with scripts and network access inside every preview, including public share pages viewed by third parties.
  * Third-party CDNs load without SRI.
* Details are in [`../shared/09-security-findings.md`](../shared/09-security-findings.md) (VP-S1…S5).

## 4. Sequence

```mermaid
sequenceDiagram
    autonumber
    participant S as Studio page (parent, unseen)
    participant C as Frame component (77813)
    participant F as Sandboxed iframe (opaque origin)
    S->>C: render {system, html, live}
    C->>F: srcDoc = d(system, html)
    F-->>C: vp:rendered {height, cursor} (load +400/+1200ms)
    C->>S: onRendered(height, cursor)
    S->>C: ref.setEditing(true)
    C->>F: vp:edit {on:true}
    Note over F: click → select(el)
    F-->>C: vp:select {path, tag, cls, text, icon, html}
    C->>S: onSelect(sel)
    S->>C: ref.op("text"|"class"|..., path, value)
    C->>F: vp:op {op, path, value}
    F->>F: mutate DOM, re-run lucide
    F-->>C: vp:changed {html}
    C->>S: onChanged(html)  (persistence UNKNOWN)
    F-->>C: vp:select (re-select el)
    S->>C: ref.exportTree()
    C->>F: vp:export
    F-->>C: vp:export-result {tree}
    C->>S: Promise resolves (or null after 5s)
```

## 5. Reuse notes for Aitherly

These are design choices, not findings.

* **Keep:** the srcdoc + opaque-origin sandbox, the path-addressed ops and the DOM-to-tree exporter.
* **Harden:**
  * Use a per-frame `MessageChannel`, or a nonce checked on both sides.
  * Have the frame verify `ev.source === parent`.
  * Validate payloads against a schema, and add request ids for export.
  * Add a CSP `<meta>` in the srcdoc (`connect-src 'none'`, pinned script hashes).
  * Self-host Tailwind and lucide, or add SRI.
