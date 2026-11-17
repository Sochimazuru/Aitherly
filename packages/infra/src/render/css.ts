/**
 * Screen stylesheet compiled from design-system tokens. Generated screens use this small
 * class vocabulary instead of a utility runtime, so neither the editor frame nor public
 * pages need any third-party script (design-engine §4, documented deviation from Tailwind).
 */
import type { DesignTokens } from "@aitherly/contracts";

export const DEFAULT_TOKENS: DesignTokens = {
  colors: { background: "#FBFAF7", surface: "#FFFFFF", text: "#1C1B18", muted: "#6B6960", primary: "#1C1B18", primaryText: "#FBFAF7", accent: "#2F6B57", border: "#E4E1D8" },
  fonts: { heading: "Geist", body: "Geist" },
  radius: 10,
  spacing: 8,
};

const stack = (f: string) =>
  f === "Georgia" ? "Georgia, 'Times New Roman', serif"
  : f === "System" ? "system-ui, -apple-system, 'Segoe UI', sans-serif"
  : `'${f}', system-ui, -apple-system, 'Segoe UI', sans-serif`;

export function screenCss(t: DesignTokens): string {
  const c = t.colors;
  const s = t.spacing;
  const r = t.radius;
  return `
:root{--bg:${c.background};--surface:${c.surface};--text:${c.text};--muted:${c.muted};--primary:${c.primary};--on-primary:${c.primaryText};--accent:${c.accent};--border:${c.border};--r:${r}px;--s:${s}px;--fh:${stack(t.fonts.heading)};--fb:${stack(t.fonts.body)}}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:var(--bg);color:var(--text);font-family:var(--fb);font-size:16px;line-height:1.5;-webkit-font-smoothing:antialiased}
.screen{min-height:100vh;display:flex;flex-direction:column}
.container{width:100%;max-width:1120px;margin:0 auto;padding:0 calc(var(--s)*3)}
.nav{display:flex;align-items:center;justify-content:space-between;gap:calc(var(--s)*2);padding:calc(var(--s)*2.5) calc(var(--s)*3);border-bottom:1px solid var(--border);background:var(--surface)}
.brand{display:flex;align-items:center;gap:var(--s);font-family:var(--fh);font-weight:600;font-size:17px;letter-spacing:-.01em}
.nav-links{display:flex;gap:calc(var(--s)*3);font-size:14px;color:var(--muted)}
.nav-links a,.nav-links span{color:inherit;text-decoration:none}
.section{padding:calc(var(--s)*9) 0}
.section-tight{padding:calc(var(--s)*5) 0}
.section-alt{background:var(--surface);border-top:1px solid var(--border);border-bottom:1px solid var(--border)}
.hero{padding:calc(var(--s)*12) 0 calc(var(--s)*9)}
.eyebrow{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--accent)}
.h1{font-family:var(--fh);font-size:clamp(34px,5vw,56px);line-height:1.05;letter-spacing:-.025em;font-weight:600;text-wrap:balance}
.h2{font-family:var(--fh);font-size:clamp(26px,3.4vw,36px);line-height:1.12;letter-spacing:-.02em;font-weight:600;text-wrap:balance}
.h3{font-family:var(--fh);font-size:19px;line-height:1.3;font-weight:600;letter-spacing:-.01em}
.lead{font-size:18px;line-height:1.6;color:var(--muted);max-width:620px;text-wrap:pretty}
.body{font-size:15px;line-height:1.6;color:var(--muted);text-wrap:pretty}
.muted{color:var(--muted)}
.small{font-size:13px;line-height:1.45}
.row{display:flex;align-items:center;gap:calc(var(--s)*1.5);flex-wrap:wrap}
.stack{display:flex;flex-direction:column;gap:calc(var(--s)*2)}
.stack-lg{display:flex;flex-direction:column;gap:calc(var(--s)*4)}
.grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:calc(var(--s)*3)}
.grid-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:calc(var(--s)*3)}
.grid-4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:calc(var(--s)*2)}
.split{display:grid;grid-template-columns:1.1fr .9fr;gap:calc(var(--s)*6);align-items:center}
.card{background:var(--surface);border:1px solid var(--border);border-radius:var(--r);padding:calc(var(--s)*3)}
.card-flat{background:var(--bg);border-radius:var(--r);padding:calc(var(--s)*3)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:10px 16px;border-radius:calc(var(--r) - 2px);font-size:15px;font-weight:600;border:1px solid transparent;text-decoration:none;cursor:pointer;font-family:var(--fb)}
.btn-primary{background:var(--primary);color:var(--on-primary)}
.btn-secondary{background:var(--surface);color:var(--text);border-color:var(--border)}
.btn-ghost{background:transparent;color:var(--text)}
.badge{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:600;background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--accent)}
.pill{display:inline-flex;padding:3px 9px;border-radius:999px;font-size:12px;border:1px solid var(--border);color:var(--muted)}
.input{width:100%;padding:11px 14px;border:1px solid var(--border);border-radius:calc(var(--r) - 2px);background:var(--surface);color:var(--text);font:inherit;font-size:15px}
.field{display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:500}
.stat{display:flex;flex-direction:column;gap:4px}
.stat-value{font-family:var(--fh);font-size:30px;font-weight:600;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.stat-label{font-size:13px;color:var(--muted)}
.list{display:flex;flex-direction:column;gap:12px;list-style:none}
.list li{display:flex;gap:10px;align-items:flex-start}
.divider{border:0;border-top:1px solid var(--border);margin:calc(var(--s)*2) 0}
.media{width:100%;aspect-ratio:4/3;border-radius:var(--r);background:color-mix(in srgb,var(--accent) 10%,var(--surface));border:1px solid var(--border);display:flex;align-items:center;justify-content:center;color:var(--accent)}
.media-wide{aspect-ratio:16/9}
.avatar{width:40px;height:40px;border-radius:999px;background:color-mix(in srgb,var(--accent) 18%,var(--surface));display:inline-flex;align-items:center;justify-content:center;font-weight:600;font-size:14px;color:var(--accent)}
.icon{display:inline-flex;width:40px;height:40px;border-radius:calc(var(--r) - 2px);align-items:center;justify-content:center;background:color-mix(in srgb,var(--accent) 10%,transparent);color:var(--accent)}
.icon-sm{display:inline-flex;color:var(--accent)}
i[data-icon]{display:inline-flex;font-style:normal;line-height:0}
.price{font-family:var(--fh);font-size:40px;font-weight:600;letter-spacing:-.02em}
.table{width:100%;border-collapse:collapse;font-size:14px}
.table th{text-align:left;font-weight:600;color:var(--muted);font-size:12px;text-transform:uppercase;letter-spacing:.04em;padding:10px 12px;border-bottom:1px solid var(--border)}
.table td{padding:12px;border-bottom:1px solid var(--border)}
.footer{padding:calc(var(--s)*5) 0;border-top:1px solid var(--border);color:var(--muted);font-size:13px;margin-top:auto}
.tab-bar{display:flex;justify-content:space-around;padding:10px 0 14px;border-top:1px solid var(--border);background:var(--surface);font-size:11px;color:var(--muted)}
.tab-bar span{display:flex;flex-direction:column;align-items:center;gap:4px}
.app-bar{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;background:var(--surface);border-bottom:1px solid var(--border)}
/* Extended vocabulary (design pipeline v2): layouts, product UI and content patterns. */
.hero-center{text-align:center;display:flex;flex-direction:column;align-items:center}
.hero-center .lead{margin-left:auto;margin-right:auto}
.section-ink{background:var(--text);color:var(--bg)}
.section-ink .muted,.section-ink .body,.section-ink .lead{color:color-mix(in srgb,var(--bg) 72%,transparent)}
.section-accent{background:color-mix(in srgb,var(--accent) 8%,var(--bg))}
.display{font-family:var(--fh);font-size:clamp(40px,6.4vw,76px);line-height:1;letter-spacing:-.035em;font-weight:600;text-wrap:balance}
.kicker{font-size:14px;color:var(--muted)}
.grid-auto{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:calc(var(--s)*3)}
.bento{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:calc(var(--s)*2)}
.span-2{grid-column:span 2}.span-3{grid-column:span 3}.span-4{grid-column:span 4}.span-6{grid-column:span 6}
.card-raised{background:var(--surface);border:1px solid var(--border);border-radius:var(--r);padding:calc(var(--s)*3);box-shadow:0 1px 2px rgb(0 0 0/.04),0 12px 32px -16px rgb(0 0 0/.18)}
.card-feature{display:flex;flex-direction:column;gap:calc(var(--s)*1.5)}
.window{border:1px solid var(--border);border-radius:calc(var(--r) + 4px);background:var(--surface);overflow:hidden;box-shadow:0 30px 60px -30px rgb(0 0 0/.35)}
.window-bar{display:flex;gap:6px;padding:10px 14px;border-bottom:1px solid var(--border);background:var(--bg)}
.window-bar span{width:9px;height:9px;border-radius:999px;background:var(--border)}
.app-shell{display:grid;grid-template-columns:220px minmax(0,1fr);min-height:520px}
.sidebar{display:flex;flex-direction:column;gap:4px;padding:calc(var(--s)*2);border-right:1px solid var(--border);background:var(--bg)}
.sidebar-link{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:calc(var(--r) - 4px);font-size:14px;color:var(--muted)}
.sidebar-link.active{background:var(--surface);color:var(--text);font-weight:600;box-shadow:inset 2px 0 0 var(--accent)}
.main{padding:calc(var(--s)*3);display:flex;flex-direction:column;gap:calc(var(--s)*3);min-width:0}
.toolbar{display:flex;align-items:center;justify-content:space-between;gap:calc(var(--s)*2);flex-wrap:wrap}
.kpi{display:flex;flex-direction:column;gap:6px;padding:calc(var(--s)*2.5);border:1px solid var(--border);border-radius:var(--r);background:var(--surface)}
.kpi-value{font-family:var(--fh);font-size:26px;font-weight:600;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.trend-up{color:var(--accent);font-size:12px;font-weight:600}.trend-down{color:#B4532A;font-size:12px;font-weight:600}
.chart{display:flex;align-items:flex-end;gap:8px;height:160px;padding-top:calc(var(--s)*2);border-bottom:1px solid var(--border)}
.bar{flex:1;border-radius:6px 6px 0 0;background:color-mix(in srgb,var(--accent) 70%,var(--surface));min-height:4px}
.bar-muted{background:color-mix(in srgb,var(--text) 12%,var(--surface))}
.progress{height:8px;border-radius:999px;background:color-mix(in srgb,var(--text) 8%,transparent);overflow:hidden}
.progress-fill{height:100%;border-radius:999px;background:var(--accent)}
.steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:calc(var(--s)*3);counter-reset:step}
.step{display:flex;flex-direction:column;gap:8px}
.step-num{display:inline-flex;width:32px;height:32px;align-items:center;justify-content:center;border-radius:999px;border:1px solid var(--border);font-weight:600;font-size:14px;background:var(--surface)}
.tier{display:flex;flex-direction:column;gap:calc(var(--s)*2);padding:calc(var(--s)*3.5);border:1px solid var(--border);border-radius:calc(var(--r) + 2px);background:var(--surface)}
.tier-featured{border-color:var(--primary);box-shadow:0 0 0 1px var(--primary),0 24px 48px -28px rgb(0 0 0/.35)}
.check{display:flex;gap:10px;align-items:flex-start;font-size:14px}
.quote{display:flex;flex-direction:column;gap:calc(var(--s)*2);padding:calc(var(--s)*3);border-left:3px solid var(--accent);background:var(--surface);border-radius:0 var(--r) var(--r) 0}
.placeholder-note{font-size:11px;color:var(--muted);font-style:italic}
.logo-strip{display:flex;flex-wrap:wrap;gap:calc(var(--s)*4);align-items:center;justify-content:center;color:var(--muted);font-weight:600;letter-spacing:.02em}
.faq-item{display:flex;flex-direction:column;gap:6px;padding:calc(var(--s)*2) 0;border-bottom:1px solid var(--border)}
.cta-band{display:flex;align-items:center;justify-content:space-between;gap:calc(var(--s)*3);flex-wrap:wrap;padding:calc(var(--s)*5);border-radius:calc(var(--r) + 6px);background:var(--primary);color:var(--on-primary)}
.cta-band .body,.cta-band .lead{color:color-mix(in srgb,var(--on-primary) 78%,transparent)}
.cta-band .btn-primary{background:var(--on-primary);color:var(--primary)}
.chip{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;border:1px solid var(--border);background:var(--surface);font-size:13px}
.chip.active{background:var(--text);color:var(--bg);border-color:var(--text)}
.listing{display:flex;flex-direction:column;gap:10px}
.listing .media{aspect-ratio:4/3}
.meta{display:flex;gap:12px;flex-wrap:wrap;font-size:13px;color:var(--muted)}
.menu-item{display:flex;justify-content:space-between;gap:calc(var(--s)*2);padding:calc(var(--s)*1.75) 0;border-bottom:1px dashed var(--border)}
.timeline{display:flex;flex-direction:column;gap:calc(var(--s)*2);border-left:2px solid var(--border);padding-left:calc(var(--s)*2.5)}
.alert{display:flex;gap:10px;padding:12px 14px;border-radius:calc(var(--r) - 2px);background:color-mix(in srgb,var(--accent) 8%,var(--surface));border:1px solid color-mix(in srgb,var(--accent) 25%,var(--border));font-size:14px}
.form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:calc(var(--s)*2)}
.empty{display:flex;flex-direction:column;align-items:center;gap:10px;padding:calc(var(--s)*6);text-align:center;border:1px dashed var(--border);border-radius:var(--r);color:var(--muted)}
.table-wrap{overflow-x:auto;border:1px solid var(--border);border-radius:var(--r);background:var(--surface)}
.status{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600}
.status::before{content:"";width:7px;height:7px;border-radius:999px;background:currentColor}
.status-ok{color:var(--accent)}.status-wait{color:#B07A12}.status-off{color:var(--muted)}
@media (max-width:960px){.app-shell{grid-template-columns:1fr}.sidebar{flex-direction:row;overflow-x:auto;border-right:0;border-bottom:1px solid var(--border)}.bento{grid-template-columns:repeat(2,minmax(0,1fr))}.span-3,.span-4,.span-6{grid-column:span 2}}
@media (max-width:760px){.grid-2,.grid-3,.grid-4,.split,.form-grid{grid-template-columns:1fr}.nav-links{display:none}.hero{padding:calc(var(--s)*7) 0 calc(var(--s)*6)}.section{padding:calc(var(--s)*6) 0}.bento{grid-template-columns:1fr}.span-2,.span-3,.span-4,.span-6{grid-column:span 1}.cta-band{padding:calc(var(--s)*3)}.chart{height:120px}}
`.trim();
}
