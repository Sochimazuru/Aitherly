-- 0001 Roles, schemas and tenancy helpers.
-- Runs as a superuser locally, or as a non-superuser with CREATEROLE + BYPASSRLS on managed
-- Postgres (Supabase's "postgres" role). Every object created after `SET ROLE aitherly_owner`
-- is owned by aitherly_owner, which never logs in.
-- Accepted decisions: ADR-003 (schema per module), ADR-006 (server-side access, RLS),
-- ADR-017 (runtime schema, single owner per table), ADR-018 (workspace_id everywhere).

DO $$
DECLARE r text;
BEGIN
  -- Object owner. NOLOGIN. BYPASSRLS is required only so SECURITY DEFINER functions
  -- (narrow, audited system functions) can read across tenants. No application
  -- process can log in as, or switch to, this role.
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'aitherly_owner') THEN
    CREATE ROLE aitherly_owner NOLOGIN BYPASSRLS;
  END IF;
  -- Module roles: NOLOGIN, no RLS bypass. One writing role per schema.
  FOREACH r IN ARRAY ARRAY['app_core','app_billing','app_audit','app_runtime','app_infra','app_vault',
                           'app_agents','app_design','app_founder','app_growth','site_reader','site_writer'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN NOBYPASSRLS', r);
    END IF;
  END LOOP;
  -- Login roles: no table privileges of their own. NOINHERIT, so a query only gains
  -- privileges after an explicit SET LOCAL ROLE app_<module> (fail-closed default).
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_login') THEN
    CREATE ROLE app_login LOGIN NOINHERIT NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'site_login') THEN
    CREATE ROLE site_login LOGIN NOINHERIT NOBYPASSRLS;
  END IF;
END $$;

GRANT app_core, app_billing, app_audit, app_runtime, app_infra, app_vault,
      app_agents, app_design, app_founder, app_growth TO app_login;
GRANT site_reader, site_writer TO site_login;

DO $$ BEGIN EXECUTE format('GRANT CREATE ON DATABASE %I TO aitherly_owner', current_database()); END $$;

-- Managed Postgres (Supabase): PostgreSQL 16+ gives the creator of a role ADMIN but not SET
-- membership unless createrole_self_grant is configured, so `SET ROLE aitherly_owner` below
-- would fail for a non-superuser migrator. Grant SET only (INHERIT FALSE): the migrator can
-- switch to the owner explicitly but never silently gains its privileges. Superusers skip this.
DO $$ BEGIN
  IF NOT (SELECT rolsuper FROM pg_roles WHERE rolname = current_user)
     AND NOT pg_has_role(current_user, 'aitherly_owner', 'SET') THEN
    EXECUTE format('GRANT aitherly_owner TO %I WITH INHERIT FALSE, SET TRUE', current_user);
  END IF;
END $$;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

SET ROLE aitherly_owner;

CREATE SCHEMA IF NOT EXISTS core;
CREATE SCHEMA IF NOT EXISTS billing;
CREATE SCHEMA IF NOT EXISTS audit;
CREATE SCHEMA IF NOT EXISTS runtime;
CREATE SCHEMA IF NOT EXISTS jobs;
CREATE SCHEMA IF NOT EXISTS infra;
CREATE SCHEMA IF NOT EXISTS agents;
CREATE SCHEMA IF NOT EXISTS design;
CREATE SCHEMA IF NOT EXISTS founder;
CREATE SCHEMA IF NOT EXISTS growth;

-- The workspace context of the current transaction. NULL when unset (fail closed).
CREATE OR REPLACE FUNCTION core.current_workspace_id() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.workspace_id', true), '')::uuid $$;

CREATE OR REPLACE FUNCTION core.current_user_id() RETURNS uuid
LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;

-- Immutable tenant ownership (tenancy review §2).
CREATE OR REPLACE FUNCTION core.forbid_workspace_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.workspace_id IS DISTINCT FROM OLD.workspace_id THEN
    RAISE EXCEPTION 'workspace_id is immutable on %.%', TG_TABLE_SCHEMA, TG_TABLE_NAME
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION core.touch_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at := now(); RETURN NEW; END $$;

-- Applies the standard fail-closed tenant policy, forced RLS and the immutability
-- trigger to one table. Used by every later migration so the policy text is
-- identical everywhere (the CI catalogue check verifies it).
CREATE OR REPLACE FUNCTION core.apply_tenant_policy(t regclass) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', t);
  EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', t);
  EXECUTE format('DROP POLICY IF EXISTS tenant_rw ON %s', t);
  EXECUTE format($p$CREATE POLICY tenant_rw ON %s
      USING (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)
      WITH CHECK (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)$p$, t);
  EXECUTE format('DROP TRIGGER IF EXISTS workspace_immutable ON %s', t);
  EXECUTE format('CREATE TRIGGER workspace_immutable BEFORE UPDATE OF workspace_id ON %s
      FOR EACH ROW EXECUTE FUNCTION core.forbid_workspace_change()', t);
END $$;

-- Registry of tenant tables, read by the catalogue check and the isolation tests.
CREATE TABLE IF NOT EXISTS core.tenant_table (
  table_name text PRIMARY KEY,
  owner_module text NOT NULL
);

RESET ROLE;
