/**
 * render.sanitize: allowlist sanitiser applied BEFORE storage (design-engine §4).
 * Removes every <script>, inline event handler, javascript:/vbscript: URL, iframe,
 * object, embed, form, style element and CSS url()/expression(). Every element gets a
 * stable, unique `data-aid`. Allowlist version: SANITIZER_VERSION.
 */
import { randomBytes } from "node:crypto";
import sanitizeHtml from "sanitize-html";

export const SANITIZER_VERSION = "aitherly-html/1";

const TAGS = [
  "section", "header", "footer", "nav", "main", "article", "aside", "div", "span", "p", "h1", "h2", "h3", "h4", "h5", "h6",
  "a", "button", "img", "ul", "ol", "li", "strong", "b", "small", "br", "hr", "figure", "figcaption", "blockquote",
  "label", "input", "textarea", "select", "option", "table", "thead", "tbody", "tr", "th", "td", "i", "code", "mark",
];

const SAFE_VALUE = /^(?!.*(?:url\s*\(|expression|javascript:|vbscript:|@import|\\|behavior|-moz-binding)).{0,160}$/i;
const STYLE_PROPS = [
  "color", "background-color", "background", "font-size", "font-weight", "font-family", "text-align", "text-transform", "text-decoration",
  "letter-spacing", "line-height", "padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "margin", "margin-top", "margin-right", "margin-bottom", "margin-left", "border", "border-color", "border-width", "border-style",
  "border-radius", "border-top", "border-bottom", "gap", "display", "flex", "flex-direction", "flex-wrap", "align-items", "justify-content",
  "grid-template-columns", "width", "max-width", "min-width", "height", "min-height", "box-shadow", "opacity", "object-fit", "aspect-ratio", "overflow",
];
const allowedStyles = { "*": Object.fromEntries(STYLE_PROPS.map((p) => [p, [SAFE_VALUE]])) };

export const newAid = () => randomBytes(5).toString("hex").slice(0, 8);
const AID = /^[a-z0-9]{6,16}$/;

export interface SanitizeResult { html: string; removed: string[] }

export function sanitize(html: string, profile: "editor" | "public" = "editor"): SanitizeResult {
  const seen = new Set<string>();
  const removed: string[] = [];
  const out = sanitizeHtml(html, {
    allowedTags: TAGS,
    disallowedTagsMode: "discard",
    allowedAttributes: {
      "*": ["data-aid", "data-icon", "data-role", "class", "style", "aria-label", "aria-hidden", "role", "title"],
      a: ["href"],
      img: ["src", "alt", "width", "height", "loading"],
      input: ["type", "placeholder", "value", "name", "disabled"],
      textarea: ["placeholder", "rows", "disabled"],
      option: ["value"],
      td: ["colspan"], th: ["colspan"],
    },
    allowedClasses: { "*": [/^[a-z][a-z0-9-]{0,40}$/] },
    allowedStyles,
    allowedSchemes: ["https", "mailto"],
    allowedSchemesByTag: { img: ["data"] },
    allowedSchemesAppliedToAttributes: ["href", "src"],
    allowProtocolRelative: false,
    allowVulnerableTags: false,
    nonTextTags: ["script", "style", "textarea", "noscript", "iframe", "object", "embed", "template"],
    exclusiveFilter: (frame) => {
      if (frame.tag === "img" && frame.attribs.src && !/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(frame.attribs.src)) {
        removed.push("img:external-src");
        return false; // keep element, src is dropped below via transform
      }
      if (frame.tag === "input" && frame.attribs.type && !["text", "email", "search", "checkbox", "radio", "number"].includes(frame.attribs.type)) {
        removed.push(`input:${frame.attribs.type}`);
        return true;
      }
      return false;
    },
    transformTags: {
      "*": (tagName, attribs) => {
        let aid = attribs["data-aid"];
        if (!aid || !AID.test(aid) || seen.has(aid)) aid = newAid();
        while (seen.has(aid)) aid = newAid();
        seen.add(aid);
        const next: Record<string, string> = { ...attribs, "data-aid": aid };
        if (tagName === "img" && next.src && !/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(next.src)) delete next.src;
        if (tagName === "a" && next.href && !/^(https:|mailto:|#)/i.test(next.href)) next.href = "#";
        if (tagName === "input" || tagName === "textarea" || tagName === "select") next.disabled = "";
        return { tagName, attribs: next };
      },
    },
  });
  if (/<script/i.test(html)) removed.push("script");
  if (/\son[a-z]+\s*=/i.test(html)) removed.push("event-handler");
  if (/javascript:/i.test(html)) removed.push("javascript-url");
  void profile;
  return { html: out, removed };
}

/** Escape text for safe interpolation into generated HTML. */
export function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}
