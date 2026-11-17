#!/usr/bin/env node
// Writes deploy/production/release-manifest.json for the current HEAD: the exact commit `pnpm release:production`
// will promote, the branches, the migrations and their checksums, and the verification recorded on that commit.
//   node scripts/release-manifest.mjs --verified "typecheck=14/14 pass" --verified "unit=86 pass" ...
// Commit the manifest on its own; the release accepts HEAD = release commit + only this file.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" }).stdout.trim();
if (git("status", "--porcelain", "--untracked-files=no").split("\n").some((l) => l && !l.endsWith(" .gitignore"))) { console.error("Commit tracked changes first."); process.exit(1); }
const verification = {};
process.argv.forEach((a, i) => { if (a === "--verified") { const [k, ...v] = process.argv[i + 1].split("="); verification[k] = v.join("="); } });
const migrations = readdirSync(join(root, "db/migrations")).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort()
  .map((f) => ({ file: f, sha256: createHash("sha256").update(readFileSync(join(root, "db/migrations", f))).digest("hex") }));
const manifest = {
  release_commit: git("rev-parse", "HEAD"), source_branch: git("branch", "--show-current"), target_branch: "main",
  includes: { staging: git("rev-parse", "origin/staging"), main: git("rev-parse", "origin/main") },
  created_at: new Date().toISOString(),
  production: { origin: "https://app.theaitherly.com", supabase_project: "aitherly-production (cgavsbzsvwvbpsjdmjef)", payments: "paystack live", webhook: "https://app.theaitherly.com/api/v1/billing/webhooks/paystack" },
  staging: { supabase_project: "aitherly-staging (jbjhkvvuhrxdzegmdeuo)", payments: "test/mock only" },
  migrations, production_pending_expected: ["0024_payment_mode_transition.sql"],
  deployment_sequence: ["backup (encrypted, verified)", "migrations + payment marker test→live", "Vercel Production + Render worker env: Paystack live", "git push <commit>:main (fast-forward)", "Vercel production deployment (1)", "Render worker + site host deploy at commit", "verify domain, health, payment readiness, webhook"],
  verification,
};
writeFileSync(join(root, "deploy/production/release-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`release-manifest.json written for ${manifest.release_commit.slice(0, 7)} (${manifest.source_branch}).`);
