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
@media (max-width:760px){.grid-2,.grid-3,.grid-4,.split{grid-template-columns:1fr}.nav-links{display:none}.hero{padding:calc(var(--s)*7) 0 calc(var(--s)*6)}.section{padding:calc(var(--s)*6) 0}}
`.trim();
}
