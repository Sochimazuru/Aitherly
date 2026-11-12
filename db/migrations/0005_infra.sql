-- 0005 Infrastructure: vault secrets, the single publication path (artifacts), public
-- form submissions, usage events and the outbox. ADR-009 (amended), ADR-013 (amended).
SET ROLE aitherly_owner;

-- Envelope-encrypted secrets. Only app_vault can SELECT (ADR-009, C-12).
CREATE TABLE infra.secret (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  purpose      text NOT NULL,
  kek_id       text NOT NULL,
  wrapped_dek  bytea NOT NULL,
  dek_iv       bytea NOT NULL,
  iv           bytea NOT NULL,
  ciphertext   bytea NOT NULL,
  last4        text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  revoked_at   timestamptz,
  UNIQUE (id, workspace_id)
);
CREATE INDEX secret_ws_purpose_idx ON infra.secret(workspace_id, purpose);

CREATE TABLE core.ai_provider_setting (
  workspace_id  uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  provider      text NOT NULL CHECK (provider IN ('openai','anthropic','gemini')),
  secret_id     uuid NOT NULL,
  last4         text NOT NULL,
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active','invalid','revoked')),
  default_model text NOT NULL,
  verified_at   timestamptz,
  last_error    text,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, provider),
  FOREIGN KEY (secret_id, workspace_id) REFERENCES infra.secret(id, workspace_id)
);

CREATE TABLE infra.artifact (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id      uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  project_id        uuid,
  module            text NOT NULL,
  kind              text NOT NULL CHECK (kind IN ('landing_page','design_share','agent_output','export')),
  title             text NOT NULL,
  slug              text NOT NULL CHECK (slug ~ '^[a-z0-9][a-z0-9-]{2,62}$'),
  source_ref        text,
  published         boolean NOT NULL DEFAULT false,
  published_version integer,
  form_enabled      boolean NOT NULL DEFAULT false,
  created_by        uuid REFERENCES core."user"(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id),
  FOREIGN KEY (project_id, workspace_id) REFERENCES core.project(id, workspace_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX artifact_slug_uk ON infra.artifact(slug);
CREATE INDEX artifact_ws_idx ON infra.artifact(workspace_id, module, kind);
CREATE TRIGGER artifact_touch BEFORE UPDATE ON infra.artifact FOR EACH ROW EXECUTE FUNCTION core.touch_updated_at();

-- Immutable, sanitised content per version. Local storage adapter keeps the body in
-- Postgres; storage_key is the key an object-storage adapter would use.
CREATE TABLE infra.artifact_version (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  artifact_id  uuid NOT NULL,
  version      integer NOT NULL,
  storage_key  text NOT NULL,
  content_type text NOT NULL DEFAULT 'text/html',
  body         text NOT NULL,
  sha256       text NOT NULL,
  sanitizer    text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (artifact_id, version),
  FOREIGN KEY (artifact_id, workspace_id) REFERENCES infra.artifact(id, workspace_id) ON DELETE CASCADE
);

CREATE TABLE infra.form_submission (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  artifact_id  uuid NOT NULL,
  email        text NOT NULL,
  name         text,
  consent      boolean NOT NULL CHECK (consent),
  consent_text text NOT NULL,
  received_at  timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  FOREIGN KEY (artifact_id, workspace_id) REFERENCES infra.artifact(id, workspace_id) ON DELETE CASCADE
);
CREATE INDEX form_submission_idx ON infra.form_submission(workspace_id, artifact_id, received_at);

CREATE TABLE infra.usage_event (
  id           bigserial PRIMARY KEY,
  workspace_id uuid NOT NULL,
  run_id       uuid,
  step_seq     integer,
  provider     text NOT NULL,
  model        text NOT NULL,
  key_source   text NOT NULL CHECK (key_source IN ('platform','byok','none')),
  tokens_in    integer NOT NULL DEFAULT 0,
  tokens_out   integer NOT NULL DEFAULT 0,
  credits      integer NOT NULL DEFAULT 0,
  mock         boolean NOT NULL DEFAULT true,
  at           timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE CASCADE
);
CREATE INDEX usage_event_ws_idx ON infra.usage_event(workspace_id, at);

-- Domain events to other processes (system table, app_infra only).
CREATE TABLE infra.outbox (
  id            bigserial PRIMARY KEY,
  workspace_id  uuid,
  topic         text NOT NULL,
  payload       jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  dispatched_at timestamptz,
  attempts      integer NOT NULL DEFAULT 0,
  last_error    text
);
CREATE INDEX outbox_pending_idx ON infra.outbox(id) WHERE dispatched_at IS NULL;

SELECT core.apply_tenant_policy('infra.secret');
SELECT core.apply_tenant_policy('core.ai_provider_setting');
SELECT core.apply_tenant_policy('infra.artifact');
SELECT core.apply_tenant_policy('infra.artifact_version');
SELECT core.apply_tenant_policy('infra.form_submission');
SELECT core.apply_tenant_policy('infra.usage_event');
INSERT INTO core.tenant_table VALUES
  ('infra.secret','infra'),('core.ai_provider_setting','core'),('infra.artifact','infra'),
  ('infra.artifact_version','infra'),('infra.form_submission','infra'),('infra.usage_event','infra');

-- ── Public site host functions (site_reader / site_writer only) ────────────────
-- Returns only what a public page needs. Never returns workspace or user ids.
CREATE FUNCTION infra.resolve_published(p_slug text)
RETURNS TABLE (title text, kind text, version integer, content_type text, body text, form_enabled boolean, published_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, infra AS $$
  SELECT a.title, a.kind, v.version, v.content_type, v.body, a.form_enabled, v.created_at
  FROM infra.artifact a JOIN infra.artifact_version v ON v.artifact_id = a.id AND v.version = a.published_version
  WHERE a.slug = p_slug AND a.published
$$;

-- Accepts a consented opt-in for a published page with an enabled form. The workspace
-- is derived from the artifact, never supplied by the caller. Emits form.submitted.
CREATE FUNCTION infra.submit_form(p_slug text, p_email text, p_name text, p_consent boolean, p_consent_text text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, infra AS $$
DECLARE a record; sid uuid;
BEGIN
  IF NOT p_consent THEN RETURN false; END IF;
  IF p_email !~* '^[^@\s]{1,64}@[^@\s]{1,190}\.[a-z]{2,24}$' THEN RETURN false; END IF;
  SELECT id, workspace_id INTO a FROM infra.artifact WHERE slug = p_slug AND published AND form_enabled;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO infra.form_submission(workspace_id, artifact_id, email, name, consent, consent_text)
  VALUES (a.workspace_id, a.id, lower(trim(p_email)), nullif(trim(left(coalesce(p_name, ''), 120)), ''), true, left(p_consent_text, 500))
  RETURNING id INTO sid;
  INSERT INTO infra.outbox(workspace_id, topic, payload)
  VALUES (a.workspace_id, 'form.submitted', jsonb_build_object('submissionId', sid, 'artifactId', a.id));
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION infra.resolve_published(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION infra.submit_form(text, text, text, boolean, text) FROM PUBLIC;

RESET ROLE;
