-- AL BUNYAN Phase 1A Foundation Schema (UAE-First Multi-Tenant PostgreSQL)
-- Preserves NUMERIC(18,4) monetary precision, strict foreign keys, and fail-closed RLS.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bunyan_app') THEN
    CREATE ROLE bunyan_app NOLOGIN;
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION app_current_tenant_id()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN COALESCE(current_setting('app.current_tenant_id', true), '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN current_setting('app.current_tenant_id', true)::uuid
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION app_current_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN COALESCE(current_setting('app.current_user_id', true), '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN current_setting('app.current_user_id', true)::uuid
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION app_is_platform_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(current_setting('app.is_platform_admin', true), 'false') = 'true';
$$;

CREATE OR REPLACE FUNCTION set_row_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION prevent_immutable_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'immutable_audit_logs is append-only; UPDATE and DELETE operations are prohibited.'
    USING ERRCODE = '42501';
END;
$$;

CREATE TABLE IF NOT EXISTS tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$'),
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 200),
  name_ar TEXT,
  country_code CHAR(2) NOT NULL DEFAULT 'AE' CHECK (country_code ~ '^[A-Z]{2}$'),
  currency_code CHAR(3) NOT NULL DEFAULT 'AED' CHECK (currency_code ~ '^[A-Z]{3}$'),
  trn_number TEXT CHECK (trn_number IS NULL OR trn_number ~ '^[0-9]{15}$'),
  baseline_reserve_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (baseline_reserve_aed >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firebase_uid TEXT NOT NULL UNIQUE CHECK (char_length(trim(firebase_uid)) BETWEEN 1 AND 128),
  email TEXT NOT NULL UNIQUE CHECK (char_length(trim(email)) BETWEEN 3 AND 254),
  display_name TEXT NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 160),
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_platform_admin BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  org_role TEXT NOT NULL CHECK (
    org_role IN ('owner', 'admin', 'project_manager', 'engineer', 'accountant', 'viewer')
  ),
  structural_role TEXT NOT NULL DEFAULT 'readonly_reviewer' CHECK (
    structural_role IN (
      'structural_engineer',
      'project_engineer',
      'project_manager',
      'administrator',
      'readonly_reviewer'
    )
  ),
  approval_limit_aed NUMERIC(18,4) NOT NULL DEFAULT 0.0000 CHECK (approval_limit_aed >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_tenant_memberships_tenant_user UNIQUE (tenant_id, user_id)
);

CREATE TABLE IF NOT EXISTS immutable_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  actor_user_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  actor_firebase_uid TEXT,
  action TEXT NOT NULL CHECK (char_length(trim(action)) BETWEEN 2 AND 120),
  entity_type TEXT NOT NULL CHECK (char_length(trim(entity_type)) BETWEEN 2 AND 80),
  entity_id TEXT NOT NULL CHECK (char_length(trim(entity_id)) BETWEEN 1 AND 128),
  request_id TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  payload_sha256 TEXT NOT NULL CHECK (payload_sha256 ~ '^[a-f0-9]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for tenant isolation queries & audit history lookups
CREATE INDEX IF NOT EXISTS idx_tenants_status ON tenants (status);
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (lower(email));
CREATE INDEX IF NOT EXISTS idx_memberships_tenant_status ON tenant_memberships (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_memberships_user_status ON tenant_memberships (user_id, status);
CREATE INDEX IF NOT EXISTS idx_audit_tenant_created ON immutable_audit_logs (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON immutable_audit_logs (tenant_id, entity_type, entity_id);

-- Updated-at triggers
DROP TRIGGER IF EXISTS trg_tenants_updated_at ON tenants;
CREATE TRIGGER trg_tenants_updated_at
  BEFORE UPDATE ON tenants
  FOR EACH ROW EXECUTE FUNCTION set_row_updated_at();

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_row_updated_at();

DROP TRIGGER IF EXISTS trg_memberships_updated_at ON tenant_memberships;
CREATE TRIGGER trg_memberships_updated_at
  BEFORE UPDATE ON tenant_memberships
  FOR EACH ROW EXECUTE FUNCTION set_row_updated_at();

-- Immutability trigger on audit logs
DROP TRIGGER IF EXISTS trg_immutable_audit_no_mutate ON immutable_audit_logs;
CREATE TRIGGER trg_immutable_audit_no_mutate
  BEFORE UPDATE OR DELETE ON immutable_audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_immutable_audit_mutation();

-- Least-privilege grants to bunyan_app role
GRANT USAGE ON SCHEMA public TO bunyan_app;
GRANT SELECT, INSERT, UPDATE ON tenants TO bunyan_app;
GRANT SELECT, INSERT, UPDATE ON users TO bunyan_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_memberships TO bunyan_app;
GRANT SELECT, INSERT ON immutable_audit_logs TO bunyan_app;

-- Enable and FORCE Row-Level Security on all tenant-scoped and identity tables
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;

ALTER TABLE tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_memberships FORCE ROW LEVEL SECURITY;

ALTER TABLE immutable_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE immutable_audit_logs FORCE ROW LEVEL SECURITY;

-- Tenants RLS: active tenant or platform admin only
DROP POLICY IF EXISTS tenants_isolation_select ON tenants;
CREATE POLICY tenants_isolation_select ON tenants
  FOR SELECT
  USING (app_is_platform_admin() OR id = app_current_tenant_id());

DROP POLICY IF EXISTS tenants_isolation_modify ON tenants;
CREATE POLICY tenants_isolation_modify ON tenants
  FOR ALL
  USING (app_is_platform_admin() OR id = app_current_tenant_id())
  WITH CHECK (app_is_platform_admin() OR id = app_current_tenant_id());

-- Users RLS: self (by UUID or Firebase UID) or co-tenant member lookup or platform admin
DROP POLICY IF EXISTS users_isolation_select ON users;
CREATE POLICY users_isolation_select ON users
  FOR SELECT
  USING (
    app_is_platform_admin()
    OR id = app_current_user_id()
    OR firebase_uid = NULLIF(current_setting('app.current_firebase_uid', true), '')
    OR EXISTS (
      SELECT 1
      FROM tenant_memberships tm
      WHERE tm.user_id = users.id
        AND tm.tenant_id = app_current_tenant_id()
    )
  );

DROP POLICY IF EXISTS users_isolation_update ON users;
CREATE POLICY users_isolation_update ON users
  FOR UPDATE
  USING (app_is_platform_admin() OR id = app_current_user_id())
  WITH CHECK (app_is_platform_admin() OR id = app_current_user_id());

-- Tenant memberships RLS: strict tenant_id match
DROP POLICY IF EXISTS tenant_memberships_isolation ON tenant_memberships;
CREATE POLICY tenant_memberships_isolation ON tenant_memberships
  FOR ALL
  USING (app_is_platform_admin() OR tenant_id = app_current_tenant_id())
  WITH CHECK (app_is_platform_admin() OR tenant_id = app_current_tenant_id());

-- Immutable audit logs RLS: append-only & strict tenant_id match
DROP POLICY IF EXISTS immutable_audit_logs_select ON immutable_audit_logs;
CREATE POLICY immutable_audit_logs_select ON immutable_audit_logs
  FOR SELECT
  USING (app_is_platform_admin() OR tenant_id = app_current_tenant_id());

DROP POLICY IF EXISTS immutable_audit_logs_insert ON immutable_audit_logs;
CREATE POLICY immutable_audit_logs_insert ON immutable_audit_logs
  FOR INSERT
  WITH CHECK (app_is_platform_admin() OR tenant_id = app_current_tenant_id());
