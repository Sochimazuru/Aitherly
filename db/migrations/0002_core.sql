-- 0002 Core: identity, tenancy, projects, project brief, notifications, audit.
SET ROLE aitherly_owner;

CREATE TABLE core."user" (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL,
  display_name  text NOT NULL,
  title         text,
  idp_provider  text NOT NULL DEFAULT 'demo',
  idp_subject   text NOT NULL,
  is_demo       boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_email_lower CHECK (email = lower(email))
);
CREATE UNIQUE INDEX user_email_uk ON core."user"(email);
CREATE UNIQUE INDEX user_idp_uk ON core."user"(idp_provider, idp_subject);
CREATE TRIGGER user_touch BEFORE UPDATE ON core."user" FOR EACH ROW EXECUTE FUNCTION core.touch_updated_at();

-- Sessions are global and never readable by application roles. Lookup and creation go
-- through SECURITY DEFINER functions below, keyed by a SHA-256 hash of the cookie token.
CREATE TABLE core.session (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash  text NOT NULL UNIQUE,
  user_id     uuid NOT NULL REFERENCES core."user"(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  revoked_at  timestamptz
);

CREATE TABLE core.workspace (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  slug        text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,46}$'),
  kind        text NOT NULL DEFAULT 'team' CHECK (kind IN ('personal','team')),
  plan_key    text NOT NULL DEFAULT 'starter',
  settings    jsonb NOT NULL DEFAULT '{}'::jsonb,
  onboarded_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER workspace_touch BEFORE UPDATE ON core.workspace FOR EACH ROW EXECUTE FUNCTION core.touch_updated_at();

CREATE TABLE core.membership (
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES core."user"(id) ON DELETE CASCADE,
  role         text NOT NULL CHECK (role IN ('owner','admin','member','viewer')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, user_id)
);
CREATE INDEX membership_user_idx ON core.membership(user_id);

CREATE TABLE core.invitation (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  email        text NOT NULL CHECK (email = lower(email)),
  role         text NOT NULL CHECK (role IN ('admin','member','viewer')),
  token_hash   text NOT NULL UNIQUE,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','revoked')),
  invited_by   uuid REFERENCES core."user"(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL DEFAULT now() + interval '14 days'
);
CREATE INDEX invitation_ws_email_idx ON core.invitation(workspace_id, email);

CREATE TABLE core.project (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  name         text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  tagline      text NOT NULL DEFAULT '',
  stage        text NOT NULL DEFAULT 'idea' CHECK (stage IN ('idea','validation','strategy','design','launch')),
  archived     boolean NOT NULL DEFAULT false,
  created_by   uuid REFERENCES core."user"(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id)
);
CREATE INDEX project_ws_created_idx ON core.project(workspace_id, created_at);
CREATE TRIGGER project_touch BEFORE UPDATE ON core.project FOR EACH ROW EXECUTE FUNCTION core.touch_updated_at();

-- ADR-020: the project brief belongs to Core so every module can read it.
CREATE TABLE core.project_brief (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id   uuid NOT NULL,
  project_id     uuid NOT NULL,
  version        integer NOT NULL,
  problem        text NOT NULL DEFAULT '',
  customer       text NOT NULL DEFAULT '',
  solution       text NOT NULL DEFAULT '',
  market         text NOT NULL DEFAULT '',
  business_model text NOT NULL DEFAULT '',
  differentiation text NOT NULL DEFAULT '',
  created_by     uuid REFERENCES core."user"(id),
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, project_id, version),
  FOREIGN KEY (project_id, workspace_id) REFERENCES core.project(id, workspace_id) ON DELETE CASCADE
);

CREATE TABLE core.notification (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  user_id      uuid REFERENCES core."user"(id) ON DELETE CASCADE,
  kind         text NOT NULL,
  title        text NOT NULL,
  body         text NOT NULL DEFAULT '',
  link         text,
  read_at      timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_ws_idx ON core.notification(workspace_id, created_at DESC);

-- Insert-only audit log. workspace_id NULL = platform event (not tenant-readable).
CREATE TABLE audit.events (
  id            bigserial PRIMARY KEY,
  workspace_id  uuid,
  actor_kind    text NOT NULL CHECK (actor_kind IN ('user','agent','system')),
  actor_id      text,
  action        text NOT NULL,
  target_kind   text,
  target_id     text,
  data          jsonb NOT NULL DEFAULT '{}'::jsonb,
  at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_ws_at_idx ON audit.events(workspace_id, at DESC);
ALTER TABLE audit.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit.events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_read ON audit.events FOR SELECT
  USING (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
CREATE POLICY tenant_insert ON audit.events FOR INSERT
  WITH CHECK (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);

-- Tenant policies.
SELECT core.apply_tenant_policy('core.membership');
SELECT core.apply_tenant_policy('core.invitation');
SELECT core.apply_tenant_policy('core.project');
SELECT core.apply_tenant_policy('core.project_brief');
SELECT core.apply_tenant_policy('core.notification');
-- Members may list their own memberships across workspaces (workspace switcher).
CREATE POLICY own_memberships ON core.membership FOR SELECT
  USING (user_id = nullif(current_setting('app.user_id', true), '')::uuid);

-- core.workspace is the tenant itself: visible when it is the current context.
ALTER TABLE core.workspace ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.workspace FORCE ROW LEVEL SECURITY;
CREATE POLICY current_ws ON core.workspace
  USING (id = nullif(current_setting('app.workspace_id', true), '')::uuid)
  WITH CHECK (id = nullif(current_setting('app.workspace_id', true), '')::uuid);

-- core.user: global identity. Visible to yourself and to people you share a workspace with.
CREATE FUNCTION core.is_comember(other uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core AS $$
  SELECT EXISTS (
    SELECT 1 FROM core.membership a JOIN core.membership b ON a.workspace_id = b.workspace_id
    WHERE a.user_id = nullif(current_setting('app.user_id', true), '')::uuid AND b.user_id = other)
$$;
ALTER TABLE core."user" ENABLE ROW LEVEL SECURITY;
ALTER TABLE core."user" FORCE ROW LEVEL SECURITY;
CREATE POLICY self_or_comember ON core."user" FOR SELECT
  USING (id = nullif(current_setting('app.user_id', true), '')::uuid OR core.is_comember(id));
CREATE POLICY self_update ON core."user" FOR UPDATE
  USING (id = nullif(current_setting('app.user_id', true), '')::uuid)
  WITH CHECK (id = nullif(current_setting('app.user_id', true), '')::uuid);

INSERT INTO core.tenant_table VALUES
  ('core.membership','core'),('core.invitation','core'),('core.project','core'),
  ('core.project_brief','core'),('core.notification','core');

-- ── System functions (SECURITY DEFINER, narrow) ─────────────────────────────────
-- Resolve a session cookie hash to a user. Returns nothing for expired or revoked sessions.
CREATE FUNCTION core.resolve_session(p_token_hash text)
RETURNS TABLE (user_id uuid, email text, display_name text, title text, is_demo boolean, expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core AS $$
  SELECT u.id, u.email, u.display_name, u.title, u.is_demo, s.expires_at
  FROM core.session s JOIN core."user" u ON u.id = s.user_id
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
$$;

CREATE FUNCTION core.create_session(p_user_id uuid, p_token_hash text, p_ttl interval)
RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
  INSERT INTO core.session(user_id, token_hash, expires_at) VALUES (p_user_id, p_token_hash, now() + p_ttl) RETURNING id
$$;

CREATE FUNCTION core.revoke_session(p_token_hash text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
  UPDATE core.session SET revoked_at = now() WHERE token_hash = p_token_hash AND revoked_at IS NULL
$$;

-- Workspaces a user belongs to, for the switcher and for request authorization.
CREATE FUNCTION core.list_user_workspaces(p_user_id uuid)
RETURNS TABLE (workspace_id uuid, name text, slug text, kind text, plan_key text, role text, onboarded_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core AS $$
  SELECT w.id, w.name, w.slug, w.kind, w.plan_key, m.role, w.onboarded_at
  FROM core.membership m JOIN core.workspace w ON w.id = m.workspace_id
  WHERE m.user_id = p_user_id ORDER BY w.kind DESC, w.created_at
$$;

-- Demo identity provider: list demo personas for the development sign-in screen only.
CREATE FUNCTION core.list_demo_users()
RETURNS TABLE (user_id uuid, email text, display_name text, title text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core AS $$
  SELECT id, email, display_name, title FROM core."user" WHERE is_demo AND idp_provider = 'demo' ORDER BY created_at
$$;

-- Find or create a user from an identity-provider assertion (demo provider locally).
CREATE FUNCTION core.upsert_identity(p_provider text, p_subject text, p_email text, p_name text, p_is_demo boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
DECLARE uid uuid;
BEGIN
  SELECT id INTO uid FROM core."user" WHERE idp_provider = p_provider AND idp_subject = p_subject;
  IF uid IS NULL THEN
    INSERT INTO core."user"(email, display_name, idp_provider, idp_subject, is_demo)
    VALUES (lower(p_email), p_name, p_provider, p_subject, p_is_demo) RETURNING id INTO uid;
  END IF;
  RETURN uid;
END $$;

-- Create a workspace with its first owner. Used at sign-up (personal workspace) and
-- for "new workspace". Runs as owner because the creator has no context yet.
CREATE FUNCTION core.create_workspace(p_user_id uuid, p_name text, p_slug text, p_kind text, p_plan text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
DECLARE wid uuid;
BEGIN
  INSERT INTO core.workspace(name, slug, kind, plan_key) VALUES (p_name, p_slug, p_kind, p_plan) RETURNING id INTO wid;
  INSERT INTO core.membership(workspace_id, user_id, role) VALUES (wid, p_user_id, 'owner');
  RETURN wid;
END $$;

RESET ROLE;
