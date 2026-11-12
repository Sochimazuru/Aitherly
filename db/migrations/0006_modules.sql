-- 0006 Product module schemas: agents (team presentation), design, founder, growth.
SET ROLE aitherly_owner;

-- ── Agents module (ADR-017: team presentation and selection only) ───────────────
CREATE TABLE agents.team (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  project_id   uuid,
  name         text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id),
  FOREIGN KEY (project_id, workspace_id) REFERENCES core.project(id, workspace_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX team_ws_project_uk ON agents.team(workspace_id, project_id) NULLS NOT DISTINCT;

CREATE TABLE agents.team_member (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  team_id      uuid NOT NULL,
  agent_key    text NOT NULL,
  display_name text NOT NULL,
  focus_note   text NOT NULL DEFAULT '',
  enabled      boolean NOT NULL DEFAULT true,
  position     integer NOT NULL DEFAULT 0,
  UNIQUE (team_id, agent_key),
  FOREIGN KEY (team_id, workspace_id) REFERENCES agents.team(id, workspace_id) ON DELETE CASCADE
);

CREATE TABLE agents.task (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id      uuid NOT NULL,
  team_id           uuid NOT NULL,
  title             text NOT NULL,
  status            text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','doing','done')),
  assignee_agent    text,
  created_by_run_id uuid,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (team_id, workspace_id) REFERENCES agents.team(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (created_by_run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE SET NULL (created_by_run_id)
);
CREATE INDEX task_ws_idx ON agents.task(workspace_id, team_id, status);

CREATE TABLE agents.handoff_suggestion (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  thread_id    uuid NOT NULL,
  from_run_id  uuid NOT NULL,
  from_agent   text NOT NULL,
  to_agent     text NOT NULL,
  reason       text NOT NULL,
  proposed_input jsonb NOT NULL DEFAULT '{}'::jsonb,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','dismissed')),
  accepted_run_id uuid,
  created_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (thread_id, workspace_id) REFERENCES runtime.thread(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (from_run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE CASCADE
);

-- ── Design module ───────────────────────────────────────────────────────────────
CREATE TABLE design.design_system (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  name         text NOT NULL,
  tokens       jsonb NOT NULL,
  version      integer NOT NULL DEFAULT 1,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id)
);

CREATE TABLE design.design_space (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id     uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  project_id       uuid NOT NULL,
  design_system_id uuid NOT NULL,
  name             text NOT NULL,
  platform         text NOT NULL DEFAULT 'web' CHECK (platform IN ('web','mobile')),
  brief            text NOT NULL DEFAULT '',
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id),
  FOREIGN KEY (project_id, workspace_id) REFERENCES core.project(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (design_system_id, workspace_id) REFERENCES design.design_system(id, workspace_id)
);
CREATE INDEX design_space_ws_idx ON design.design_space(workspace_id, project_id);

CREATE TABLE design.screen (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id       uuid NOT NULL,
  space_id           uuid NOT NULL,
  name               text NOT NULL,
  position           integer NOT NULL DEFAULT 0,
  current_version_id uuid,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id),
  FOREIGN KEY (space_id, workspace_id) REFERENCES design.design_space(id, workspace_id) ON DELETE CASCADE
);
CREATE INDEX screen_ws_idx ON design.screen(workspace_id, space_id, position);

CREATE TABLE design.screen_version (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id      uuid NOT NULL,
  screen_id         uuid NOT NULL,
  parent_version_id uuid,
  number            integer NOT NULL,
  html              text NOT NULL,
  source            text NOT NULL CHECK (source IN ('agent','op','restore','seed')),
  run_id            uuid,
  note              text NOT NULL DEFAULT '',
  created_by        uuid REFERENCES core."user"(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id),
  UNIQUE (screen_id, number),
  FOREIGN KEY (screen_id, workspace_id) REFERENCES design.screen(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (parent_version_id, workspace_id) REFERENCES design.screen_version(id, workspace_id),
  FOREIGN KEY (run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE SET NULL (run_id)
);
ALTER TABLE design.screen ADD FOREIGN KEY (current_version_id, workspace_id)
  REFERENCES design.screen_version(id, workspace_id) DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE design.screen_op (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id      uuid NOT NULL,
  screen_id         uuid NOT NULL,
  base_version_id   uuid NOT NULL,
  result_version_id uuid NOT NULL,
  ops               jsonb NOT NULL,
  created_by        uuid REFERENCES core."user"(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (screen_id, workspace_id) REFERENCES design.screen(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (base_version_id, workspace_id) REFERENCES design.screen_version(id, workspace_id),
  FOREIGN KEY (result_version_id, workspace_id) REFERENCES design.screen_version(id, workspace_id)
);

CREATE TABLE design.export (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  space_id     uuid NOT NULL,
  format       text NOT NULL CHECK (format IN ('aitherly-design','html','png')),
  screen_ids   uuid[] NOT NULL,
  file_name    text NOT NULL,
  content_type text NOT NULL,
  body         text NOT NULL,
  created_by   uuid REFERENCES core."user"(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (space_id, workspace_id) REFERENCES design.design_space(id, workspace_id) ON DELETE CASCADE
);
CREATE INDEX export_ws_idx ON design.export(workspace_id, space_id, created_at DESC);

-- ── Founder Intelligence ────────────────────────────────────────────────────────
-- provenance: verified | assumption | simulated | ai_generated | calculated
CREATE TABLE founder.assumption (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id   uuid NOT NULL,
  category     text NOT NULL CHECK (category IN ('customer','problem','demand','pricing','channel','cost','competition')),
  statement    text NOT NULL,
  provenance   text NOT NULL DEFAULT 'assumption' CHECK (provenance IN ('verified','assumption')),
  evidence     text NOT NULL DEFAULT '',
  confidence   integer NOT NULL DEFAULT 50 CHECK (confidence BETWEEN 0 AND 100),
  position     integer NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, workspace_id) REFERENCES core.project(id, workspace_id) ON DELETE CASCADE
);
CREATE INDEX assumption_ws_idx ON founder.assumption(workspace_id, project_id, position);

CREATE TABLE founder.analysis (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id   uuid NOT NULL,
  kind         text NOT NULL,
  run_id       uuid,
  content      jsonb NOT NULL,
  provenance   text NOT NULL DEFAULT 'ai_generated' CHECK (provenance IN ('ai_generated','calculated','simulated')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, workspace_id) REFERENCES core.project(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE SET NULL (run_id)
);
CREATE INDEX analysis_ws_idx ON founder.analysis(workspace_id, project_id, kind, created_at DESC);

CREATE TABLE founder.board_review (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id   uuid NOT NULL,
  run_id       uuid NOT NULL,
  lens_key     text NOT NULL,
  lens_name    text NOT NULL,
  stance       text NOT NULL CHECK (stance IN ('back','conditional','pass')),
  summary      text NOT NULL,
  points       jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, workspace_id) REFERENCES core.project(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE CASCADE
);
CREATE INDEX board_review_ws_idx ON founder.board_review(workspace_id, project_id);

CREATE TABLE founder.competitor (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id   uuid NOT NULL,
  run_id       uuid,
  name         text NOT NULL,
  category     text NOT NULL,
  positioning  text NOT NULL,
  price_note   text NOT NULL DEFAULT '',
  strengths    jsonb NOT NULL DEFAULT '[]'::jsonb,
  weaknesses   jsonb NOT NULL DEFAULT '[]'::jsonb,
  threat       integer NOT NULL CHECK (threat BETWEEN 1 AND 5),
  created_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, workspace_id) REFERENCES core.project(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE SET NULL (run_id)
);
CREATE INDEX competitor_ws_idx ON founder.competitor(workspace_id, project_id);

CREATE TABLE founder.persona_card (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id   uuid NOT NULL,
  run_id       uuid NOT NULL,
  code         text NOT NULL,
  name         text NOT NULL,
  age          integer NOT NULL,
  segment      text NOT NULL,
  income       integer NOT NULL,
  behaviour    text NOT NULL,
  objection    text NOT NULL,
  habit        text NOT NULL DEFAULT '',
  seed         integer NOT NULL,
  UNIQUE (id, workspace_id),
  UNIQUE (run_id, code),
  FOREIGN KEY (project_id, workspace_id) REFERENCES core.project(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE CASCADE
);
CREATE INDEX persona_ws_idx ON founder.persona_card(workspace_id, project_id, seed);

CREATE TABLE founder.panel_answer (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id          uuid NOT NULL,
  run_id                uuid NOT NULL,
  persona_id            uuid NOT NULL,
  buys                  boolean NOT NULL,
  purchases_first_month integer NOT NULL DEFAULT 0,
  reason_code           text NOT NULL,
  reason                text NOT NULL,
  objection             text NOT NULL,
  would_change_my_mind  text NOT NULL DEFAULT '',
  price_too_cheap       numeric(10,2) NOT NULL,
  price_cheap           numeric(10,2) NOT NULL,
  price_expensive       numeric(10,2) NOT NULL,
  price_too_expensive   numeric(10,2) NOT NULL,
  UNIQUE (run_id, persona_id),
  FOREIGN KEY (run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (persona_id, workspace_id) REFERENCES founder.persona_card(id, workspace_id) ON DELETE CASCADE
);

CREATE TABLE founder.pricing_study (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id   uuid NOT NULL,
  run_id       uuid,
  n            integer NOT NULL,
  dropped      integer NOT NULL,
  points       jsonb NOT NULL,
  median       jsonb NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, workspace_id) REFERENCES core.project(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE SET NULL (run_id)
);

CREATE TABLE founder.numbers (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id   uuid NOT NULL,
  version      integer NOT NULL,
  spec         jsonb NOT NULL,
  analysis     jsonb NOT NULL,
  created_by   uuid REFERENCES core."user"(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, project_id, version),
  FOREIGN KEY (project_id, workspace_id) REFERENCES core.project(id, workspace_id) ON DELETE CASCADE
);

CREATE TABLE founder.plan (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id   uuid NOT NULL,
  version      integer NOT NULL,
  verdict      text NOT NULL CHECK (verdict IN ('Profitable','Not yet','Incomplete')),
  checks       jsonb NOT NULL,
  sections     jsonb NOT NULL,
  source       text NOT NULL CHECK (source IN ('agent','edit','restore')),
  note         text NOT NULL DEFAULT '',
  run_id       uuid,
  created_by   uuid REFERENCES core."user"(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, project_id, version),
  FOREIGN KEY (project_id, workspace_id) REFERENCES core.project(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE SET NULL (run_id)
);

-- ── Growth (limited, approved subset: landing pages, opt-in waitlists, drafts) ──
CREATE TABLE growth.landing_page (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id   uuid NOT NULL,
  title        text NOT NULL,
  slug         text NOT NULL CHECK (slug ~ '^[a-z0-9][a-z0-9-]{2,62}$'),
  content      jsonb NOT NULL,
  artifact_id  uuid,
  status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','publishing','published')),
  created_by   uuid REFERENCES core."user"(id),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id),
  FOREIGN KEY (project_id, workspace_id) REFERENCES core.project(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (artifact_id, workspace_id) REFERENCES infra.artifact(id, workspace_id)
);
CREATE INDEX landing_page_ws_idx ON growth.landing_page(workspace_id, project_id);

CREATE TABLE growth.waitlist (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    uuid NOT NULL,
  landing_page_id uuid NOT NULL,
  name            text NOT NULL,
  consent_text    text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id),
  UNIQUE (landing_page_id),
  FOREIGN KEY (landing_page_id, workspace_id) REFERENCES growth.landing_page(id, workspace_id) ON DELETE CASCADE
);

CREATE TABLE growth.waitlist_entry (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL,
  waitlist_id   uuid NOT NULL,
  email         text NOT NULL CHECK (email = lower(email)),
  name          text,
  consent_text  text NOT NULL,
  consented_at  timestamptz NOT NULL,
  submission_id uuid,
  status        text NOT NULL DEFAULT 'subscribed' CHECK (status IN ('subscribed','unsubscribed')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (waitlist_id, email),
  FOREIGN KEY (waitlist_id, workspace_id) REFERENCES growth.waitlist(id, workspace_id) ON DELETE CASCADE
);

CREATE TABLE growth.outreach_draft (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  project_id   uuid NOT NULL,
  audience     text NOT NULL,
  channel      text NOT NULL CHECK (channel IN ('email','linkedin','community','other')),
  subject      text NOT NULL DEFAULT '',
  body         text NOT NULL,
  status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','ready','sent_manually')),
  run_id       uuid,
  sent_manually_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (project_id, workspace_id) REFERENCES core.project(id, workspace_id) ON DELETE CASCADE,
  FOREIGN KEY (run_id, workspace_id) REFERENCES runtime.run(id, workspace_id) ON DELETE SET NULL (run_id)
);
CREATE INDEX outreach_ws_idx ON growth.outreach_draft(workspace_id, project_id, status);

CREATE TABLE growth.suppression (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  contact_hash text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, contact_hash)
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'agents.team','agents.team_member','agents.task','agents.handoff_suggestion',
    'design.design_system','design.design_space','design.screen','design.screen_version','design.screen_op','design.export',
    'founder.assumption','founder.analysis','founder.board_review','founder.competitor','founder.persona_card',
    'founder.panel_answer','founder.pricing_study','founder.numbers','founder.plan',
    'growth.landing_page','growth.waitlist','growth.waitlist_entry','growth.outreach_draft','growth.suppression'] LOOP
    PERFORM core.apply_tenant_policy(t::regclass);
    INSERT INTO core.tenant_table VALUES (t, split_part(t, '.', 1));
  END LOOP;
END $$;

RESET ROLE;
