-- 0007 Privileges: exactly one writing role per schema (database ownership review §3).
-- Cross-module reads are explicit SELECT grants. app_login and site_login hold nothing.
SET ROLE aitherly_owner;

GRANT USAGE ON SCHEMA core TO app_core, app_billing, app_audit, app_runtime, app_infra, app_vault,
  app_agents, app_design, app_founder, app_growth;
GRANT USAGE ON SCHEMA billing TO app_billing, app_core, app_runtime;
GRANT USAGE ON SCHEMA audit TO app_audit, app_core;
GRANT USAGE ON SCHEMA runtime TO app_runtime, app_agents, app_design, app_founder, app_growth, app_core;
GRANT USAGE ON SCHEMA jobs TO app_runtime;
GRANT USAGE ON SCHEMA infra TO app_infra, app_vault, app_runtime, app_core, app_design, app_growth, site_reader, site_writer;
GRANT USAGE ON SCHEMA agents TO app_agents;
GRANT USAGE ON SCHEMA design TO app_design;
GRANT USAGE ON SCHEMA founder TO app_founder;
GRANT USAGE ON SCHEMA growth TO app_growth;

-- Core (writer: app_core)
GRANT SELECT, INSERT, UPDATE, DELETE ON core.workspace, core.membership, core.invitation, core.project,
  core.project_brief, core.notification, core.ai_provider_setting TO app_core;
GRANT SELECT, UPDATE ON core."user" TO app_core;
-- Every module reads projects, briefs and its workspace through Core (ADR-020).
GRANT SELECT ON core.workspace, core.project, core.project_brief, core.membership TO
  app_billing, app_runtime, app_infra, app_agents, app_design, app_founder, app_growth;
GRANT SELECT ON core."user" TO app_runtime, app_agents;
GRANT SELECT ON core.ai_provider_setting TO app_runtime;
-- Notifications are written by the runtime and growth on behalf of Core's notify interface.
GRANT INSERT ON core.notification TO app_runtime, app_growth;

-- Billing (writer: app_billing)
GRANT SELECT, INSERT, UPDATE ON billing.subscription, billing.credit_grant, billing.credit_balance,
  billing.reservation, billing.quota_usage, billing.quota_reservation TO app_billing;
GRANT SELECT, INSERT ON billing.ledger_entry, billing.provider_event TO app_billing;
GRANT USAGE ON SEQUENCE billing.ledger_entry_id_seq TO app_billing;
GRANT SELECT ON billing.plan, billing.topup, billing.price_catalog TO app_billing, app_core, app_runtime;
GRANT SELECT ON billing.v_balance, billing.subscription, billing.credit_grant, billing.ledger_entry,
  billing.quota_usage TO app_core;
GRANT SELECT ON billing.reservation TO app_runtime;

-- Audit: insert-only for app_audit; tenant read for app_core (activity feeds).
GRANT INSERT ON audit.events TO app_audit;
GRANT USAGE ON SEQUENCE audit.events_id_seq TO app_audit;
GRANT SELECT ON audit.events TO app_core;

-- Runtime (writer: app_runtime). Modules read through the runtime public interface only.
GRANT SELECT, INSERT, UPDATE ON runtime.thread, runtime.run, runtime.message, runtime.run_step,
  runtime.approval, runtime.tool_call TO app_runtime;
GRANT SELECT, INSERT ON runtime.run_event TO app_runtime;
GRANT SELECT, INSERT, UPDATE ON runtime.agent_version TO app_runtime;
GRANT USAGE ON SEQUENCE runtime.run_event_id_seq TO app_runtime;
GRANT SELECT ON runtime.run, runtime.thread TO app_agents, app_design, app_founder, app_growth, app_core;
GRANT SELECT ON runtime.approval TO app_core;
GRANT SELECT ON runtime.agent_version TO app_agents;
GRANT SELECT, INSERT, UPDATE ON jobs.job TO app_runtime;
GRANT USAGE ON SEQUENCE jobs.job_id_seq TO app_runtime;
GRANT EXECUTE ON FUNCTION runtime.run_workspace(uuid), runtime.expired_leases(integer),
  runtime.orphaned_holds(integer) TO app_runtime;

-- Infra (writer: app_infra; secrets: app_vault only)
GRANT SELECT, INSERT, UPDATE ON infra.secret TO app_vault;
GRANT SELECT, INSERT, UPDATE ON infra.artifact, infra.artifact_version, infra.form_submission TO app_infra;
GRANT SELECT, INSERT ON infra.usage_event TO app_infra;
GRANT USAGE ON SEQUENCE infra.usage_event_id_seq TO app_infra;
GRANT SELECT, INSERT, UPDATE ON infra.outbox TO app_infra;
GRANT USAGE ON SEQUENCE infra.outbox_id_seq TO app_infra;
GRANT SELECT ON infra.artifact, infra.artifact_version TO app_design, app_growth;
GRANT SELECT ON infra.form_submission TO app_growth;
GRANT SELECT ON infra.usage_event TO app_core, app_runtime;
GRANT EXECUTE ON FUNCTION infra.resolve_published(text) TO site_reader;
GRANT EXECUTE ON FUNCTION infra.submit_form(text, text, text, boolean, text) TO site_writer;

-- Product modules
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA agents TO app_agents;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA design TO app_design;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA founder TO app_founder;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA growth TO app_growth;

-- Functions used by request authentication (called with app_core).
REVOKE ALL ON FUNCTION core.resolve_session(text), core.create_session(uuid, text, interval),
  core.revoke_session(text), core.list_user_workspaces(uuid), core.list_demo_users(),
  core.upsert_identity(text, text, text, text, boolean),
  core.create_workspace(uuid, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION core.resolve_session(text), core.create_session(uuid, text, interval),
  core.revoke_session(text), core.list_user_workspaces(uuid), core.list_demo_users(),
  core.upsert_identity(text, text, text, text, boolean),
  core.create_workspace(uuid, text, text, text, text) TO app_core;

RESET ROLE;
