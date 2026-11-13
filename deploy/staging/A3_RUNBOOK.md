# A3 runbook: first migration of Supabase `aitherly-staging`

**Approved by the owner:** 2026-11-13.
**Scope:**
1. Apply the 16 rehearsed migrations.
2. Set the passwords for `app_login` and `site_login`.
3. Verify the result.

No other remote change is made.

## Already done (read-only, by Claude)

| Check | Result |
|---|---|
| Repository | Branch `feat/aitherly-production-transition` at `c9f0bd1`, working tree clean. `db/` unchanged since the rehearsed commit. All 16 migration files and `db/migrate.ts` match the recorded SHA-256 values (`scripts/supabase-staging-a3.mjs` re-checks this). |
| Supabase CLI | Authenticated, linked to `jbjhkvvuhrxdzegmdeuo` (`aitherly-staging`, eu-west-1, `ACTIVE_HEALTHY`). |
| Database | No Aitherly schemas or roles, no `public.schema_migrations`, no relations in `public`. `createrole_self_grant` is empty, so the rehearsed role preamble is needed. |
| Data API | Disabled (`db_schema` is empty). Not changed under A3. |
| SSL enforcement | On. |
| Baseline snapshot | `deploy/staging/baseline-before-a3.json`, a catalog snapshot (schemas, roles, memberships, extensions, relations, policies, default privileges, functions, settings). `pg_dump` is not installed here, so this replaces a schema-only dump. |
| Rehearsal | Re-run at `c9f0bd1` with the exact remote invocation (`AITHERLY_PROCESS=migrate`, role passwords skipped): 16/16 checks, 16 migrations, 105/105 integration tests. |
| Execution script | Tested end to end on a disposable cluster that mirrors staging's role model: 14/14 verification checks. A mistyped password confirmation was caught. A second run refused to overwrite existing objects. The cluster was removed afterwards. |

## What you run

In **your own WSL terminal**, not through Claude: the prompts must be interactive and hidden.

```bash
cd /mnt/c/Users/XPS/Desktop/Aitherly
node scripts/supabase-staging-a3.mjs
```

The script then:
1. **Re-checks the guards:** commit, checksums, project identity, Data API disabled, SSL enforced.
2. **Asks for the `postgres` database password** of `aitherly-staging`, at a hidden prompt.
3. **Connects to the session pooler** `aws-0-eu-west-1.pooler.supabase.com:5432` with TLS verified against `deploy/certs/supabase-root-2021-ca.crt`.
4. **Runs a read-only preflight:** the migrator must be NOSUPERUSER with BYPASSRLS and CREATEROLE, and no Aitherly objects may exist.
5. **Asks you to type `APPLY`.**
6. **Runs the existing runner** (`db/migrate.ts`) with `AITHERLY_MIGRATE_SKIP_ROLE_PASSWORDS=true`. If a migration fails, it stops, prints the last successful migration and changes nothing else.
7. **Asks twice for each login role's password**, at hidden prompts. Generate each one in your password manager (24+ printable characters, no spaces) and **save it there first**. Like psql's `\password`, the script computes a SCRAM-SHA-256 verifier locally and sends only the verifier (`ALTER ROLE … PASSWORD 'SCRAM-SHA-256$…'`). The plain password never reaches SQL, shell history or logs.
8. **Verifies the result**, read-only:
   - 16 migrations recorded, in order;
   - 10 schemas and 16 roles exist;
   - forced RLS and a policy on every tenant table;
   - every relation owned by `aitherly_owner`;
   - both login roles are NOINHERIT, without BYPASSRLS, SUPERUSER, CREATEROLE or CREATEDB, and hold exactly their expected memberships;
   - the login roles own no relations and hold no direct table grants;
   - only `aitherly_owner` has BYPASSRLS;
   - the Data API roles hold no privileges on Aitherly tables or on `public.schema_migrations`;
   - the migrator holds SET but not INHERIT on the owner role.
9. **Tests both logins with verified TLS:**
   - `app_login` on the session pooler (5432) and the transaction pooler (6543). It is refused without `SET LOCAL ROLE`, and sees 0 rows with it, because no workspace context is set.
   - `site_login` on the session pooler (5432).
10. **Writes `deploy/staging/a3-result.json`**, which holds no secrets.

## Afterwards

- Tell Claude when the script reports `A3 success`. Claude reads `a3-result.json`, re-verifies read-only through the Management API, updates `INFRASTRUCTURE_AUDIT.md`, and commits only the report.
- Your password manager now holds:
  - the `postgres` password (unchanged);
  - the `app_login` password, for Vercel `DATABASE_URL` and Render worker `DATABASE_URL`;
  - the `site_login` password, for Render site-host `SITE_DATABASE_URL`.

## If something fails

| Failure | What it means | What to do |
|---|---|---|
| Before `APPLY` | Nothing was written. | Read the message (wrong password, guard mismatch, objects present) and tell Claude. |
| During migrations | Each migration file runs in its own transaction. The failing file is rolled back and earlier ones stay applied. The script prints the last successful migration. | Do **not** rerun. Tell Claude. Recovery is a reviewed forward fix, or (staging only, with your approval) removing the Aitherly schemas and roles and starting again. |
| While setting passwords | The migrations are complete. | Rerunning the script would refuse (objects exist). Claude can provide a password-only step. |
| Verification failure | Nothing is rolled back automatically. | Tell Claude the failed check names. |
