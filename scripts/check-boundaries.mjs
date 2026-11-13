// Enforces the dependency rules from architecture/proposed-repository-structure.md:
//  - packages/core and packages/infra never import product modules;
//  - a module imports another module only through its public surface;
//  - only the web app, worker, platform, db scripts and tests import modules;
//  - no client component imports server-only packages.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
const root = new URL("..", import.meta.url).pathname;
const errors = [];
const walk = (d, out = []) => { for (const f of readdirSync(d)) { if (["node_modules", ".next", "dist"].includes(f) || f.startsWith(".")) continue; const p = join(d, f); if (statSync(p).isDirectory()) walk(p, out); else if (/\.(ts|tsx|mjs)$/.test(f)) out.push(p); } return out; };
const files = ["packages", "modules", "apps"].flatMap((d) => walk(join(root, d)));
for (const f of files) {
  const rel = relative(root, f);
  const src = readFileSync(f, "utf8");
  const imports = [...src.matchAll(/(?:import|export)[^"']*?from\s+["']([^"']+)["']/g)].map((m) => m[1]);
  for (const imp of imports) {
    if (/^packages\/(core|infra|db|config|contracts)\//.test(rel) && imp.startsWith("@aitherly/module-")) errors.push(`${rel}: core/infra must not import ${imp}`);
    if (/^modules\//.test(rel) && /^@aitherly\/module-[a-z]+\/(?!client$).+/.test(imp)) errors.push(`${rel}: modules may only import another module's public surface (${imp})`);
    if (/^modules\/([a-z-]+)\//.test(rel) && imp.startsWith("../../") && imp.includes("modules/")) errors.push(`${rel}: relative cross-module import ${imp}`);
  }
  if (/^apps\/web\//.test(rel) && /^["']use client["']/.test(src.trimStart())) {
    for (const imp of imports) {
      if (["@aitherly/db", "@aitherly/core", "@aitherly/infra", "@aitherly/platform", "pg", "@aitherly/config"].includes(imp) || /^@aitherly\/module-[a-z]+$/.test(imp)) errors.push(`${rel}: client component imports server package ${imp}`);
    }
  }
  if (/sk-[A-Za-z0-9]{20,}|sk_(test|live)_[A-Za-z0-9]{20,}|pk_(test|live)_[A-Za-z0-9]{20,}|FLWSECK|AIza[0-9A-Za-z_-]{30,}/.test(src) && !/\.test\.|e2e|mock|gateway|settings-client|vault/.test(rel)) errors.push(`${rel}: looks like an API key in source`);
}
for (const name of ["VisionPeek", "Prospo"]) {
  for (const f of files) if (readFileSync(f, "utf8").includes(name)) errors.push(`${relative(root, f)}: source product name "${name}" must not appear in Aitherly code (brief §11)`);
}
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log(`boundaries ok (${files.length} files)`);
