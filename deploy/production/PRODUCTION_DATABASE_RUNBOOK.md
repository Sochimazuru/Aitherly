# Production database runbook: Supabase `aitherly-production`

| | |
|---|---|
| Project | `aitherly-production`, ref `cgavsbzsvwvbpsjdmjef`, region `eu-west-1` |
| Plan | **Free**: no automatic backups and no point-in-time recovery. Backups are manual (section 4). |
| Connections | Session pooler (port 5432) for migrations and backups. Transaction pooler (6543) for the web app and worker. TLS is always verified against `deploy/certs/supabase-root-2021-ca.crt`. |
| Roles | `postgres` (migrator) and the two login roles `app_login` and `site_login`. Each has its own password in the password manager; none is shared with staging. |
| Scripts | `scripts/supabase-production-bootstrap.mjs` (first migration; `--verify-only` re-checks at any time), `scripts/supabase-production-backup.mjs` (backup, verify, restore), `scripts/supabase-production-rehearsal.mjs` (local rehearsal of both), shared logic in `scripts/lib/supabase-ops.mjs` |
| Role context | Migration 0001 gives the migrator `postgres` **SET but not INHERIT** on `aitherly_owner`. The scripts read catalogues and `public.schema_migrations` (created by the migrator) as `postgres`, and Aitherly tables only after `SET LOCAL ROLE aitherly_owner`; `pg_dump` and `pg_restore` run with `--role aitherly_owner`. Nothing relies on Supabase's default `pg_read_all_data` membership. |

Nothing in this runbook uses the Supabase CLI project link (`supabase/.temp`), which stays pointed at staging. Never use `supabase db push`, `pnpm db:reset`, `pnpm db:seed` or `db/seed.ts` against production.

## 1. Before the bootstrap (owner, in the Supabase dashboard)

1. **Data API:** Project `aitherly-production` → Settings → Data API → turn the Data API **off**, so no schema is exposed.
2. **SSL enforcement:** Settings → Database → SSL Configuration → **enforce SSL** on incoming connections.
3. **Legacy keys:** Settings → API Keys → disable the legacy `anon` and `service_role` keys if they are offered. The app never uses them.
4. **Personal access token:** supabase.com → Account → Access Tokens, for the read-only Management API checks. It is typed at a hidden prompt and not stored. You can instead press Enter to use your existing Supabase CLI login. The CLI's project link is not used.
5. **`postgres` password:** Database settings. Keep it in the password manager under its own entry.
6. **Two new password-manager entries,** `aitherly-production app_login` and `aitherly-production site_login`:
   - 24 or more printable ASCII characters, no spaces;
   - new values, never the staging ones.
7. **Repository:** check that `db/` is clean and identical to commit `9927436`. The script checks this too, along with the SHA-256 of all 20 migrations and of `db/migrate.ts`.

## 2. Bootstrap (owner-run, once)

Run this in **your own WSL terminal**, not through Claude. The prompts are interactive and hidden.

```bash
cd /mnt/c/Users/XPS/Desktop/Aitherly
git status --short db        # must print nothing
node scripts/supabase-production-bootstrap.mjs
```

The script stops at the first problem and writes nothing before you confirm. In order, it:

1. **Checks the repository:**
   - `db/` matches the rehearsed commit;
   - the 20 migration checksums match;
   - the runner checksum matches.
2. **Checks the project through the Management API (read-only GETs):**
   - the project id is exactly `cgavsbzsvwvbpsjdmjef`, named `aitherly-production`, in region `eu-west-1`, with status `ACTIVE_HEALTHY`;
   - the Data API is disabled (no exposed schemas);
   - SSL enforcement is on;
   - the session pooler host is an `eu-west-1` pooler and its user is `postgres.cgavsbzsvwvbpsjdmjef`.

   If the pooler endpoint is unavailable, copy the host from Dashboard → Connect → Session pooler and add `--pooler-host <host>`.
3. **Asks for the `postgres` password** at a hidden prompt and connects to the session pooler on port 5432. The certificate must verify against the Supabase root CA, otherwise it stops.
4. **Runs a read-only preflight:**
   - the migrator is `postgres` with NOSUPERUSER, BYPASSRLS and CREATEROLE;
   - the server is PostgreSQL 17, the version the migrations were rehearsed on;
   - there are no Aitherly schemas or roles and no relations in `public`, so it never overwrites anything.
5. **Asks you to type `aitherly-production`.** Anything else stops it with nothing written.
6. **Runs the existing runner (`db/migrate.ts`):**
   - all 20 migrations in order, each in its own transaction;
   - `AITHERLY_MIGRATE_SKIP_ROLE_PASSWORDS=true`, so the runner never touches login passwords.
7. **Sets the login passwords:** for `app_login` and `site_login` it asks for each password twice, at hidden prompts. It accepts only 24+ characters, unique per role. Like psql's `\password`, only a SCRAM-SHA-256 verifier is sent; the password itself never reaches SQL, logs or shell history.
8. **Verifies, read-only,** in one snapshot: catalogue and history as `postgres`, table contents as `aitherly_owner`. Grant checks read the ACLs from the catalogue (`aclexplode` over table and column ACLs), so they cannot pass just because a grant is invisible to the reader:
   - 20 migrations recorded in order, and `public.schema_migrations` owned by the migrator;
   - 10 schemas and 17 roles, owned by `aitherly_owner`;
   - forced RLS and a policy on every tenant table;
   - every relation owned by `aitherly_owner`;
   - the login roles are LOGIN and NOINHERIT, without BYPASSRLS, SUPERUSER, CREATEROLE, CREATEDB or REPLICATION;
   - no other Aitherly role can log in;
   - `app_login` holds exactly the 11 module roles plus `app_admin`, and `site_login` holds exactly `site_reader` and `site_writer`;
   - the login roles own nothing and hold no direct grants;
   - only `aitherly_owner` has BYPASSRLS;
   - `app_admin` is NOLOGIN, without BYPASSRLS, and holds no table privileges;
   - `anon`, `authenticated`, `service_role` and PUBLIC hold no table or column privileges on Aitherly tables or `schema_migrations`, and no USAGE on Aitherly schemas;
   - the migrator holds SET but not INHERIT on `aitherly_owner`;
   - there are **0 users, 0 workspaces and 0 projects** (no demo or customer data);
   - the reference data is present: plans, the price catalogue and 5 model prices.
9. **Tests logins with verified TLS:**
   - `app_login` on ports 5432 and 6543: refused without `SET LOCAL ROLE`, and 0 rows with it, because no workspace is set (fail-closed);
   - `site_login` on 5432 and 6543.
10. **Writes `deploy/production/bootstrap-result.json`** (mode 600, no secrets, excluded from Git). It includes the migration history with `applied_at` and every table's row count. For a restore target this file is the evidence the restore requires.

**Later re-checks:** `node scripts/supabase-production-bootstrap.mjs --verify-only` repeats the guards, the Management API checks and the read-only verification without writing anything or asking for login passwords. Customer data is reported, not required to be zero.

The migrations contain only structure and reference data: plans, top-ups, the credit price catalogue, model prices and the tenant-table registry. Demo accounts exist only in `db/seed.ts`, which is never run. Migration `0014` only updates existing demo rows, and on an empty database it changes nothing.

### Rehearsal evidence (2026-11-14, local, disposable)

`node scripts/supabase-production-rehearsal.mjs` passed **69/69** checks, with PostgreSQL 17.12 client tools installed and nothing skipped:

- **Test setup:** TLS-only PostgreSQL 17 clusters with Supabase's role model and a local CA, plus a loopback stand-in for the Management API. A plaintext connection was refused.
- **Two cluster variants:** "supabase-like" (the migrator holds `pg_read_all_data`, as measured on staging) and **"strict"** (it does not). The bootstrap passed on both, so the scripts never depend on that membership.
- **Guards:** 12 guards stopped before any write and left the database empty. They covered a wrong name, wrong region, unhealthy status, Data API enabled, SSL enforcement off, a pooler outside eu-west-1, a rejected token, an untrusted CA, a wrong password, no confirmation, a production ref passed as a restore target, and a bad `--pooler-host`.
- **Full runs:** all 20 migrations, 20 of 20 checks plus logins over verified TLS, the restore evidence recorded, and a mistyped confirmation and a weak password caught.
- **Leaks and files:** no password or token in the output or the result files, and the result files are mode 600.
- **`--verify-only` against planted violations:** it detected each of five exactly: a table grant to `anon`, a column grant to `authenticated`, a direct grant to `app_login`, a grant to `app_admin`, and forced RLS removed. It passed again after each was reverted.
- **Plaintext scratch space:** `/dev/shm` resolves to tmpfs and yields a private 0700 directory, and the scripts fail closed on a disk-backed or missing path.
- **Failure cleanup (11 checks):** the scripts never call `process.exit` mid-operation. A failure throws, every `finally` closes connections and deletes temporary and partial files, and only then does the process exit. Each failure was injected with stand-in tools that leave partial output, and checked twice: once normally, and once with the exit-time backstop disabled, so the `finally` blocks alone must clean up. Every time, the script stopped with no `aitherly-db-*` directory, no plaintext, no partial or unverified backup file, and no open database connection. The failures were:
  - `pg_dump` failing after writing partial plaintext;
  - `gpg` encryption failing after writing a partial `.part` file;
  - a connection failure;
  - `gpg` decryption failing after writing partial plaintext;
  - `pg_restore` failing during a restore into a verified fresh target.

  An eleventh check sent SIGTERM while plaintext was in RAM; the exit hook removed it.
- **After the runs:** `app_login` works with its new password and is denied without a role, a second run refused, the CLI link file was unchanged, and all clusters were deleted.

- **Backup, verify and restore (17 checks), run against the strict cluster:**
  - synthetic data loaded;
  - an encrypted backup taken under hundreds of concurrent writes, where the manifest counts come from the snapshot (fewer rows than the live table afterwards) and the archive matches them;
  - no plaintext header in the backup file, directory 0700 and files 0600, and the backup refused on a non-RAM scratch path;
  - the restore target bootstrapped in restore-target mode;
  - five refused restores, each leaving the target exactly as it was when that attempt began: production ref, wrong project name from the Management API, production-mode evidence, target changed since its bootstrap, and no confirmation;
  - a full restore with every table's row count matching the manifest, parents-first loading, the cyclic foreign keys re-added and all foreign keys identical;
  - `--verify-only` passing on the restored target;
  - a modified backup rejected, and no plaintext left in `/dev/shm`.

## 3. After the bootstrap

- Tell Claude when the script prints `success`. Claude reads `bootstrap-result.json` and confirms the result.
- The password manager now holds:
  - the `postgres` password (unchanged);
  - the `app_login` password: the production `DATABASE_URL` for Vercel and the Render worker (transaction pooler 6543, user `app_login.cgavsbzsvwvbpsjdmjef`);
  - the `site_login` password: the Render site host's `SITE_DATABASE_URL`.
- **Take the first backup before any customer traffic** (section 4), and test-restore it.

### If something fails

| When | What it means | What to do |
|---|---|---|
| Before you type the project name | Nothing was written. | Read the message (guard, connection, project setting) and fix the cause. It is safe to run again. |
| During migrations | Each file runs in its own transaction: the failing file is rolled back, and earlier files stay applied. The script prints the last successful migration. | **Do not rerun** (it refuses a non-empty database). Tell Claude. Recovery is a reviewed forward fix. Production is never reset. |
| While setting passwords | All migrations are applied. | Do not rerun. Claude prepares a reviewed password-only step (SCRAM verifier, hidden prompt). |
| A verification or login check fails | Nothing is rolled back automatically. | Send Claude the names of the failed checks. Do not connect any service yet. |

## 4. Backups on the Free plan

Supabase Free makes **no automatic backups and has no point-in-time recovery**. If the project is lost or damaged, the only copy is the last manual backup, so **everything since that backup is lost**. Back up often enough that you accept that loss. Upgrading to a paid plan adds provider-managed daily backups, with point-in-time recovery as an option; keep the manual backups either way, as an off-provider copy.

### 4.1 What a backup contains

- **Included:** the 10 Aitherly schemas (`core`, `billing`, `audit`, `runtime`, `jobs`, `infra`, `agents`, `design`, `founder`, `growth`). This is all application state: accounts, workspaces, projects, design screens and artifact bodies (stored in Postgres), billing, audit, waitlists and contact messages. The app uses neither Supabase Auth nor Storage.
- **Not included, kept in the password manager:**
  - the database passwords;
  - `AITHERLY_LOCAL_KEK` (and `_PREVIOUS`). Without the KEK, the encrypted provider keys in a backup cannot be decrypted, and users would have to re-enter their keys;
  - the app secrets in Vercel and Render.
- **The manifest** (`<file>.manifest.json`, no secrets): SHA-256, size, PostgreSQL version, the list of applied migrations and the row count per table. It is used to verify a backup and to check a restore.

### 4.2 One-time setup (owner, WSL)

You need PostgreSQL **17** client tools from the PostgreSQL apt repository (Ubuntu 22.04 itself only has version 14, which cannot dump a version 17 server), plus `gpg`. This needs `sudo`, so run it yourself:

```bash
sudo install -d /usr/share/postgresql-common/pgdg
sudo curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt jammy-pgdg main" | sudo tee /etc/apt/sources.list.d/pgdg.list
sudo apt update && sudo apt install -y postgresql-client-17 gnupg
pg_dump --version   # must print 17.x
```

Then re-run the rehearsal, which now includes backup and restore: `node scripts/supabase-production-rehearsal.mjs`.

Create a password-manager entry **`aitherly-production backup passphrase`**: a long random passphrase, separate from all database passwords. Anyone with a backup file and this passphrase can read customer data.

### 4.3 Taking a backup

```bash
cd /mnt/c/Users/XPS/Desktop/Aitherly
node scripts/supabase-production-backup.mjs backup            # writes to ~/aitherly-backups (never inside the repository)
```

1. **Connection and facts:** it connects as `postgres.cgavsbzsvwvbpsjdmjef` through the session pooler with verified TLS (`sslmode=verify-full`), then records the facts for the manifest in one read-only snapshot.
2. **Dump:** in one `REPEATABLE READ` transaction the script exports a snapshot and reads the migration history (as `postgres`) and every table's row count (as `aitherly_owner`). `pg_dump --snapshot=<that snapshot> --role aitherly_owner` then dumps exactly the same state, so live customer activity cannot make the manifest and the archive disagree. The custom-format archive of the 10 schemas goes to a private 0700 directory on **tmpfs** (`/dev/shm` → `/run/shm`). If no RAM-backed filesystem is available, the script refuses rather than writing plaintext to disk.
3. **Encryption:** `gpg` encrypts it (AES-256, passphrase-derived key with SHA-512 and a high iteration count), asking for the passphrase itself. The plaintext is deleted at once and never touches persistent disk.
4. **Manifest and check:** it writes `aitherly-production-<UTC time>.dump.gpg` and its `.manifest.json`, then **verifies** the backup: the SHA-256 must match, and the file must decrypt and list cleanly.
5. **Permissions:** everything is created under umask 077. The backup directory is 0700 and both files are 0600, and the script fails if the filesystem ignores this (for example a `/mnt/c` path).

### 4.4 Schedule and retention

| When | Keep |
|---|---|
| Before every production migration, bulk data change or risky deploy | Until the next weekly backup has been verified |
| Weekly (for example Monday) | The last 4 |
| The first backup of each month | The last 3 |

- **Maximum retention: 90 days.** Delete older files from every location. Backups contain personal data, and the Privacy Policy says deleted data disappears from backups as they expire. A fixed maximum keeps that true.
- **Accepted data loss** is up to one week at this schedule. Back up daily (or move to a paid plan) once customers depend on Aitherly day to day.
- **Keep a backup log** with one line per backup: date, file name, SHA-256 (from the manifest), where the copies are, who verified it, and when it was deleted.

### 4.5 Off-site copies

- Keep **two copies outside Supabase, in different places:**
  1. a cloud storage account that is **not** the Supabase, GitHub, Vercel or Render account (for example a dedicated folder in a separate personal cloud drive with two-factor sign-in);
  2. an offline external drive.
- Copy **both** files, the `.dump.gpg` and its `.manifest.json`. The files are already encrypted, so the storage provider cannot read them.
- **Never** put a backup in Git, email or chat, and never store the passphrase next to the files.

### 4.6 Restore (into a new project, never over production)

Restore when production is lost or its data is damaged. **Never restore over `aitherly-production`:** both scripts refuse its ref as a restore target.

1. **Create a new Free or paid project** in eu-west-1 (for example `aitherly-restore-YYYYMMDD`). Turn off the Data API, enforce SSL and set a new `postgres` password. The Free plan limits the number of active projects per organisation, so you may need to pause staging first.
2. **Check out the matching commit:** one whose `db/migrations` equal the backup manifest's `migrations` list.
3. **Bootstrap the new project** in restore-target mode. It runs the same guards and checks against that project:
   ```bash
   node scripts/supabase-production-bootstrap.mjs --restore-target <new-ref> --restore-name <new-name>
   ```
   Use **new** `app_login` and `site_login` passwords.
4. **Copy the backup locally** (both files), then restore:
   ```bash
   node scripts/supabase-production-backup.mjs restore --file ~/aitherly-backups/<file>.dump.gpg \
     --target-ref <new-ref> --target-name <new-name> --pooler-host <new project's session pooler host>
   ```
   Before writing anything, the script requires three kinds of evidence:
   - **The backup is intact:** the SHA-256 matches and the file decrypts.
   - **Target identity, from the Management API:** the exact ref and name, eu-west-1, healthy, Data API off, SSL enforced, and the same pooler host.
   - **Fresh-bootstrap evidence:**
     - `deploy/production/restore-target-<ref>-result.json` exists, with outcome `success`, in restore-target mode, for this ref, name and pooler, with the backup's migrations and no customer data;
     - the database still matches it exactly: the same migration history (names and `applied_at`) and the same row count in every table.

   It also decrypts the archive (into RAM only) and works out the load order from the target's foreign keys, parents first (`pg_restore --use-list`). A data-only restore cannot switch foreign keys off without a superuser, so tables that cannot be ordered are handled as described in **Foreign keys during a restore** below. The constraints concerned are listed before you confirm.

   Then it asks you to type the target name, and:
   - empties the reference rows the migrations inserted;
   - restores all data in **one transaction** as `aitherly_owner`;
   - compares every table's row count with the manifest.
5. **Re-check the result:** `node scripts/supabase-production-bootstrap.mjs --verify-only --restore-target <new-ref> --restore-name <new-name>`, then section 6 of `PRODUCTION_SETUP.md` against a staging-like deployment of the new project.
6. **Switch over:** point `DATABASE_URL` and `SITE_DATABASE_URL` (Vercel, Render) at the new project, keeping the same `AITHERLY_LOCAL_KEK`. Record the incident. If personal data was lost or exposed, follow the breach steps in `LEGAL_LAUNCH_CHECKLIST.md`.

#### Foreign keys during a restore

The restore loads table data parents-first. Self-referencing keys need no special handling, because each table loads in one `COPY` and its row checks run at the end of that statement. The script places tables in rounds. When no remaining table can be placed, it defers **every foreign key between the tables still waiting**, then carries on.

In the current schema (migration `0006_modules.sql`) that happens once, for these three tables:

| # | Constraint (generated name) | From | To | Note |
|---|---|---|---|---|
| 1 | `screen_version_screen_id_workspace_id_fkey` | `design.screen_version (screen_id, workspace_id)` | `design.screen (id, workspace_id)` | `ON DELETE CASCADE`; **half of the cycle** |
| 2 | `screen_current_version_id_workspace_id_fkey` | `design.screen (current_version_id, workspace_id)` | `design.screen_version (id, workspace_id)` | `DEFERRABLE INITIALLY DEFERRED`; **other half of the cycle** |
| 3 | `screen_op_screen_id_workspace_id_fkey` | `design.screen_op (screen_id, workspace_id)` | `design.screen (id, workspace_id)` | `ON DELETE CASCADE` |
| 4 | `screen_op_base_version_id_workspace_id_fkey` | `design.screen_op (base_version_id, workspace_id)` | `design.screen_version (id, workspace_id)` | |
| 5 | `screen_op_result_version_id_workspace_id_fkey` | `design.screen_op (result_version_id, workspace_id)` | `design.screen_version (id, workspace_id)` | |

- **The true cycle is constraints 1 and 2:** a screen points to its current version, and every version points to its screen.
- **`design.screen_op` is not part of the cycle,** but it depends on both tables, so it is still waiting when the script finds the cycle. Its three keys (3–5) are therefore deferred too.
- **The self-reference** `screen_version (parent_version_id, workspace_id) → screen_version` stays in place.

For the five deferred constraints, the script:
1. **Before you confirm:** shows them.
2. **After you confirm,** in the same transaction that empties the reference rows: drops them, as `aitherly_owner`, which owns the tables.
3. **Loads all data** in one `pg_restore` transaction.
4. **Re-adds each one** with its exact definition (`pg_get_constraintdef`, so `ON DELETE CASCADE` and `DEFERRABLE INITIALLY DEFERRED` are kept). Re-adding validates every restored row.
5. **Compares** the name, table and definition of every foreign key on the target with the set read before the restore. They must be identical.

If any of this fails, the script stops and says to delete the target project. It is a new project, never production. The rehearsal ran this path end to end: 5 re-added, all foreign keys identical.

**Test the restore every quarter, and after any change to the scripts:**
- use a throwaway project, or the local rehearsal;
- restore the latest backup;
- compare the row counts;
- delete the throwaway project.

A backup that has never been restored is not yet proven.

## 5. Routine changes after the bootstrap

- **New migrations:**
  1. Rehearse them locally (`node scripts/supabase-rehearsal.mjs`).
  2. Take and verify a backup.
  3. Apply them with the existing runner over the session pooler with verified TLS, `AITHERLY_MIGRATE_SKIP_ROLE_PASSWORDS=true` and the owner URL from a hidden prompt. This is the same method as the staging 0017–0020 procedure. Each production migration needs the owner's approval at the time.
- **Password rotation** (`app_login`, `site_login`): set a new SCRAM verifier, update Vercel and Render, then redeploy. This is a reviewed one-off.
- **Never:** `db:reset`, `db:seed`, `supabase db push`, `DROP` statements, or editing an applied migration.
