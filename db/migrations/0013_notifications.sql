-- 0013 Notification centre: categories, per-user read/dismissed state and per-user preferences.
-- Read state moves off the notification row so a workspace-wide notice read by one member
-- stays unread for the others. Email preferences are stored but no email is ever sent
-- (the email adapter is a mock until a provider is deliberately integrated).
SET ROLE aitherly_owner;

CREATE FUNCTION core.notification_category(k text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN k LIKE 'run.%' THEN 'runs'
    WHEN k LIKE 'approval.%' THEN 'approvals'
    WHEN k LIKE 'founder.%' THEN 'founder'
    WHEN k LIKE 'design.%' THEN 'design'
    WHEN k LIKE 'growth.%' THEN 'growth'
    WHEN k LIKE 'project.%' THEN 'projects'
    WHEN k LIKE 'credits.%' OR k LIKE 'billing.%' THEN 'billing'
    WHEN k LIKE 'member.%' OR k LIKE 'invitation.%' THEN 'team'
    ELSE 'system' END
$$;

ALTER TABLE core.notification ADD COLUMN category text NOT NULL DEFAULT 'system'
  CHECK (category IN ('runs','approvals','founder','design','growth','projects','billing','team','system'));
UPDATE core.notification SET category = core.notification_category(kind);
CREATE FUNCTION core.notification_set_category() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.category := core.notification_category(NEW.kind); RETURN NEW; END $$;
CREATE TRIGGER notification_category BEFORE INSERT ON core.notification
  FOR EACH ROW EXECUTE FUNCTION core.notification_set_category();
ALTER TABLE core.notification ADD CONSTRAINT notification_id_ws_key UNIQUE (id, workspace_id);

CREATE TABLE core.notification_state (
  workspace_id    uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  notification_id uuid NOT NULL,
  user_id         uuid NOT NULL REFERENCES core."user"(id) ON DELETE CASCADE,
  read_at         timestamptz,
  dismissed_at    timestamptz,
  PRIMARY KEY (notification_id, user_id),
  FOREIGN KEY (notification_id, workspace_id) REFERENCES core.notification(id, workspace_id) ON DELETE CASCADE
);
CREATE INDEX notification_state_user_idx ON core.notification_state (workspace_id, user_id);

-- Carry over existing read state.
INSERT INTO core.notification_state(workspace_id, notification_id, user_id, read_at)
SELECT n.workspace_id, n.id, m.user_id, n.read_at
FROM core.notification n JOIN core.membership m ON m.workspace_id = n.workspace_id
WHERE n.read_at IS NOT NULL AND (n.user_id IS NULL OR n.user_id = m.user_id)
ON CONFLICT DO NOTHING;

CREATE TABLE core.notification_preference (
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES core."user"(id) ON DELETE CASCADE,
  category     text NOT NULL CHECK (category IN ('runs','approvals','founder','design','growth','projects','billing','team','system')),
  in_app       boolean NOT NULL DEFAULT true,
  email        boolean NOT NULL DEFAULT false,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, user_id, category)
);

SELECT core.apply_tenant_policy('core.notification_state');
SELECT core.apply_tenant_policy('core.notification_preference');
INSERT INTO core.tenant_table VALUES ('core.notification_state','core'),('core.notification_preference','core');

GRANT SELECT, INSERT, UPDATE, DELETE ON core.notification_state, core.notification_preference TO app_core;
GRANT INSERT ON core.notification TO app_design, app_founder, app_billing;

RESET ROLE;
