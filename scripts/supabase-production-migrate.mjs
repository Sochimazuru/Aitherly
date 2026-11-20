// Forward migration of Supabase "aitherly-production" (cgavsbzsvwvbpsjdmjef) after the bootstrap.
// Run by the OWNER in their own interactive terminal; every secret is typed at a hidden prompt.
//
//   node scripts/supabase-production-migrate.mjs --backup <path/to/backup.dump.gpg>     production
//   node scripts/supabase-production-migrate.mjs --target staging                      staging (backup optional)
//   node scripts/supabase-production-migrate.mjs --backup <file> --payment-mode live    production: also move the payment
//        marker test → live with billing.transition_payment_mode (0024): audited, nothing deleted, test subscriptions
//        run to the end of their period. Shown read-only first; needs a second typed confirmation ("LIVE").
//
// Order: repository guards (db/ committed; every migration file and the runner match the checksums
// pinned below) → Management API identity checks → hidden postgres password → TLS-verified read-only
// preflight: the applied history must be exactly a prefix of the pinned list → backup gate: the given
// backup must verify (SHA-256 against its manifest), be at most 24 hours old and record exactly the
// migration history the database has now → typed confirmation listing each pending file → the existing
// runner (db/migrate.ts; each file in its own transaction, login passwords untouched) → read-only
// verification → result file without secrets.
//
// It never resets, seeds, drops or repairs anything and never reruns a failed file. The target is
// fixed in this file. If a migration fails, earlier files stay applied: do not rerun, see the runbook.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { root } from "./env.mjs";
import { checkProject, fail, makeIo, migrationHistory, runMain, tlsOf, verifyDatabase } from "./lib/supabase-ops.mjs";

const pg = createRequire(join(root, "db/package.json"))("pg");
const TARGETS = { production: { ref: "cgavsbzsvwvbpsjdmjef", name: "aitherly-production" }, staging: { ref: "jbjhkvvuhrxdzegmdeuo", name: "aitherly-staging" } };
const targetKey = (() => { const i = process.argv.indexOf("--target"); return i >= 0 ? process.argv[i + 1] : "production"; })();
if (!(targetKey in TARGETS)) { console.error("--target must be production or staging"); process.exit(2); }
const PRODUCTION = TARGETS[targetKey]; // the fixed project this run touches
const SESSION_PORT = 5432, TXN_PORT = 6543;
const CA_FILE = join(root, "deploy/certs/supabase-root-2021-ca.crt");
const BACKUP_MAX_AGE_H = 24;
// Every migration that may exist in production, in order, with its reviewed checksum.
const PINNED = {
  "0001_roles_and_schemas.sql": "47ab942669280a6a26b85f55e9fa00ae930a8ea35c779c45c29d8d4f32852120",
  "0002_core.sql": "56123f6d27b40076aa22fc5f087838b07264561d7a61a9dd40d3f15d3381f161",
  "0003_billing.sql": "edd2c21b27ec16753f73032ef419a09934c63d5d39805e977e264c8e1c529e0b",
  "0004_runtime_and_jobs.sql": "63e407b5719350d0651a25e66d2f8abf7fae053f572e02c9869fd3fdc0d90607",
  "0005_infra.sql": "a84b1a2f2f583818604cc00456ce82554d4f9cc5d4248a247e313a6e2cddb327",
  "0006_modules.sql": "2a66fa6f007d72b5b3e017c06363ea035a32c01529850362c46fd9d632ebc4c8",
  "0007_grants.sql": "926b6ae67c99a02c40f9c6fe6c57da9ef1c8d52fdfc5ce8f3a9b8dd3f49afcce",
  "0008_reference_data.sql": "2eb7a10babeba2deae4670edbad35d9379d43b7bba0caee6854e55d727217cdd",
  "0009_recovery_functions.sql": "627a0e350e62e5108d81c171d7274dd41efc45a2b7cffa9fd5a3256c70936600",
  "0010_grant_fixes.sql": "c7156ae3f429fbd059db2c874a6a89e74524a4943aad5afcdd4f67154e93264d",
  "0011_user_name_reads.sql": "cc8cf4ba3a9fff6b388660b94cd60c4a824f2760b2cdc095cd21d0006930b4ab",
  "0012_contact.sql": "c09dbdfcfae8232f6573e17e7cfcc6ac9734bf1ec37aa0e9a0e6d81906fa507e",
  "0013_notifications.sql": "a7834af632c9d4d1e0f17f7ae0e40f74bd27527bf8a5a3f4f6acb6e70fb06792",
  "0014_demo_personas.sql": "794f400b8614c35396712b47b1c100e2ae26949e98d8006a966de20ea436c9c1",
  "0015_payments.sql": "69397b0905685c9c4852b86fb3104e3a0d7d5715cd2542419a131b858935c7f7",
  "0016_auth.sql": "c0e090a72bc03ee21c7f827656d210593c71e5208e6bceeb24011458f1010f3a",
  "0017_ai_usage.sql": "c4e26c354588b78002578bc7056a58ac820596fd43581878325a88398fa99081",
  "0018_legal_consent_and_deletion.sql": "d20a71d565b8b1dcb1541a6dee55a034fd53a56975fba632cb6f02780eb08e9a",
  "0019_invitations_and_product_tour.sql": "af443d09c122c5700c709bda2e6b10ce1202589417421c3296ffe406611cd8eb",
  "0020_admin_and_analytics.sql": "bd800ffc60499d7e61ab957d56d728e4cf9050cc3027156dd27ae5b0c054a90e",
  "0021_openrouter_budget_and_fx.sql": "1be8f4e5c6e58f15dd28110410123547106a8a0de2ba7b722045547c519188f8",
  "0022_admin_console.sql": "13861789e9e59c0c4a402fc6a78309613825d9b4509966fe211d88dbce4d4e95",
  "0023_founder_web_research.sql": "b5773493f948688e8f0a9f1acf0c2ed692238521cd7e6bc00dd0b7902df192f8",
  "0024_payment_mode_transition.sql": "4c97b91a81bafaf509270fafce8d1518c331622c6b56d8f3bd6954508c581456",
  "0025_network_fetch_approvals.sql": "b350d666a890084ccbc215266e4aa6e477cde3ef22becb97a6c25efdfed9b1ff",
  "0026_blueprint.sql": "8771ba5e8aa73532d991ef95b19cfc452ab40ba9d6c9f29e87b7c1a46471f77f",
  "0027_blueprint_queue.sql": "6d6f81c4cc0b954052714515304c814fe91060e9938b12aa8bd47c8238204631",
  "0028_blueprint_video_names.sql": "36bc9035bbab5e3d2e320b3d8e468b7f7fe1edcfea4673567f4716adb82e5f40",
};
const RUNNER_SHA = "efab6fa718c6db0dd6ef8a3d1cfd267462b561e6642f50bff5a2db306a543d48";

runMain(async () => {
  const argv = process.argv.slice(2);
  const arg = (n) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined; };
  const backupFile = arg("backup"), poolerArg = arg("pooler-host"), paymentMode = arg("payment-mode");
  if (paymentMode && (paymentMode !== "live" || targetKey !== "production")) { console.error("--payment-mode live is supported for --target production only (staging stays in test mode)."); process.exit(2); }
  const io = makeIo(null);
  const sha256 = (b) => createHash("sha256").update(b).digest("hex");
  const sha256File = (p) => new Promise((res, rej) => { const h = createHash("sha256"); createReadStream(p).on("data", (d) => h.update(d)).on("end", () => res(h.digest("hex"))).on("error", rej); });
  const step = (m) => console.log(`\n▸ ${m}`);
  const ok = (m) => console.log(`  ✓ ${m}`);
  const RESULT_FILE = join(root, `deploy/${targetKey}/migrate-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}-result.json`);
  const result = { target: PRODUCTION, started_at: new Date().toISOString(), steps: {} };
  const save = () => writeFileSync(RESULT_FILE, JSON.stringify(result, null, 1), { mode: 0o600 });
  const stop = (m) => { result.outcome = `stopped: ${m}`; result.finished_at = new Date().toISOString(); save(); fail(m); };
  if (!backupFile && targetKey === "production") fail("Pass --backup <file> for a backup taken with scripts/supabase-production-backup.mjs within the last 24 hours.");

  let owner = null;
  /** test → live payment marker, through the audited function from 0024. Read-only preview, typed confirmation, one transaction. */
  const transitionPaymentMode = async (client) => {
    step("Payment mode: test → live (billing.transition_payment_mode)");
    await client.query("BEGIN READ ONLY");
    const preview = (await client.query(`SELECT (SELECT mode FROM billing.payment_environment) AS marker,
      (SELECT count(*)::int FROM billing.payment WHERE mode = 'test') AS test_payments,
      (SELECT count(*)::int FROM billing.payment WHERE mode = 'live') AS live_payments,
      (SELECT count(*)::int FROM billing.subscription WHERE mode = 'test' AND status IN ('active','trialing','past_due')) AS test_subs_active,
      (SELECT count(*)::int FROM billing.plan_price WHERE status = 'approved') AS approved_plan_prices,
      (SELECT count(*)::int FROM billing.topup_price WHERE status = 'approved') AS approved_topup_prices`)).rows[0];
    await client.query("ROLLBACK");
    result.steps.payment_mode_preview = preview;
    console.log(`  marker: ${preview.marker ?? "none"} · test payments: ${preview.test_payments} · live payments: ${preview.live_payments} · active test subscriptions: ${preview.test_subs_active}`);
    console.log(`  approved prices: ${preview.approved_plan_prices} plan(s), ${preview.approved_topup_prices} top-up(s)`);
    if (preview.marker === "live") { ok("already live; nothing to change"); result.outcome = "success (payment mode already live)"; result.finished_at = new Date().toISOString(); save(); await client.end(); return 0; }
    console.log("  Nothing is deleted. Test rows keep mode=test. Active test subscriptions keep their current period, then end (no renewal under live keys).");
    const c = await io.visible("\n  Switch this database to LIVE payments? Type LIVE to continue: ");
    if (c !== "LIVE") { await client.end(); stop("Payment mode not confirmed. Migrations (if any) stay applied; the marker is unchanged."); }
    await client.query("BEGIN");
    try {
      await client.query("SET LOCAL ROLE aitherly_owner");
      const r = (await client.query("SELECT billing.transition_payment_mode('live', $1) AS r", [`Production launch cutover (${new Date().toISOString().slice(0, 10)})`])).rows[0].r;
      await client.query("COMMIT");
      result.steps.payment_mode = r;
      ok(`payment marker is now live (${r.test_payments} test payment(s) kept as history; ${r.test_subscriptions_ending} test subscription(s) end at period end)`);
    } catch (e) { await client.query("ROLLBACK").catch(() => {}); stop(`Payment mode transition failed and was rolled back: ${e.message}`); }
    result.outcome = "success"; result.finished_at = new Date().toISOString(); save(); await client.end();
    console.log(`\n✓ success. Result: ${RESULT_FILE} (no secrets).`);
    return 0;
  };
  try {
    step("Guards: repository, migration checksums and runner");
    const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" });
    if (git("status", "--porcelain", "--", "db").stdout.trim()) stop("db/ has uncommitted changes.");
    const files = readdirSync(join(root, "db/migrations")).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
    if (files.join() !== Object.keys(PINNED).join()) stop(`Migration files differ from the pinned list: ${files.join(", ")}`);
    for (const f of files) if (sha256(readFileSync(join(root, "db/migrations", f))) !== PINNED[f]) stop(`Checksum mismatch: ${f}`);
    if (sha256(readFileSync(join(root, "db/migrate.ts"))) !== RUNNER_SHA) stop("Checksum mismatch: db/migrate.ts");
    if (!existsSync(CA_FILE)) stop(`Missing CA certificate ${CA_FILE}`);
    const head = git("rev-parse", "HEAD").stdout.trim();
    ok(`HEAD ${head.slice(0, 7)}; ${files.length} migration files and the runner match the pinned checksums`);
    result.steps.guards = { head, files };

    step("Backup gate");
    let backupMigrations = null;
    if (backupFile) {
    if (!existsSync(backupFile) || !existsSync(`${backupFile}.manifest.json`)) stop("Backup file or its .manifest.json not found.");
    const manifest = JSON.parse(readFileSync(`${backupFile}.manifest.json`, "utf8"));
    if (manifest.file !== basename(backupFile)) stop("The manifest belongs to a different file.");
    if ((await sha256File(backupFile)) !== manifest.sha256) stop("The backup's SHA-256 does not match its manifest.");
    const ageH = (Date.now() - new Date(manifest.created_at).getTime()) / 3.6e6;
    if (!(ageH >= 0 && ageH <= BACKUP_MAX_AGE_H)) stop(`The backup is ${ageH.toFixed(1)} hours old; take a new one (at most ${BACKUP_MAX_AGE_H} hours).`);
    backupMigrations = (manifest.migrations ?? []).map((m) => m.name ?? m);
    ok(`backup ${manifest.file}: checksum verified, ${ageH.toFixed(1)} h old, ${backupMigrations.length} migrations recorded`);
    result.steps.backup = { file: manifest.file, sha256: manifest.sha256, created_at: manifest.created_at, migrations: backupMigrations.length };
    } else { ok("staging: no backup required (staging holds no customer data)"); result.steps.backup = null; }

    step(`Management API: ${PRODUCTION.name} (${PRODUCTION.ref})`);
    let token = await io.hidden("  Supabase personal access token (hidden; Enter uses your Supabase CLI login token): ");
    if (!token) { const f = join(homedir(), ".supabase/access-token"); if (existsSync(f)) token = readFileSync(f, "utf8").trim(); }
    if (!token) stop("No Management API token.");
    let project;
    try { project = await checkProject({ base: "https://api.supabase.com", token, ref: PRODUCTION.ref, name: PRODUCTION.name, poolerArg, ok }); } catch (e) { stop(e.message); }
    token = null;
    result.steps.project = project;

    step("Connect as postgres through the session pooler with verified TLS");
    const ownerPw = await io.hidden(`  Database password for "postgres" on ${PRODUCTION.name} (hidden): `);
    if (!ownerPw) stop("No password entered.");
    const ca = readFileSync(CA_FILE, "utf8");
    owner = new pg.Client({ host: project.pooler_host, port: SESSION_PORT, database: "postgres", user: `postgres.${PRODUCTION.ref}`, password: ownerPw,
      ssl: { ca, rejectUnauthorized: true, servername: project.pooler_host }, connectionTimeoutMillis: 15_000 });
    try { await owner.connect(); } catch (e) { stop(`Could not connect as postgres: ${e.code ?? ""} ${e.message}`); }
    if (!tlsOf(owner)) stop("The connection is not TLS-verified.");
    await owner.query("BEGIN READ ONLY");
    const history = (await migrationHistory(owner)).map((m) => m.name);
    await owner.query("ROLLBACK");
    if (history.join() !== files.slice(0, history.length).join()) stop(`Applied history is not a prefix of the pinned list: ${history.join(", ")}`);
    if (backupMigrations && backupMigrations.join() !== history.join()) stop("The backup was taken at a different migration state than the database has now. Take a new backup.");
    const pending = files.slice(history.length);
    ok(`${history.length} applied; pending: ${pending.length ? pending.join(", ") : "none"}`);
    result.steps.preflight = { applied: history.length, pending };
    if (!pending.length) {
      ok("no pending migrations");
      if (paymentMode) return await transitionPaymentMode(owner);
      await owner.end(); result.outcome = "nothing to apply"; result.finished_at = new Date().toISOString(); save(); console.log("\n✓ Nothing to apply."); return 0;
    }

    for (const f of pending) console.log(`  · ${f}  sha256 ${PINNED[f].slice(0, 16)}…`);
    const confirm = await io.visible(`\n  Apply ${pending.length} migration(s) to ${PRODUCTION.name}? Type the project name to continue: `);
    if (confirm !== PRODUCTION.name) { await owner.end(); stop("Not confirmed. Nothing was written."); }

    step("Run the existing migration runner (db/migrate.ts)");
    const host = project.pooler_host;
    const ownerUrl = `postgresql://${encodeURIComponent(`postgres.${PRODUCTION.ref}`)}:${encodeURIComponent(ownerPw)}@${host}:${SESSION_PORT}/postgres`;
    const noPw = (role, p) => `postgresql://${encodeURIComponent(`${role}.${PRODUCTION.ref}`)}@${host}:${p}/postgres`;
    const childEnv = { ...process.env, NODE_ENV: "production", AITHERLY_ENV: "production", AITHERLY_PROCESS: "migrate", AITHERLY_DEMO_AUTH: "false", AITHERLY_LOCAL_BUILD: "false",
      DATABASE_OWNER_URL: ownerUrl, AITHERLY_MIGRATE_SKIP_ROLE_PASSWORDS: "true", DATABASE_URL: noPw("app_login", TXN_PORT), SITE_DATABASE_URL: noPw("site_login", SESSION_PORT), DATABASE_SSL_CA_FILE: CA_FILE };
    delete childEnv.DATABASE_SSL_CA;
    const mig = spawnSync("pnpm", ["exec", "tsx", "migrate.ts"], { cwd: join(root, "db"), env: childEnv, encoding: "utf8" });
    const out = `${mig.stdout}\n${mig.stderr}`.split(ownerPw).join("<redacted>").replace(/postgres(ql)?:\/\/[^\s@]+@/g, "postgres://<redacted>@");
    const applied = [...out.matchAll(/\[migrate\] applied (\S+)/g)].map((m) => m[1]);
    result.steps.migrations = { applied, exit: mig.status };
    if (mig.status !== 0) { console.error(out.split("\n").filter((l) => /migrat|failed|error/i.test(l)).slice(-8).join("\n")); stop(`Runner failed. Last applied: ${applied.at(-1) ?? "none"}. Do not rerun.`); }
    if (applied.join() !== pending.join()) stop(`Applied ${applied.join(", ")} but expected ${pending.join(", ")}.`);
    ok(`applied ${applied.join(", ")}`);

    step("Verify (read-only)");
    const ver = await verifyDatabase(owner, { files, expectEmpty: false });
    let failed = 0;
    for (const [name, pass] of ver.checks) { console.log(`  ${pass ? "✓" : "✗"} ${name}`); if (!pass) failed++; }
    result.steps.verification = { checks: ver.checks.map(([name, pass]) => ({ name, pass })), migrations: ver.details.migrations };
    if (failed) {
      result.outcome = `applied; ${failed} verification check(s) failed`; result.finished_at = new Date().toISOString(); save();
      console.log(`\n✗ ${result.outcome}. Result: ${RESULT_FILE} (no secrets).`); return 1;
    }
    if (paymentMode) return await transitionPaymentMode(owner);
    result.outcome = "success";
    result.finished_at = new Date().toISOString(); save();
    console.log(`\n✓ ${result.outcome}. Result: ${RESULT_FILE} (no secrets).`);
    return 0;
  } finally {
    if (owner && !owner._ending) await owner.end().catch(() => {});
  }
});
