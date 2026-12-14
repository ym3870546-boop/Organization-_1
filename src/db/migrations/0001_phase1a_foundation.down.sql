-- AL BUNYAN Phase 1A Foundation Rollback Migration (0001 Down)

DROP POLICY IF EXISTS immutable_audit_logs_insert ON immutable_audit_logs;
DROP POLICY IF EXISTS immutable_audit_logs_select ON immutable_audit_logs;
DROP POLICY IF EXISTS tenant_memberships_isolation ON tenant_memberships;
DROP POLICY IF EXISTS users_isolation_update ON users;
DROP POLICY IF EXISTS users_isolation_select ON users;
DROP POLICY IF EXISTS tenants_isolation_modify ON tenants;
DROP POLICY IF EXISTS tenants_isolation_select ON tenants;

DROP TRIGGER IF EXISTS trg_immutable_audit_no_mutate ON immutable_audit_logs;
DROP TRIGGER IF EXISTS trg_memberships_updated_at ON tenant_memberships;
DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
DROP TRIGGER IF EXISTS trg_tenants_updated_at ON tenants;

DROP TABLE IF EXISTS immutable_audit_logs;
DROP TABLE IF EXISTS tenant_memberships;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS tenants;

DROP FUNCTION IF EXISTS prevent_immutable_audit_mutation();
DROP FUNCTION IF EXISTS set_row_updated_at();
DROP FUNCTION IF EXISTS app_is_platform_admin();
DROP FUNCTION IF EXISTS app_current_user_id();
DROP FUNCTION IF EXISTS app_current_tenant_id();
