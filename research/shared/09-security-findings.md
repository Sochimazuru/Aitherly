# Updated security findings (Phase 2)

2026-11-11.

* **Method:** static review of public client code and response headers.
* **Not done:** exploitation, live testing of any finding, and access to other users' data.
* **Severity basis:** each rating is a design-review estimate pending owner confirmation.

| ID | Product | Finding | Evidence | Class | Severity (est.) | Status vs Phase 1 |
|---|---|---|---|---|---|---|
| VP-S1 | VisionPeek | Generated design HTML executes with scripts and network access inside every preview, including public `/p/<slug>` share pages and `/kesfet` viewed by third parties. There is no CSP in the srcdoc; isolation relies on the opaque-origin sandbox. A share page can therefore beacon visitors' IPs or fingerprints. | l.959, 1200 `sandbox="allow-scripts"`, raw `${html}` | CONFIRMED (code); exploitability not tested | Medium | new |
| VP-S2 | VisionPeek | The frame's message listener does not authenticate its sender. Sibling preview frames can drive each other's `vp:op`, and the parent accepts the resulting `vp:changed` as genuine. | l.976–982 vs l.1136 | INFERRED | Low | refines Phase 1 "source check present" |
| VP-S3 | VisionPeek | `targetOrigin "*"` in both directions, plus `onLoad` re-posting the design HTML after any frame navigation. | l.1166–1208 | CONFIRMED (code) | Low (the content is already readable by the same untrusted script) | new |
| VP-S4 | VisionPeek | Tailwind browser build (jsDelivr) and lucide (unpkg) load in every preview without SRI, so a compromise of either CDN would inject script into all previews. | l.940–941 | CONFIRMED | Medium (supply chain) | new |
| VP-S5 | VisionPeek | The server fetches arbitrary reference websites during generation (`studio.readingReference`). This is a potential SSRF and prompt-injection surface. | i18n string only | INFERRED | Unknown, needs server review | new |
| VP-S6 | VisionPeek | No `Content-Security-Policy` header on the app (nginx sets XFO, nosniff, HSTS, Permissions-Policy). | headers.txt | OBSERVED | Low | carried over |
| VP-S7 | VisionPeek | BYOK encryption is claimed as AES-256-GCM in the UI only. KEK storage, rotation and logging redaction are unverified. | settings strings | UNKNOWN | — | carried over |
| PR-S1 | Prospo | `agent_runs` is read directly from the browser with **no user filter in the query**, so isolation depends entirely on RLS. | 0a180ff1bmlan l.566–595 | CONFIRMED (code); RLS UNKNOWN | High *if* RLS is absent; owners must confirm | new |
| PR-S2 | Prospo | `websites` rows (`html_content`, `user_id`) are readable with the anon key by slug, which exposes the owner's user UUID publicly. Enumeration across slugs was **not tested**. | 096m l.38 | OBSERVED (Phase 1) | Medium | carried over |
| PR-S3 | Prospo | The hosted-site iframe allows `allow-popups-to-escape-sandbox`, `allow-forms` and `allow-top-navigation-by-user-activation`. Generated sites for third-party businesses can open unsandboxed windows and navigate the top window on click. | 096m l.89–90 | CONFIRMED | Low–Medium | new |
| PR-S4 | Prospo | `AGENT_LOCKED` is client-only in the evidence, so it must not be treated as an access control. | [07](../prospo/07-feature-flag-agent-locked.md) | CONFIRMED (client) / UNKNOWN (server) | Info | new |
| PR-S5 | Prospo | Plan limits and the edit-cost estimate are computed client-side. Server enforcement is UNKNOWN. | 0pe8p3lo7ch-j l.125–240 | CONFIRMED (client) | Unknown | new |
| PR-S6 | Prospo | CSP is minimal: `object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'`, with no `script-src`. | headers.txt | OBSERVED | Low | carried over |

## Corrections to Phase 1

* **Phase 1 risk summary:** "The VisionPeek postMessage concern is resolved because the parent checks `event.source`." **Corrected:** that check is necessary but not sufficient. The frame side does no sender check, generated content is itself untrusted, and siblings can drive each other's ops (VP-S2). The risk stays **Low**, with the reasoning restated.
* **Phase 1 Prospo dossier:** "Supabase Realtime is used." **Corrected** in the earlier tracing pass: the library is bundled, but no application subscription exists. The live view mechanism remains UNKNOWN.
