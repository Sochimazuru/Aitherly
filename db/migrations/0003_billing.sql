-- 0003 Billing (owned by Core/Billing): plans, price catalogue, credit ledger with
-- grant buckets, reservations, quotas. ADR-010 as accepted with the approved policy:
-- reserve up front, settle actual billable work, release unused credits, fully refund
-- platform-failed runs with no usable output.
SET ROLE aitherly_owner;

CREATE TABLE billing.plan (
  key             text PRIMARY KEY,
  name            text NOT NULL,
  monthly_credits integer NOT NULL CHECK (monthly_credits >= 0),
  price_cents     integer NOT NULL CHECK (price_cents >= 0),
  byok            boolean NOT NULL DEFAULT false,
  features        jsonb NOT NULL DEFAULT '[]'::jsonb,
  quotas          jsonb NOT NULL DEFAULT '{}'::jsonb,
  position        integer NOT NULL DEFAULT 0
);

CREATE TABLE billing.topup (
  key         text PRIMARY KEY,
  name        text NOT NULL,
  credits     integer NOT NULL CHECK (credits > 0),
  price_cents integer NOT NULL,
  expires_days integer
);

-- Prices per model step tier and per child, used to size reservations.
CREATE TABLE billing.price_catalog (
  action      text PRIMARY KEY,
  credits     integer NOT NULL CHECK (credits >= 0),
  pricing     text NOT NULL CHECK (pricing IN ('per_step','per_child','fixed','free')),
  description text NOT NULL
);

CREATE TABLE billing.subscription (
  workspace_id  uuid PRIMARY KEY REFERENCES core.workspace(id) ON DELETE CASCADE,
  plan_key      text NOT NULL REFERENCES billing.plan(key),
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active','trialing','past_due','cancelled')),
  provider      text NOT NULL DEFAULT 'mock',
  provider_ref  text,
  period_start  date NOT NULL DEFAULT date_trunc('month', now())::date,
  period_end    date NOT NULL DEFAULT (date_trunc('month', now()) + interval '1 month')::date,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Payment-provider webhook deduplication (system table, no tenant access).
CREATE TABLE billing.provider_event (
  provider     text NOT NULL,
  event_id     text NOT NULL,
  workspace_id uuid,
  type         text NOT NULL,
  payload      jsonb NOT NULL,
  received_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, event_id)
);

CREATE TABLE billing.credit_grant (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  bucket       text NOT NULL CHECK (bucket IN ('monthly','topup','promo','legacy')),
  amount       integer NOT NULL CHECK (amount > 0),
  remaining    integer NOT NULL CHECK (remaining >= 0),
  expires_at   timestamptz,
  source       text NOT NULL,
  source_ref   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, workspace_id),
  CHECK (remaining <= amount)
);
CREATE INDEX credit_grant_ws_idx ON billing.credit_grant(workspace_id, bucket, expires_at);
CREATE UNIQUE INDEX credit_grant_source_uk ON billing.credit_grant(workspace_id, source, source_ref) WHERE source_ref IS NOT NULL;

-- One row per workspace. Locked FOR UPDATE by every reservation (serialises concurrent T1s).
CREATE TABLE billing.credit_balance (
  workspace_id uuid PRIMARY KEY REFERENCES core.workspace(id) ON DELETE CASCADE,
  held         integer NOT NULL DEFAULT 0 CHECK (held >= 0),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE billing.reservation (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id          uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  parent_reservation_id uuid,
  action                text NOT NULL,
  amount_held           integer NOT NULL CHECK (amount_held >= 0),
  amount_settled        integer NOT NULL DEFAULT 0 CHECK (amount_settled >= 0),
  status                text NOT NULL DEFAULT 'held' CHECK (status IN ('held','settled','released')),
  close_reason          text,
  idempotency_key       text,
  run_id                uuid,
  created_at            timestamptz NOT NULL DEFAULT now(),
  closed_at             timestamptz,
  UNIQUE (id, workspace_id),
  CHECK (amount_settled <= amount_held),
  FOREIGN KEY (parent_reservation_id, workspace_id) REFERENCES billing.reservation(id, workspace_id)
);
CREATE INDEX reservation_ws_status_idx ON billing.reservation(workspace_id, status, created_at);
CREATE UNIQUE INDEX reservation_idem_uk ON billing.reservation(workspace_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE billing.ledger_entry (
  id             bigserial PRIMARY KEY,
  workspace_id   uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  kind           text NOT NULL CHECK (kind IN ('grant','debit','expire','adjust')),
  amount         integer NOT NULL,
  grant_id       uuid,
  reservation_id uuid,
  memo           text NOT NULL DEFAULT '',
  at             timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (grant_id, workspace_id) REFERENCES billing.credit_grant(id, workspace_id),
  FOREIGN KEY (reservation_id, workspace_id) REFERENCES billing.reservation(id, workspace_id)
);
CREATE INDEX ledger_ws_at_idx ON billing.ledger_entry(workspace_id, at DESC);

CREATE TABLE billing.quota_usage (
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  quota_key    text NOT NULL,
  period_start date NOT NULL,
  limit_value  integer NOT NULL,
  used         integer NOT NULL DEFAULT 0 CHECK (used >= 0),
  reserved     integer NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  PRIMARY KEY (workspace_id, quota_key, period_start)
);

CREATE TABLE billing.quota_reservation (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES core.workspace(id) ON DELETE CASCADE,
  quota_key    text NOT NULL,
  period_start date NOT NULL,
  amount       integer NOT NULL CHECK (amount > 0),
  status       text NOT NULL DEFAULT 'held' CHECK (status IN ('held','settled','released')),
  run_id       uuid,
  created_at   timestamptz NOT NULL DEFAULT now(),
  closed_at    timestamptz,
  FOREIGN KEY (workspace_id, quota_key, period_start) REFERENCES billing.quota_usage(workspace_id, quota_key, period_start)
);
CREATE INDEX quota_reservation_ws_idx ON billing.quota_reservation(workspace_id, status);

SELECT core.apply_tenant_policy('billing.subscription');
SELECT core.apply_tenant_policy('billing.credit_grant');
SELECT core.apply_tenant_policy('billing.credit_balance');
SELECT core.apply_tenant_policy('billing.reservation');
SELECT core.apply_tenant_policy('billing.ledger_entry');
SELECT core.apply_tenant_policy('billing.quota_usage');
SELECT core.apply_tenant_policy('billing.quota_reservation');
INSERT INTO core.tenant_table VALUES
  ('billing.subscription','billing'),('billing.credit_grant','billing'),('billing.credit_balance','billing'),
  ('billing.reservation','billing'),('billing.ledger_entry','billing'),('billing.quota_usage','billing'),
  ('billing.quota_reservation','billing');

-- Available credits = remaining in unexpired grants − held reservations.
CREATE VIEW billing.v_balance WITH (security_invoker = true) AS
SELECT b.workspace_id,
       coalesce((SELECT sum(g.remaining) FROM billing.credit_grant g
                 WHERE g.workspace_id = b.workspace_id AND (g.expires_at IS NULL OR g.expires_at > now())), 0)::integer AS remaining,
       b.held,
       (coalesce((SELECT sum(g.remaining) FROM billing.credit_grant g
                  WHERE g.workspace_id = b.workspace_id AND (g.expires_at IS NULL OR g.expires_at > now())), 0) - b.held)::integer AS available
FROM billing.credit_balance b;

RESET ROLE;
