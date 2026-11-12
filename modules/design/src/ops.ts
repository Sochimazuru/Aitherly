/**
 * EditOp application against a standard DOM. The same function runs in the browser
 * (DOMParser) and on the server (linkedom), so the server can replay client edits on
 * the base version and store only the server-derived HTML (design-engine §3).
 * Deterministic: generated ids derive from the op's `newAid`.
 */
import type { EditOp, StyleProp } from "@aitherly/contracts";

export class OpError extends Error { constructor(msg: string, readonly index: number) { super(msg); } }

const SAFE_STYLE = /^(?!.*(?:url\s*\(|expression|javascript:|@import|\\|;|<|>)).{0,80}$/i;
const CLASS_TOKEN = /^[a-z][a-z0-9-]{0,40}$/;
const PROTECTED = new Set(["html", "head", "body"]);

const INSERT_TEMPLATES: Record<string, (aid: string) => string> = {
  heading: (a) => `<h3 class="h3" data-aid="${a}">New heading</h3>`,
  paragraph: (a) => `<p class="body" data-aid="${a}">Write a sentence that explains the benefit in plain words.</p>`,
  button: (a) => `<a class="btn btn-primary" href="#" data-aid="${a}">Get started</a>`,
  divider: (a) => `<hr class="divider" data-aid="${a}">`,
  image: (a) => `<div class="media" data-aid="${a}"><i data-icon="image" data-aid="${a}01"></i></div>`,
  card: (a) => `<div class="card stack" data-aid="${a}"><h3 class="h3" data-aid="${a}01">Card title</h3><p class="body" data-aid="${a}02">Supporting detail for this card.</p></div>`,
};

function find(root: ParentNode, aid: string): Element | null {
  return root.querySelector(`[data-aid="${aid.replace(/[^a-z0-9]/g, "")}"]`);
}

function elementSiblings(el: Element, dir: "prev" | "next"): Element | null {
  let n = dir === "prev" ? el.previousSibling : el.nextSibling;
  while (n && n.nodeType !== 1) n = dir === "prev" ? n.previousSibling : n.nextSibling;
  return n as Element | null;
}

export function applyOp(doc: Document, root: Element, op: EditOp, index = 0): void {
  if (op.op === "insert") {
    const anchor = find(root, op.after);
    if (!anchor) throw new OpError(`Element ${op.after} not found`, index);
    if (find(root, op.newAid)) throw new OpError(`Id ${op.newAid} already exists`, index);
    const tpl = doc.createElement("div");
    tpl.innerHTML = INSERT_TEMPLATES[op.kind](op.newAid);
    const node = tpl.firstElementChild!;
    anchor.parentNode!.insertBefore(node, anchor.nextSibling);
    return;
  }
  const el = find(root, op.aid);
  if (!el) throw new OpError(`Element ${op.aid} not found`, index);
  if (PROTECTED.has(el.tagName.toLowerCase())) throw new OpError("This element cannot be edited", index);
  switch (op.op) {
    case "text": {
      const kept = Array.from(el.childNodes).filter((n) => n.nodeType === 1 && (n as Element).hasAttribute("data-icon"));
      const iconFirst = el.firstChild && el.firstChild.nodeType === 1 && (el.firstChild as Element).hasAttribute("data-icon");
      while (el.firstChild) el.removeChild(el.firstChild);
      const text = doc.createTextNode(op.value);
      if (iconFirst) { kept.forEach((k) => el.appendChild(k)); el.appendChild(doc.createTextNode(" ")); el.appendChild(text); }
      else { el.appendChild(text); kept.forEach((k) => { el.appendChild(doc.createTextNode(" ")); el.appendChild(k); }); }
      return;
    }
    case "style": {
      if (!SAFE_STYLE.test(op.value)) throw new OpError("Unsafe style value", index);
      setStyle(el, op.prop, op.value.trim());
      return;
    }
    case "class": {
      const tokens = op.value.trim().split(/\s+/).filter(Boolean);
      if (tokens.some((t) => !CLASS_TOKEN.test(t))) throw new OpError("Invalid class name", index);
      if (tokens.length) el.setAttribute("class", tokens.join(" ")); else el.removeAttribute("class");
      return;
    }
    case "icon": {
      const target = el.hasAttribute("data-icon") ? el : el.querySelector("[data-icon]");
      if (!target) throw new OpError("This element has no icon", index);
      target.setAttribute("data-icon", op.value);
      while (target.firstChild) target.removeChild(target.firstChild);
      return;
    }
    case "delete": {
      if (el === root || el.parentElement === null) throw new OpError("The screen root cannot be deleted", index);
      el.parentNode!.removeChild(el);
      return;
    }
    case "duplicate": {
      if (el === root) throw new OpError("The screen root cannot be duplicated", index);
      if (find(root, op.newAid)) throw new OpError(`Id ${op.newAid} already exists`, index);
      const clone = el.cloneNode(true) as Element;
      clone.setAttribute("data-aid", op.newAid);
      let i = 1;
      clone.querySelectorAll("[data-aid]").forEach((d) => d.setAttribute("data-aid", `${op.newAid}${(i++).toString(36).padStart(2, "0")}`));
      el.parentNode!.insertBefore(clone, el.nextSibling);
      return;
    }
    case "move": {
      if (op.direction === "up") {
        const prev = elementSiblings(el, "prev");
        if (prev) el.parentNode!.insertBefore(el, prev);
      } else {
        const next = elementSiblings(el, "next");
        if (next) el.parentNode!.insertBefore(next, el);
      }
      return;
    }
  }
}

function setStyle(el: Element, prop: StyleProp, value: string) {
  const current = (el.getAttribute("style") ?? "").split(";").map((s) => s.trim()).filter(Boolean)
    .filter((d) => d.split(":")[0].trim().toLowerCase() !== prop);
  if (value) current.push(`${prop}: ${value}`);
  if (current.length) el.setAttribute("style", current.join("; ")); else el.removeAttribute("style");
}

/** Apply a list of ops to an HTML fragment using the provided parser. */
export function applyOpsToHtml(html: string, ops: EditOp[], parse: (html: string) => Document): string {
  const doc = parse(`<!doctype html><html><body><div id="__aitherly_root">${html}</div></body></html>`);
  const container = doc.getElementById("__aitherly_root")!;
  ops.forEach((op, i) => applyOp(doc, container, op, i));
  return container.innerHTML;
}

/** Short random id for new elements (client side). */
export function makeAid(): string {
  const a = "abcdefghijklmnopqrstuvwxyz0123456789";
  let s = "";
  const r = typeof crypto !== "undefined" && crypto.getRandomValues ? crypto.getRandomValues(new Uint8Array(8)) : Array.from({ length: 8 }, () => Math.floor(Math.random() * 256));
  for (let i = 0; i < 8; i++) s += a[r[i] % a.length];
  return s;
}

/** Element outline for the layers panel. */
export interface OutlineNode { aid: string; tag: string; label: string; depth: number }
export function outline(doc: Document, root: Element, max = 400): OutlineNode[] {
  const out: OutlineNode[] = [];
  const walk = (el: Element, depth: number) => {
    for (const c of Array.from(el.children)) {
      if (out.length >= max) return;
      const aid = c.getAttribute("data-aid");
      if (!aid) continue;
      const tag = c.tagName.toLowerCase();
      const icon = c.getAttribute("data-icon");
      const text = (c.textContent ?? "").replace(/\s+/g, " ").trim();
      const cls = (c.getAttribute("class") ?? "").split(" ")[0];
      out.push({ aid, tag, depth, label: icon ? `icon: ${icon}` : text && c.children.length <= 2 ? text.slice(0, 40) : cls || tag });
      walk(c, depth + 1);
    }
  };
  walk(root, 0);
  void doc;
  return out;
}
