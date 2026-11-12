-- 0010 Grant corrections found while seeding.
SET ROLE aitherly_owner;
GRANT SELECT ON billing.v_balance TO app_billing;
RESET ROLE;
