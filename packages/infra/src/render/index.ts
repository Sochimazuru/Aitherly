import { randomBytes } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { repoRoot } from "@aitherly/config";
import type { DesignTokens } from "@aitherly/contracts";
import { FRAME_RUNTIME, FRAME_RUNTIME_HASH } from "./frame-runtime";
import { screenCss, DEFAULT_TOKENS } from "./css";
import { inlineIcons } from "./icons";
import { esc } from "./sanitize";

export { sanitize, SANITIZER_VERSION, newAid, esc } from "./sanitize";
export { screenCss, DEFAULT_TOKENS } from "./css";
export { ICONS, iconSvg, inlineIcons } from "./icons";
export { FRAME_RUNTIME_HASH } from "./frame-runtime";

/** CSP of the editor frame. No network, no model-authored script, only the hashed runtime. */
export const FRAME_CSP = [
  "default-src 'none'", `script-src '${FRAME_RUNTIME_HASH}'`, "style-src 'unsafe-inline'", "img-src data:",
  "font-src data:", "connect-src 'none'", "form-action 'none'", "base-uri 'none'", "frame-src 'none'", "object-src 'none'",
].join("; ");

/** CSP of published pages on the site host: no script at all. */
export const PUBLIC_CSP = [
  "default-src 'none'", "style-src 'unsafe-inline'", "img-src data:", "font-src data:", "form-action 'self'",
  "base-uri 'none'", "frame-ancestors 'none'", "object-src 'none'",
].join("; ");

let fontCss: string | null = null;
/** Geist (SIL OFL) embedded as data: URIs so frames and exports need no network. */
export function embeddedFontCss(): string {
  if (fontCss !== null) return fontCss;
  try {
    const root = repoRoot();
    const candidates = ["packages/infra/node_modules/geist", "apps/web/node_modules/geist", "node_modules/geist"].map((d) => join(root, d, "dist/fonts/geist-sans/Geist-Variable.woff2"));
    const faces: string[] = [];
    const sans = candidates.find((p) => existsSync(p));
    if (sans) faces.push(`@font-face{font-family:'Geist';src:url(data:font/woff2;base64,${readFileSync(sans).toString("base64")}) format('woff2');font-weight:100 900;font-display:block}`);
    fontCss = faces.join("\n");
  } catch {
    fontCss = "";
  }
  return fontCss;
}

export function newNonce() { return randomBytes(16).toString("base64url"); }

/** The editor frame document (sandbox="allow-scripts", opaque origin). Content arrives later via `set`. */
export function buildEditorSrcdoc(nonce: string): string {
  return `<!doctype html><html data-nonce="${esc(nonce)}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${FRAME_CSP}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>${embeddedFontCss()}</style>
<style id="aitherly-ds"></style>
<style>
#aitherly-hl,#aitherly-hv{position:absolute;left:0;top:0;pointer-events:none;display:none;z-index:2147483646;border-radius:3px}
#aitherly-hl{outline:2px solid #2F6B57;outline-offset:1px}
#aitherly-hv{outline:1px dashed rgba(47,107,87,.7)}
html.edit [data-aid]{cursor:default}
[contenteditable]{outline:2px solid #C2410C!important;outline-offset:2px;cursor:text!important}
</style></head>
<body><div id="aitherly-root"></div><div id="aitherly-hl"></div><div id="aitherly-hv"></div>
<script>${FRAME_RUNTIME}</script></body></html>`;
}

/** Standalone HTML document (HTML/CSS export and published design shares). No script. */
export function buildStaticDocument(o: { title: string; html: string; tokens?: DesignTokens; extraCss?: string; csp?: string; meta?: string; fonts?: boolean }): string {
  const css = screenCss(o.tokens ?? DEFAULT_TOKENS);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
${o.csp ? `<meta http-equiv="Content-Security-Policy" content="${o.csp}">` : ""}
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.title)}</title>${o.meta ?? ""}
${o.fonts === false ? "" : `<style>${embeddedFontCss()}</style>`}
<style>${css}${o.extraCss ?? ""}</style>
</head><body>${inlineIcons(o.html)}</body></html>`;
}
