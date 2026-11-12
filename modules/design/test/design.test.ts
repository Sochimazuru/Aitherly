/** Editor safety and determinism: sanitiser corpus, op replay, frame runtime and CSP. */
import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { parseHTML } from "linkedom";
import type { EditOp } from "@aitherly/contracts";
import { FrameInbound, FrameOutbound } from "@aitherly/contracts";
import { sanitize, buildEditorSrcdoc, FRAME_CSP, PUBLIC_CSP, FRAME_RUNTIME_HASH, buildStaticDocument } from "@aitherly/infra/render";
import { applyOpsToHtml, applyOp, OpError } from "../src/ops";
import { screenHtml, SCREEN_KINDS, planScreens } from "../src/mock";

const parse = (h: string) => parseHTML(h).document as unknown as Document;

// OWASP XSS filter-evasion style vectors plus model-style mistakes.
const VECTORS = [
  `<script>alert(1)</script>`, `<img src=x onerror=alert(1)>`, `<svg onload=alert(1)>`, `<a href="javascript:alert(1)">x</a>`,
  `<a href="JaVaScRiPt:alert(1)">x</a>`, `<a href="  javascript:alert(1)">x</a>`, `<a href="vbscript:msgbox(1)">x</a>`, `<a href="data:text/html,<script>alert(1)</script>">x</a>`,
  `<iframe src="https://evil.example"></iframe>`, `<object data="x.swf"></object>`, `<embed src="x">`, `<body onload=alert(1)>`,
  `<div style="background:url(javascript:alert(1))">x</div>`, `<div style="width:expression(alert(1))">x</div>`, `<style>@import 'http://evil';</style>`,
  `<form action="https://evil.example"><input type=submit></form>`, `<input type="image" src=x onerror=alert(1)>`, `<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>`,
  `<div onclick="alert(1)" onmouseover="alert(2)">x</div>`, `<img src="https://tracker.example/pixel.gif">`, `<meta http-equiv="refresh" content="0;url=javascript:alert(1)">`,
  `<base href="https://evil.example/">`, `<link rel=stylesheet href="https://evil.example/x.css">`, `<a href="#" onfocus="alert(1)" autofocus>x</a>`,
  `<template><script>alert(1)</script></template>`, `<noscript><img src=x onerror=alert(1)></noscript>`, `<button formaction="javascript:alert(1)">x</button>`,
];

describe("render.sanitize (before storage)", () => {
  for (const v of VECTORS) {
    it(`neutralises: ${v.slice(0, 60)}`, () => {
      const out = sanitize(`<section><p>ok</p>${v}</section>`).html;
      expect(out).not.toMatch(/<script|<iframe|<object|<embed|<style|<form|<meta|<base|<link|<template/i);
      expect(out).not.toMatch(/\son[a-z]+\s*=/i);
      expect(out).not.toMatch(/javascript:|vbscript:|expression\(|url\(/i);
      expect(out).not.toMatch(/src="https?:/i);
      expect(out).not.toMatch(/formaction/i);
    });
  }
  it("gives every element a unique stable data-aid and keeps valid ones", () => {
    const out = sanitize(`<div data-aid="keepme12"><p>a</p><p data-aid="keepme12">dup</p><span data-aid="BAD!">b</span></div>`).html;
    const aids = [...out.matchAll(/data-aid="([^"]+)"/g)].map((m) => m[1]);
    expect(aids[0]).toBe("keepme12");
    expect(new Set(aids).size).toBe(aids.length);
    expect(aids.every((a) => /^[a-z0-9]{6,16}$/.test(a))).toBe(true);
  });
  it("is idempotent: sanitising sanitised output changes nothing", () => {
    const once = sanitize(screenHtml("landing", { name: "Kiln & Keep", tagline: "Pottery for adults", customer: "Busy adults who want a hobby", problem: "Classes are booked out", solution: "A members studio", differentiation: "Evening hours", price: 18, unit: "session", platform: "web" }, 3)).html;
    expect(sanitize(once).html).toBe(once);
  });
  it("every generated screen kind passes the sanitiser without losing structure", () => {
    for (const k of Object.keys(SCREEN_KINDS) as (keyof typeof SCREEN_KINDS)[]) {
      const raw = screenHtml(k, { name: "N", tagline: "T", customer: "C", problem: "P", solution: "S", differentiation: "D", price: 10, unit: "u", platform: "web" }, 1);
      const r = sanitize(raw);
      expect(r.removed).toEqual([]);
      expect(r.html.length).toBeGreaterThan(raw.length * 0.8);
    }
  });
});

describe("EditOp replay (client result equals server replay)", () => {
  const base = sanitize(`<section><h1>Title</h1><p>Body text</p><a class="btn btn-primary" href="#">Go <i data-icon="arrow-right"></i></a><div class="card"><p>Inner</p></div></section>`).html;
  const aid = (html: string, tag: string, n = 0) => [...html.matchAll(new RegExp(`<${tag}[^>]*data-aid="([a-z0-9]+)"`, "g"))][n][1];
  const ops: EditOp[] = [
    { op: "text", aid: aid(base, "h1"), value: "New title" },
    { op: "style", aid: aid(base, "h1"), prop: "color", value: "#2F6B57" },
    { op: "duplicate", aid: aid(base, "p"), newAid: "dupaaaaa" },
    { op: "move", aid: aid(base, "div"), direction: "up" },
    { op: "insert", after: aid(base, "h1"), kind: "button", newAid: "insbtn01" },
    { op: "text", aid: aid(base, "a"), value: "Start now" },
    { op: "icon", aid: aid(base, "i"), value: "check" },
    { op: "class", aid: aid(base, "div"), value: "card stack" },
    { op: "delete", aid: aid(base, "p", 0) },
  ];
  it("applying ops one by one (editor) equals applying the batch (server)", () => {
    let stepwise = base;
    for (const o of ops) stepwise = applyOpsToHtml(stepwise, [o], parse);
    const batch = applyOpsToHtml(base, ops, parse);
    expect(stepwise).toBe(batch);
    const once = sanitize(batch).html;
    expect(sanitize(once).html).toBe(once);
    expect(batch).toContain("New title");
    expect(batch).toContain('data-icon="check"');
    expect(batch).toMatch(/Start now\s*<i/);
  });
  it("text edits keep icon children; unsafe styles and unknown ids are rejected", () => {
    const doc = parse(`<div id="r">${base}</div>`);
    const root = doc.getElementById("r")!;
    expect(() => applyOp(doc, root, { op: "style", aid: aid(base, "h1"), prop: "color", value: "red; background:url(x)" })).toThrow(OpError);
    expect(() => applyOp(doc, root, { op: "text", aid: "zzzzzzzz", value: "x" })).toThrow(/not found/);
    expect(() => applyOp(doc, root, { op: "class", aid: aid(base, "h1"), value: "ok \"><script>" })).toThrow(OpError);
  });
});

describe("design-frame/1 isolation", () => {
  it("the editor srcdoc allows exactly one script, by hash, with no network", () => {
    const html = buildEditorSrcdoc("nonce123");
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    expect(scripts).toHaveLength(1);
    expect(`sha256-${createHash("sha256").update(scripts[0][1]).digest("base64")}`).toBe(FRAME_RUNTIME_HASH);
    expect(FRAME_CSP).toContain(`script-src '${FRAME_RUNTIME_HASH}'`);
    expect(FRAME_CSP).toContain("connect-src 'none'");
    expect(FRAME_CSP).toContain("default-src 'none'");
    expect(html).not.toMatch(/parent\.postMessage/);
  });
  it("published pages carry no script at all", () => {
    const doc = buildStaticDocument({ title: "x", html: "<p>hi</p>", csp: PUBLIC_CSP });
    expect(doc).not.toMatch(/<script/i);
    expect(PUBLIC_CSP).not.toMatch(/script-src/);
    expect(PUBLIC_CSP).toContain("default-src 'none'");
  });
  it("frame messages are schema-validated: unknown or malformed messages are rejected", () => {
    expect(FrameOutbound.safeParse({ type: "ready", nonce: "n" }).success).toBe(true);
    expect(FrameOutbound.safeParse({ type: "eval", code: "alert(1)" }).success).toBe(false);
    expect(FrameOutbound.safeParse({ type: "select", aid: "<script>" }).success).toBe(false);
    expect(FrameOutbound.safeParse({ type: "text-commit", aid: "abcdefgh", value: "x".repeat(5000) }).success).toBe(false);
    expect(FrameInbound.safeParse({ type: "set", html: "<p>", css: "" }).success).toBe(true);
    expect(FrameInbound.safeParse({ type: "navigate", url: "https://evil" }).success).toBe(false);
  });
});

describe("screen planning", () => {
  it("plans screens from the prompt and platform", () => {
    expect(planScreens("pricing page and a dashboard", "web", 3)).toEqual(["landing", "pricing", "dashboard"]);
    expect(planScreens("anything", "mobile", 2)).toEqual(["mobile-home", "mobile-detail"]);
  });
});
