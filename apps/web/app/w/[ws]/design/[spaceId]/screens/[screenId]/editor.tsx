"use client";
/**
 * Visual screen editor.
 * - The screen renders in a sandboxed iframe (allow-scripts only, opaque origin, CSP with a
 *   hashed runtime, no network). The parent sends one `init` carrying a MessageChannel port
 *   and the server-issued nonce; everything after that goes over the private port.
 * - Every message is validated against the design-frame/1 zod schemas.
 * - Edits are EditOps applied locally with the same function the server uses. Saving sends
 *   only the ops; the server replays them on the base version, sanitises and stores a new
 *   version. Unsaved edits can be undone and redone; saved versions are restored from History.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, ArrowUUpLeft, ArrowUUpRight, FloppyDisk, Desktop, DeviceTablet, DeviceMobile, Copy, Trash, ArrowUp, ArrowDown, Plus, ClockCounterClockwise,
  DownloadSimple, MagicWand, Stack, SlidersHorizontal, Globe, Eye, X, TextT, Cursor,
} from "@phosphor-icons/react";
import { FrameOutbound, type EditOp, type FrameInbound } from "@aitherly/contracts";
import { applyOpsToHtml, makeAid, outline, OpError } from "@aitherly/module-design/client";
import { Badge, Provenance, cx, timeAgo } from "@/components/ui";
import { Button, Dialog, Input, Segmented, Select, Textarea, useToast } from "@/components/ui/client";
import { RunLive } from "@/components/run-live";
import { api, ApiError } from "@/lib/client/api";

interface Version { id: string; number: number; source: string; note: string; created_at: string; author?: string | null }
interface Selection { aid: string | null; tag?: string; text?: string; editableText?: boolean; styles?: Record<string, string> }
interface Props {
  ws: string; spaceId: string;
  screen: { id: string; name: string; html: string; versionId: string; versionNumber: number; spaceName: string; platform: "web" | "mobile" };
  css: string; srcdoc: string; nonce: string; versions: Version[]; icons: string[]; canWrite: boolean; canRun: boolean;
}

const VIEWPORTS = { desktop: 1280, tablet: 834, mobile: 390 } as const;
type Viewport = keyof typeof VIEWPORTS;
const parse = (h: string) => new DOMParser().parseFromString(h, "text/html");
const FONT_SIZES = ["12px", "13px", "14px", "15px", "16px", "18px", "20px", "24px", "30px", "36px", "48px", "56px"];
const SPACE = ["0px", "4px", "8px", "12px", "16px", "24px", "32px", "48px", "64px"];
const RADII = ["0px", "4px", "6px", "8px", "12px", "16px", "24px", "999px"];

function toHex(c?: string) {
  if (!c) return "#000000";
  if (c.startsWith("#")) return c.length === 7 ? c : "#000000";
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (!m) return "#000000";
  const [r, g, b] = m[1].split(",").map((x) => parseInt(x, 10));
  return "#" + [r, g, b].map((x) => Math.max(0, Math.min(255, x || 0)).toString(16).padStart(2, "0")).join("");
}

export function Editor(props: Props) {
  const { ws, spaceId, screen, css, canWrite } = props;
  const router = useRouter();
  const toast = useToast();
  const frame = useRef<HTMLIFrameElement>(null);
  const port = useRef<MessagePort | null>(null);
  const pendingExports = useRef(new Map<string, (tree: any) => void>());
  const [ready, setReady] = useState(false);
  const [html, setHtml] = useState(screen.html);
  const htmlRef = useRef(html);
  htmlRef.current = html;
  const [base, setBase] = useState({ id: screen.versionId, number: screen.versionNumber });
  const [pending, setPending] = useState<EditOp[]>([]);
  const [undo, setUndo] = useState<{ html: string; op: EditOp }[]>([]);
  const [redo, setRedo] = useState<{ op: EditOp }[]>([]);
  const [sel, setSel] = useState<Selection | null>(null);
  const [viewport, setViewport] = useState<Viewport>(screen.platform === "mobile" ? "mobile" : "desktop");
  const [frameH, setFrameH] = useState(800);
  const [side, setSide] = useState<"inspector" | "layers" | "history">("inspector");
  const [versions, setVersions] = useState(props.versions);
  const [preview, setPreview] = useState<Version | null>(null);
  const [saving, setSaving] = useState(false);
  const [aiRun, setAiRun] = useState<string | null>(null);
  const [shareRun, setShareRun] = useState<string | null>(null);
  const [name, setName] = useState(screen.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  // Mount the frame after hydration so its load event always reaches onLoad.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [stageW, setStageW] = useState(1000);
  const dirty = pending.length > 0;

  // ── Frame protocol ──────────────────────────────────────────────────────────
  const send = useCallback((m: FrameInbound) => { port.current?.postMessage(m); }, []);
  const render = useCallback((h: string) => send({ type: "set", html: h, css }), [send, css]);

  const onFrameMessage = useCallback((e: MessageEvent) => {
    const parsed = FrameOutbound.safeParse(e.data);
    if (!parsed.success) { console.warn("[design-frame] dropped invalid message"); return; }
    const m = parsed.data;
    if (m.type === "ready") {
      if (m.nonce !== props.nonce) { console.warn("[design-frame] nonce mismatch"); return; }
      setReady(true);
    } else if (m.type === "rendered") setFrameH(Math.max(400, m.height));
    else if (m.type === "select") setSel(m.aid ? m : null);
    else if (m.type === "text-commit") applyRef.current({ op: "text", aid: m.aid, value: m.value });
    else if (m.type === "export-result") { pendingExports.current.get(m.requestId)?.(m.tree); pendingExports.current.delete(m.requestId); }
  }, [props.nonce]);

  function onLoad() {
    const ch = new MessageChannel();
    ch.port1.onmessage = onFrameMessage;
    port.current = ch.port1;
    // The only wildcard post: it carries no content, just the private port and the nonce.
    frame.current?.contentWindow?.postMessage({ type: "init", nonce: props.nonce, protocol: "design-frame/1" }, "*", [ch.port2]);
  }
  useEffect(() => {
    if (!ready) return;
    render(htmlRef.current);
    send({ type: "edit-mode", on: canWrite && !preview });
  }, [ready, render, send, canWrite, preview]);
  useEffect(() => () => port.current?.close(), []);

  useEffect(() => {
    if (!stage.current) return;
    const ro = new ResizeObserver(([e]) => setStageW(e.contentRect.width));
    ro.observe(stage.current);
    return () => ro.disconnect();
  }, []);

  // ── Local edits ─────────────────────────────────────────────────────────────
  const apply = useCallback((op: EditOp) => {
    if (!canWrite || preview) return;
    let next: string;
    try { next = applyOpsToHtml(htmlRef.current, [op], parse); }
    catch (e) { toast({ tone: "error", text: e instanceof OpError ? e.message : "That edit could not be applied" }); return; }
    setUndo((u) => [...u, { html: htmlRef.current, op }]);
    setRedo([]);
    setPending((p) => [...p, op]);
    setHtml(next);
    htmlRef.current = next;
    render(next);
    if (op.op === "delete") setSel(null);
    if (op.op === "duplicate" || op.op === "insert") setTimeout(() => send({ type: "select", aid: op.newAid }), 60);
  }, [canWrite, preview, render, send, toast]);
  const applyRef = useRef(apply);
  applyRef.current = apply;

  function doUndo() {
    const last = undo.at(-1);
    if (!last) return;
    setUndo(undo.slice(0, -1));
    setRedo((r) => [...r, { op: last.op }]);
    setPending((p) => p.slice(0, -1));
    setHtml(last.html); htmlRef.current = last.html; render(last.html);
  }
  function doRedo() {
    const last = redo.at(-1);
    if (!last) return;
    setRedo(redo.slice(0, -1));
    const before = htmlRef.current;
    const next = applyOpsToHtml(before, [last.op], parse);
    setUndo((u) => [...u, { html: before, op: last.op }]);
    setPending((p) => [...p, last.op]);
    setHtml(next); htmlRef.current = next; render(next);
  }

  async function refreshVersions() {
    try { setVersions(await api<Version[]>(`/api/v1/w/${ws}/design/screens/${screen.id}/versions`)); } catch { /* keep current list */ }
  }

  async function save(): Promise<boolean> {
    if (!dirty) return true;
    setSaving(true);
    try {
      const r = await api<{ versionId: string; number: number; html: string }>(`/api/v1/w/${ws}/design/screens/${screen.id}/ops`, { body: { baseVersionId: base.id, ops: pending } });
      setBase({ id: r.versionId, number: r.number });
      setPending([]); setUndo([]); setRedo([]);
      setHtml(r.html); htmlRef.current = r.html; render(r.html);
      toast({ tone: "success", text: `Saved as version ${r.number}` });
      refreshVersions();
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.code === "conflict") toast({ tone: "error", text: "Someone saved this screen after you opened it. Reload to continue from their version." });
      else toast({ tone: "error", text: (e as Error).message });
      return false;
    } finally { setSaving(false); }
  }

  async function reloadFromServer() {
    const s = await api<{ screen: any }>(`/api/v1/w/${ws}/design/screens/${screen.id}`);
    setBase({ id: s.screen.current_version_id, number: s.screen.version_number });
    setHtml(s.screen.html); htmlRef.current = s.screen.html; render(s.screen.html);
    setPending([]); setUndo([]); setRedo([]);
    refreshVersions();
  }

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); save(); return; }
      if (typing) return;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); doUndo(); }
      else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) { e.preventDefault(); doRedo(); }
      else if ((e.key === "Delete" || e.key === "Backspace") && sel?.aid) { e.preventDefault(); apply({ op: "delete", aid: sel.aid }); }
      else if (e.key === "Escape") { setSel(null); send({ type: "select", aid: null }); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // ── Exports ─────────────────────────────────────────────────────────────────
  function layerTree(): Promise<any> {
    return new Promise((resolve, reject) => {
      const id = Math.random().toString(36).slice(2, 12);
      pendingExports.current.set(id, resolve);
      send({ type: "export", requestId: id, format: "layer-tree/1" });
      setTimeout(() => { if (pendingExports.current.delete(id)) reject(new Error("The frame did not answer the export request")); }, 5000);
    });
  }
  async function exportAs(format: "aitherly-design" | "html" | "png") {
    try {
      if (dirty && !(await save())) return;
      let body: any;
      if (format === "html") body = { format, screenIds: [screen.id] };
      else {
        const tree = await layerTree();
        body = format === "png"
          ? { format, screenId: screen.id, dataUrl: await renderPng(tree, VIEWPORTS[viewport], frameH) }
          : { format, screens: [{ screenId: screen.id, width: VIEWPORTS[viewport], height: frameH, tree }] };
      }
      const x = await api<{ id: string; file_name: string }>(`/api/v1/w/${ws}/design/spaces/${spaceId}/exports`, { body });
      const a = document.createElement("a"); a.href = `/api/v1/w/${ws}/design/exports/${x.id}`; a.download = x.file_name; a.click();
      toast({ tone: "success", text: `Exported ${x.file_name}` });
    } catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }

  // ── AI edit, share, restore ─────────────────────────────────────────────────
  const [instruction, setInstruction] = useState("");
  async function aiEdit() {
    if (!sel?.aid) return;
    if (dirty && !(await save())) return;
    try {
      const r = await api<{ runId: string }>(`/api/v1/w/${ws}/design/screens/${screen.id}/edit`, { body: { targetAid: sel.aid, instruction }, idempotent: true });
      setAiRun(r.runId);
    } catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }
  async function share() {
    if (dirty && !(await save())) return;
    try { const r = await api<{ runId: string }>(`/api/v1/w/${ws}/design/screens/${screen.id}/share`, { method: "POST", idempotent: true }); setShareRun(r.runId); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }
  async function openVersion(v: Version) {
    if (v.id === base.id) { setPreview(null); render(htmlRef.current); return; }
    const full = await api<{ html: string }>(`/api/v1/w/${ws}/design/screens/${screen.id}/versions/${v.id}`);
    setPreview(v); setSel(null); render(full.html);
  }
  async function restore(v: Version) {
    try {
      const r = await api<{ versionId: string; number: number; html: string }>(`/api/v1/w/${ws}/design/screens/${screen.id}/restore`, { body: { versionId: v.id } });
      setBase({ id: r.versionId, number: r.number }); setPreview(null);
      setHtml(r.html); htmlRef.current = r.html; render(r.html); setPending([]); setUndo([]); setRedo([]);
      toast({ tone: "success", text: `Version ${v.number} restored as version ${r.number}` });
      refreshVersions();
    } catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }
  async function rename() {
    if (name.trim() === screen.name || !name.trim()) return;
    try { await api(`/api/v1/w/${ws}/design/screens/${screen.id}`, { method: "PATCH", body: { name: name.trim() } }); toast({ tone: "success", text: "Screen renamed" }); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }
  async function remove() {
    try { await api(`/api/v1/w/${ws}/design/screens/${screen.id}`, { method: "DELETE" }); router.push(`/w/${ws}/design/${spaceId}`); router.refresh(); }
    catch (e) { toast({ tone: "error", text: (e as Error).message }); }
  }

  const layers = useMemo(() => {
    if (typeof window === "undefined") return [];
    const d = parse(`<div id="r">${html}</div>`);
    return outline(d, d.getElementById("r")!);
  }, [html]);

  const vw = VIEWPORTS[viewport];
  const scale = Math.min(1, (stageW - 32) / vw);
  const st = sel?.styles ?? {};
  const setStyle = (prop: any, value: string) => sel?.aid && apply({ op: "style", aid: sel.aid, prop, value });

  return (
    <div className="-mx-4 -my-6 flex min-h-[calc(100vh-56px)] flex-col sm:-mx-8 sm:-my-8 lg:min-h-screen">
      {/* Top bar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-line bg-paper/95 px-4 py-2 backdrop-blur-sm">
        <Link href={`/w/${ws}/design/${spaceId}`} className="rounded-md p-1.5 text-muted hover:bg-paper-2 hover:text-ink" aria-label="Back to design space"><ArrowLeft size={16} /></Link>
        <div className="flex min-w-0 flex-col">
          <span className="caption truncate">{screen.spaceName}</span>
          <input aria-label="Screen name" value={name} onChange={(e) => setName(e.target.value)} onBlur={rename} disabled={!canWrite} className="w-44 truncate rounded bg-transparent text-sm font-semibold outline-none focus:bg-surface focus:px-1" />
        </div>
        <Badge>v{base.number}</Badge>
        {dirty ? <Badge tone="amber" className="hidden sm:inline-flex">{pending.length} unsaved</Badge> : <span className="caption hidden sm:inline">All changes saved</span>}
        <div className="mx-auto flex items-center gap-1">
          <Segmented label="Viewport" value={viewport} onChange={setViewport} options={[
            { value: "desktop", label: <span className="flex items-center gap-1"><Desktop size={14} /><span className="hidden md:inline">Desktop</span></span> },
            { value: "tablet", label: <span className="flex items-center gap-1"><DeviceTablet size={14} /><span className="hidden md:inline">Tablet</span></span> },
            { value: "mobile", label: <span className="flex items-center gap-1"><DeviceMobile size={14} /><span className="hidden md:inline">Mobile</span></span> },
          ]} />
        </div>
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" onClick={doUndo} disabled={!undo.length} aria-label="Undo" title="Undo (Ctrl+Z)"><ArrowUUpLeft size={16} /></Button>
          <Button size="sm" variant="ghost" onClick={doRedo} disabled={!redo.length} aria-label="Redo" title="Redo (Ctrl+Shift+Z)"><ArrowUUpRight size={16} /></Button>
          <ExportMenu onExport={exportAs} disabled={!ready} />
          {props.canRun && <Button size="sm" variant="secondary" onClick={share} title="Publish a read-only preview on the local site host (needs approval)"><Globe size={15} /><span className="hidden lg:inline">Publish preview</span></Button>}
          {canWrite && <Button size="sm" variant="primary" onClick={save} loading={saving} disabled={!dirty} data-testid="save-screen"><FloppyDisk size={15} />Save</Button>}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Canvas */}
        <div ref={stage} className="relative min-w-0 flex-1 overflow-auto bg-paper-2 p-4" style={{ backgroundImage: "radial-gradient(rgb(26 25 21 / 0.07) 1px, transparent 1px)", backgroundSize: "16px 16px" }}>
          {preview && (
            <div className="sticky top-0 z-10 mx-auto mb-3 flex max-w-xl items-center justify-between gap-3 rounded-xl border border-amber/30 bg-amber-soft px-3 py-2 text-[13px] text-amber shadow-float">
              <span className="flex items-center gap-2"><Eye size={15} />Previewing version {preview.number}</span>
              <span className="flex gap-1.5">{canWrite && <Button size="sm" variant="secondary" onClick={() => restore(preview)}>Restore</Button>}<Button size="sm" variant="ghost" onClick={() => { setPreview(null); render(htmlRef.current); }}><X size={14} />Close</Button></span>
            </div>
          )}
          <div className="mx-auto origin-top transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]" style={{ width: vw * scale, height: Math.max(600, frameH) * scale }}>
            <div className="overflow-hidden rounded-lg border border-line-strong bg-surface shadow-float" style={{ width: vw, transform: `scale(${scale})`, transformOrigin: "top left" }}>
              {mounted && <iframe ref={frame} title={`${name} canvas`} srcDoc={props.srcdoc} sandbox="allow-scripts" onLoad={onLoad} className="block w-full border-0" style={{ height: Math.max(600, frameH) }} data-testid="design-frame" data-ready={ready ? "true" : "false"} />}
            </div>
          </div>
          {!ready && <div className="absolute inset-0 flex items-center justify-center"><div className="skeleton h-64 w-[min(640px,80%)]" /></div>}
          <p className="caption mt-3 text-center">{canWrite && !preview ? <>Click to select · double-click text to edit · <kbd className="mono">Del</kbd> removes · <kbd className="mono">Ctrl+S</kbd> saves</> : "Read only"}</p>
        </div>

        {/* Side panel */}
        <aside className="flex w-full shrink-0 flex-col border-t border-line bg-surface lg:w-[320px] lg:border-l lg:border-t-0">
          <div className="flex border-b border-line px-2 pt-2">
            {([["inspector", "Inspect", <SlidersHorizontal key="i" size={14} />], ["layers", "Layers", <Stack key="l" size={14} />], ["history", "History", <ClockCounterClockwise key="h" size={14} />]] as const).map(([k, label, icon]) => (
              <button key={k} type="button" onClick={() => setSide(k)} aria-pressed={side === k} className={cx("-mb-px flex flex-1 items-center justify-center gap-1.5 border-b-2 pb-2 text-[13px] transition-colors", side === k ? "border-ink font-medium text-ink" : "border-transparent text-muted hover:text-ink")}>{icon}{label}</button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto">
            {side === "inspector" && (
              sel?.aid ? (
                <div className="flex flex-col divide-y divide-line">
                  <div className="flex items-center justify-between gap-2 px-4 py-3">
                    <div className="flex items-center gap-2"><Badge tone="ink">{sel.tag}</Badge><span className="mono text-[11px] text-faint">{sel.aid}</span></div>
                    {canWrite && <div className="flex gap-0.5">
                      <IconBtn label="Move up" onClick={() => apply({ op: "move", aid: sel.aid!, direction: "up" })}><ArrowUp size={15} /></IconBtn>
                      <IconBtn label="Move down" onClick={() => apply({ op: "move", aid: sel.aid!, direction: "down" })}><ArrowDown size={15} /></IconBtn>
                      <IconBtn label="Duplicate" onClick={() => apply({ op: "duplicate", aid: sel.aid!, newAid: makeAid() })}><Copy size={15} /></IconBtn>
                      <IconBtn label="Delete" danger onClick={() => apply({ op: "delete", aid: sel.aid! })}><Trash size={15} /></IconBtn>
                    </div>}
                  </div>
                  {sel.editableText && (
                    <Group title="Text">
                      <Textarea key={sel.aid + (sel.text ?? "")} defaultValue={sel.text} rows={3} disabled={!canWrite} aria-label="Text content"
                        onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== sel.text) apply({ op: "text", aid: sel.aid!, value: v }); }} data-testid="inspector-text" />
                      <span className="caption">Applies when you leave the field. You can also double-click text on the canvas.</span>
                    </Group>
                  )}
                  <Group title="Typography">
                    <div className="grid grid-cols-2 gap-2">
                      <Labeled label="Size"><Select value={FONT_SIZES.includes(st["font-size"]) ? st["font-size"] : ""} disabled={!canWrite} onChange={(e) => setStyle("font-size", e.target.value)}><option value="">{st["font-size"] ?? "–"}</option>{FONT_SIZES.map((s) => <option key={s}>{s}</option>)}</Select></Labeled>
                      <Labeled label="Weight"><Select value={st["font-weight"] ?? ""} disabled={!canWrite} onChange={(e) => setStyle("font-weight", e.target.value)}>{["400", "500", "600", "700"].map((w) => <option key={w}>{w}</option>)}</Select></Labeled>
                    </div>
                    <div className="flex items-center gap-2">
                      <ColorField label="Text colour" value={toHex(st.color)} disabled={!canWrite} onChange={(v) => setStyle("color", v)} />
                      <Segmented label="Alignment" value={(["left", "center", "right"].includes(st["text-align"]) ? st["text-align"] : "left") as "left"} onChange={(v) => setStyle("text-align", v)} options={[{ value: "left", label: "L" }, { value: "center", label: "C" }, { value: "right", label: "R" }] as any} />
                    </div>
                  </Group>
                  <Group title="Box">
                    <ColorField label="Background" value={toHex(st["background-color"])} disabled={!canWrite} onChange={(v) => setStyle("background-color", v)} />
                    <div className="grid grid-cols-3 gap-2">
                      <Labeled label="Padding"><Select disabled={!canWrite} value={SPACE.includes(st.padding) ? st.padding : ""} onChange={(e) => setStyle("padding", e.target.value)}><option value="">–</option>{SPACE.map((s) => <option key={s}>{s}</option>)}</Select></Labeled>
                      <Labeled label="Gap"><Select disabled={!canWrite} value={SPACE.includes(st.gap) ? st.gap : ""} onChange={(e) => setStyle("gap", e.target.value)}><option value="">–</option>{SPACE.map((s) => <option key={s}>{s}</option>)}</Select></Labeled>
                      <Labeled label="Radius"><Select disabled={!canWrite} value={RADII.includes(st["border-radius"]) ? st["border-radius"] : ""} onChange={(e) => setStyle("border-radius", e.target.value)}><option value="">–</option>{RADII.map((s) => <option key={s}>{s}</option>)}</Select></Labeled>
                    </div>
                    <Labeled label="Margin"><Select disabled={!canWrite} value={SPACE.includes(st.margin) ? st.margin : ""} onChange={(e) => setStyle("margin", e.target.value)}><option value="">–</option>{SPACE.map((s) => <option key={s}>{s}</option>)}</Select></Labeled>
                  </Group>
                  {(sel.tag === "i" || layers.find((l) => l.aid === sel.aid)?.label.startsWith("icon")) && (
                    <Group title="Icon">
                      <div className="grid grid-cols-8 gap-1">{props.icons.map((n) => <button key={n} type="button" title={n} disabled={!canWrite} onClick={() => apply({ op: "icon", aid: sel.aid!, value: n })} className="mono truncate rounded border border-line px-0.5 py-1 text-[9px] text-muted hover:border-spruce hover:text-ink">{n.slice(0, 6)}</button>)}</div>
                    </Group>
                  )}
                  {canWrite && (
                    <Group title="Insert after">
                      <div className="grid grid-cols-3 gap-1.5">{(["heading", "paragraph", "button", "image", "card", "divider"] as const).map((k) => (
                        <Button key={k} size="sm" variant="secondary" onClick={() => apply({ op: "insert", after: sel.aid!, kind: k, newAid: makeAid() })}><Plus size={12} />{k}</Button>))}</div>
                    </Group>
                  )}
                  {props.canRun && (
                    <Group title={<span className="flex items-center gap-2">AI edit <Provenance kind="ai_generated" /></span>}>
                      <Input value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder="Make it shorter and more direct" maxLength={500} />
                      <Button size="sm" variant="accent" onClick={aiEdit} disabled={instruction.trim().length < 3}><MagicWand size={14} />Rewrite this element · 2 cr</Button>
                      {aiRun && <RunLive ws={ws} runId={aiRun} title="Copy editor" compact onDone={(s) => { if (s === "succeeded") reloadFromServer(); }} />}
                    </Group>
                  )}
                  <details className="px-4 py-3"><summary className="cursor-pointer text-[12px] text-muted">Advanced: classes</summary>
                    <ClassField key={sel.aid} aid={sel.aid} html={html} disabled={!canWrite} onApply={(v) => apply({ op: "class", aid: sel.aid!, value: v })} />
                  </details>
                </div>
              ) : (
                <div className="flex flex-col items-start gap-3 p-5 text-[13px] text-muted">
                  <Cursor size={20} className="text-faint" />
                  <p>Select an element on the canvas or in Layers to edit its text, style and position.</p>
                  <p className="flex items-center gap-1.5"><TextT size={14} />Double-click any text to edit it in place.</p>
                </div>
              )
            )}
            {side === "layers" && (
              <ul className="flex flex-col p-2" aria-label="Layers">
                {layers.map((l) => (
                  <li key={l.aid}>
                    <button type="button" onClick={() => send({ type: "select", aid: l.aid })} className={cx("flex w-full items-center gap-2 rounded-md py-1 pr-2 text-left text-[12.5px] transition-colors", sel?.aid === l.aid ? "bg-spruce-soft text-spruce-ink" : "text-ink-2 hover:bg-paper-2")} style={{ paddingLeft: 8 + l.depth * 12 }}>
                      <span className="mono shrink-0 text-[10.5px] text-faint">{l.tag}</span><span className="truncate">{l.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {side === "history" && (
              <div className="flex flex-col gap-2 p-3">
                {dirty && <p className="rounded-lg bg-amber-soft px-3 py-2 text-[12.5px] text-amber">You have {pending.length} unsaved change{pending.length > 1 ? "s" : ""}. Undo covers them; saved work is restored from versions below.</p>}
                <ol className="flex flex-col gap-1">
                  {versions.map((v) => (
                    <li key={v.id}>
                      <button type="button" onClick={() => openVersion(v)} className={cx("flex w-full flex-col rounded-lg border px-3 py-2 text-left transition-colors", v.id === base.id ? "border-line-strong bg-surface-2" : preview?.id === v.id ? "border-amber/40 bg-amber-soft/50" : "border-transparent hover:bg-paper-2")}>
                        <span className="flex items-center justify-between text-[13px] font-medium">Version {v.number}{v.id === base.id && <Badge tone="spruce">current</Badge>}</span>
                        <span className="caption">{v.note || v.source} · {timeAgo(v.created_at)}{v.author ? ` · ${v.author.split(" ")[0]}` : ""}</span>
                      </button>
                    </li>
                  ))}
                </ol>
                {canWrite && <Button size="sm" variant="danger" className="mt-4 self-start" onClick={() => setConfirmDelete(true)}><Trash size={14} />Delete screen</Button>}
              </div>
            )}
          </div>
          {shareRun && <div className="border-t border-line p-3"><RunLive ws={ws} runId={shareRun} title="Preview publisher" compact /></div>}
        </aside>
      </div>
      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete this screen?" description="The screen and its version history are removed. Exports already downloaded are not affected."
        footer={<><Button variant="ghost" onClick={() => setConfirmDelete(false)}>Keep it</Button><Button variant="danger" onClick={remove}><Trash size={14} />Delete screen</Button></>}>
        <p className="text-sm text-ink-2">{name} · {versions.length} version{versions.length === 1 ? "" : "s"}</p>
      </Dialog>
    </div>
  );
}

function Group({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return <div className="flex flex-col gap-2.5 px-4 py-3"><div className="eyebrow">{title}</div>{children}</div>;
}
function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1"><span className="caption">{label}</span>{children}</label>;
}
function IconBtn({ label, onClick, children, danger }: { label: string; onClick: () => void; children: React.ReactNode; danger?: boolean }) {
  return <button type="button" aria-label={label} title={label} onClick={onClick} className={cx("rounded-md p-1.5 text-muted transition-colors", danger ? "hover:bg-danger-soft hover:text-danger" : "hover:bg-paper-2 hover:text-ink")}>{children}</button>;
}
function ColorField({ label, value, onChange, disabled }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <label className="flex flex-1 items-center gap-2 rounded-lg border border-line-strong px-2 py-1.5">
      <input type="color" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} aria-label={label} className="size-5 cursor-pointer border-0 bg-transparent p-0" />
      <span className="flex flex-col"><span className="text-[11px] text-muted">{label}</span><span className="mono text-[11.5px]">{value}</span></span>
    </label>
  );
}
function ClassField({ aid, html, onApply, disabled }: { aid: string; html: string; onApply: (v: string) => void; disabled?: boolean }) {
  const current = useMemo(() => parse(html).querySelector(`[data-aid="${aid}"]`)?.getAttribute("class") ?? "", [aid, html]);
  const [v, setV] = useState(current);
  return <div className="mt-2 flex gap-2"><Input value={v} onChange={(e) => setV(e.target.value)} disabled={disabled} className="mono text-[12px]" aria-label="Classes" /><Button size="sm" variant="secondary" disabled={disabled || v === current} onClick={() => onApply(v)}>Apply</Button></div>;
}

function ExportMenu({ onExport, disabled }: { onExport: (f: "aitherly-design" | "html" | "png") => void; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <Button size="sm" variant="secondary" onClick={() => setOpen((o) => !o)} disabled={disabled} aria-expanded={open} data-testid="export-menu"><DownloadSimple size={15} /><span className="hidden lg:inline">Export</span></Button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-1 w-64 rounded-xl border border-line bg-surface p-1 shadow-float animate-fade" onMouseLeave={() => setOpen(false)}>
          {([["aitherly-design", "Design JSON", ".aitherly-design.json · layer-tree/1, for Figma import"], ["html", "HTML and CSS", "Standalone file, no scripts"], ["png", "PNG image", "Rendered from the layer tree"]] as const).map(([f, t, d]) => (
            <button key={f} type="button" onClick={() => { setOpen(false); onExport(f); }} className="flex w-full flex-col rounded-lg px-3 py-2 text-left hover:bg-paper-2" data-testid={`export-${f}`}>
              <span className="text-[13px] font-medium">{t}</span><span className="caption">{d}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Draws a layer-tree/1 document onto a canvas (approximate: boxes, borders, text, icons). */
async function renderPng(tree: any, width: number, height: number): Promise<string> {
  const c = document.createElement("canvas");
  c.width = width; c.height = Math.min(height, 6000);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, c.width, c.height);
  const rgba = (k: any) => `rgba(${Math.round(k.r * 255)},${Math.round(k.g * 255)},${Math.round(k.b * 255)},${k.a})`;
  const svgs: { n: any; img: HTMLImageElement }[] = [];
  const collect = (n: any) => { if (n.type === "SVG" && n.svg) { const img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(n.svg.replace(/currentColor/g, "#2F6B57")); svgs.push({ n, img }); } (n.children ?? []).forEach(collect); };
  collect(tree);
  await Promise.all(svgs.map((s) => s.img.decode().catch(() => undefined)));
  const box = (n: any) => {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(n.x, n.y, n.width, n.height, Math.min(n.radius ?? 0, n.height / 2)); else ctx.rect(n.x, n.y, n.width, n.height);
  };
  const draw = (n: any) => {
    if (n.fills?.length) { box(n); ctx.fillStyle = rgba(n.fills[0].color); ctx.fill(); }
    if (n.strokes?.length) { box(n); ctx.strokeStyle = rgba(n.strokes[0].color); ctx.lineWidth = n.strokes[0].weight; ctx.stroke(); }
    if (n.type === "TEXT" && n.text) {
      const t = n.text;
      ctx.fillStyle = rgba(t.color); ctx.font = `${t.fontWeight} ${t.fontSize}px ${t.fontFamily}, system-ui, sans-serif`; ctx.textBaseline = "top";
      const words = t.characters.split(" "); let line = ""; let y = n.y + Math.max(0, (t.lineHeight - t.fontSize) / 2);
      const flush = (s: string) => { const w = ctx.measureText(s).width; const x = t.align === "center" ? n.x + (n.width - w) / 2 : t.align === "right" ? n.x + n.width - w : n.x; ctx.fillText(s, x, y); y += t.lineHeight; };
      for (const w of words) { const test = line ? `${line} ${w}` : w; if (ctx.measureText(test).width > n.width + 1 && line) { flush(line); line = w; } else line = test; }
      if (line) flush(line);
    }
    if (n.type === "SVG") { const s = svgs.find((x) => x.n === n); if (s) ctx.drawImage(s.img, n.x, n.y, n.width, n.height); }
    (n.children ?? []).forEach(draw);
  };
  draw(tree);
  return c.toDataURL("image/png");
}
