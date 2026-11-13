-- 0016 Production authentication: email/password (Argon2id), Google and GitHub identities,
-- single-use tokens, rate limiting, an email outbox and session metadata.
-- A dedicated role, app_auth (the identity service), is the only role that can touch these
-- tables. They are global system tables, not tenant tables: RLS for tenant data is unchanged.

-- Role creation runs as the migrator (superuser locally, Supabase "postgres" remotely).
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_auth') THEN
    CREATE ROLE app_auth NOLOGIN NOBYPASSRLS;
  END IF;
END $$;
GRANT app_auth TO app_login;

SET ROLE aitherly_owner;

-- Users: verification and deletion-request state. Email stays the unique, lower-case address.
ALTER TABLE core."user"
  ADD COLUMN email_verified_at timestamptz,
  ADD COLUMN deletion_requested_at timestamptz;
-- Demo personas count as verified (they never receive email).
UPDATE core."user" SET email_verified_at = created_at WHERE is_demo;

-- External identities (Google, GitHub). One row per provider account; never shared by users.
CREATE TABLE core.identity (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES core."user"(id) ON DELETE CASCADE,
  provider       text NOT NULL CHECK (provider IN ('google','github')),
  subject        text NOT NULL CHECK (length(subject) BETWEEN 1 AND 255),
  email          text,
  email_verified boolean NOT NULL DEFAULT false,
  display_name   text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_used_at   timestamptz,
  UNIQUE (provider, subject),
  UNIQUE (user_id, provider)
);

-- Password credentials (Argon2id PHC strings; parameters live inside the hash).
CREATE TABLE core.password_credential (
  user_id    uuid PRIMARY KEY REFERENCES core."user"(id) ON DELETE CASCADE,
  hash       text NOT NULL CHECK (hash LIKE '$argon2id$%'),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Single-use tokens, stored as SHA-256 hashes.
CREATE TABLE core.auth_token (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash  text NOT NULL UNIQUE,
  purpose     text NOT NULL CHECK (purpose IN ('verify_email','reset_password','change_email','oauth_signup')),
  user_id     uuid REFERENCES core."user"(id) ON DELETE CASCADE,
  email       text NOT NULL,
  data        jsonb NOT NULL DEFAULT '{}'::jsonb,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_token_user_idx ON core.auth_token(user_id, purpose) WHERE used_at IS NULL;

-- Rate-limit events (database-backed so limits hold across serverless instances).
CREATE TABLE core.auth_attempt (
  id   bigserial PRIMARY KEY,
  key  text NOT NULL,
  at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_attempt_key_idx ON core.auth_attempt(key, at DESC);

-- Outgoing email. The local adapter only captures; a provider adapter sends and records status.
CREATE TABLE core.email_outbox (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  to_email    text NOT NULL,
  template    text NOT NULL,
  subject     text NOT NULL,
  text_body   text NOT NULL,
  html_body   text NOT NULL,
  status      text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','captured','sent','failed')),
  provider    text,
  provider_id text,
  error       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  sent_at     timestamptz
);
CREATE INDEX email_outbox_status_idx ON core.email_outbox(status, created_at);

-- Session metadata: how the session was established, when, and re-authentication time.
ALTER TABLE core.session
  ADD COLUMN auth_method text NOT NULL DEFAULT 'demo',
  ADD COLUMN authenticated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN reauth_at timestamptz,
  ADD COLUMN last_seen_at timestamptz,
  ADD COLUMN user_agent text,
  ADD COLUMN ip_hash text;

-- ── Privileges: app_auth only. RLS on core.user stays; app_auth gets its own policy. ──
GRANT USAGE ON SCHEMA core TO app_auth;
GRANT SELECT, INSERT, UPDATE, DELETE ON core.identity, core.password_credential, core.auth_token TO app_auth;
GRANT SELECT, INSERT, DELETE ON core.auth_attempt TO app_auth;
GRANT USAGE ON SEQUENCE core.auth_attempt_id_seq TO app_auth;
GRANT SELECT, INSERT, UPDATE ON core.email_outbox TO app_auth;
GRANT SELECT, INSERT, UPDATE ON core.session TO app_auth;
GRANT SELECT, INSERT ON core."user" TO app_auth;
GRANT UPDATE (email, display_name, email_verified_at, deletion_requested_at, updated_at) ON core."user" TO app_auth;
CREATE POLICY identity_service ON core."user" FOR ALL TO app_auth USING (true) WITH CHECK (true);
GRANT EXECUTE ON FUNCTION core.create_workspace(uuid, text, text, text, text), core.list_user_workspaces(uuid) TO app_auth;
-- Account-level security events (no workspace): the identity service writes them, and a user
-- reads only their own (data->>'user_id'). Tenant audit policies are unchanged.
GRANT USAGE ON SCHEMA audit TO app_auth;
GRANT SELECT, INSERT ON audit.events TO app_auth;
GRANT USAGE ON SEQUENCE audit.events_id_seq TO app_auth;
CREATE POLICY account_insert ON audit.events FOR INSERT TO app_auth
  WITH CHECK (workspace_id IS NULL AND data ? 'user_id');
CREATE POLICY account_read ON audit.events FOR SELECT TO app_auth
  USING (workspace_id IS NULL AND data->>'user_id' = nullif(current_setting('app.user_id', true), ''));

-- Sessions created through the identity service record their method; resolve_session is unchanged.
CREATE FUNCTION core.prune_auth_attempts() RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
  WITH d AS (DELETE FROM core.auth_attempt WHERE at < now() - interval '1 day' RETURNING 1) SELECT count(*)::int FROM d
$$;
REVOKE ALL ON FUNCTION core.prune_auth_attempts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.prune_auth_attempts() TO app_auth;

RESET ROLE;
