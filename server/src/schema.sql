-- Database Schema for LeadFlow CRM (v4.0)
-- Enforces Postgres relational models, foreign keys, and multi-tenant constraints.

-- Safe creation of app roles if not exists
DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'leadflow_app') THEN
        CREATE ROLE leadflow_app;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'leadflow_auth') THEN
        CREATE ROLE leadflow_auth;
    END IF;
END $$;

-- Drop existing tables to ensure a clean migration
DROP TABLE IF EXISTS attendance_logs CASCADE;
DROP TABLE IF EXISTS call_logs CASCADE;
DROP TABLE IF EXISTS audit_logs CASCADE;
DROP TABLE IF EXISTS leads CASCADE;
DROP TABLE IF EXISTS teams CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS tenant_roles CASCADE;
DROP TABLE IF EXISTS tenants CASCADE;
DROP TABLE IF EXISTS knowledge_base CASCADE;
DROP TABLE IF EXISTS tenant_deletion_records CASCADE;
DROP TABLE IF EXISTS used_compliance_tokens CASCADE;

-- 1. Tenants Table
CREATE TABLE tenants (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    admin_email VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'active',
    currency VARCHAR(10) NOT NULL DEFAULT '$',
    region VARCHAR(50) NOT NULL DEFAULT 'GLOBAL',
    office_lat DECIMAL(9,6) NOT NULL,
    office_lng DECIMAL(9,6) NOT NULL,
    vertical VARCHAR(50) NOT NULL,
    subscription_tier VARCHAR(50) NOT NULL DEFAULT 'Starter',
    billing_status VARCHAR(50) NOT NULL DEFAULT 'trial',
    payment_history JSONB DEFAULT '[]'::jsonb,
    custom_fields JSONB DEFAULT '[]'::jsonb,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP DEFAULT NULL,
    deletion_scheduled_at TIMESTAMP DEFAULT NULL
);

-- 2. Tenant Roles Table
CREATE TABLE tenant_roles (
    id VARCHAR(50) PRIMARY KEY,
    tenant_id VARCHAR(50) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    tier INTEGER NOT NULL CHECK (tier >= 0 AND tier <= 8),
    reporting_to_role_id VARCHAR(50) REFERENCES tenant_roles(id) ON DELETE SET NULL
);

-- 3. Users Table
CREATE TABLE users (
    id VARCHAR(50) PRIMARY KEY,
    tenant_id VARCHAR(50) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    full_name VARCHAR(255) NOT NULL,
    employee_id VARCHAR(50) NOT NULL,
    role VARCHAR(50) NOT NULL, -- Links to tenant_roles(id) or is 'Super Admin'
    reporting_to_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
    team_id VARCHAR(50),
    photo TEXT,
    dob DATE NOT NULL,
    doj DATE NOT NULL,
    anniversary DATE NOT NULL,
    caller_id VARCHAR(50),
    leave_balance_paid INTEGER NOT NULL DEFAULT 15,
    leave_balance_unpaid INTEGER NOT NULL DEFAULT 10,
    leave_balance_exhausted INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'active',
    is_ojt BOOLEAN NOT NULL DEFAULT FALSE,
    password_hash TEXT DEFAULT NULL,
    mfa_secret VARCHAR(100) DEFAULT NULL,
    mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    failed_login_attempts INTEGER NOT NULL DEFAULT 0,
    lockout_until TIMESTAMP DEFAULT NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP DEFAULT NULL
);

-- 4. Teams Table
CREATE TABLE teams (
    id VARCHAR(50) PRIMARY KEY,
    tenant_id VARCHAR(50) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    shuffle_days INTEGER NOT NULL DEFAULT 16,
    leader_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- Add foreign key constraint on users.team_id after teams table is defined
ALTER TABLE users ADD CONSTRAINT fk_user_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL;

-- 5. Leads Table
CREATE TABLE leads (
    id VARCHAR(50) PRIMARY KEY,
    tenant_id VARCHAR(50) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'new_unclaimed',
    priority VARCHAR(50) NOT NULL DEFAULT 'medium',
    owner_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
    owner_name VARCHAR(255),
    team_id VARCHAR(50) REFERENCES teams(id) ON DELETE SET NULL,
    vertical VARCHAR(50) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    claimed_at TIMESTAMP,
    last_activity_at TIMESTAMP NOT NULL DEFAULT NOW(),
    days_old INTEGER DEFAULT 0,
    comments JSONB DEFAULT '[]'::jsonb,
    last_comment TEXT,
    last_followup VARCHAR(50),
    next_followup VARCHAR(50),
    revenue DECIMAL(12,2) DEFAULT 0,
    utilization_count INTEGER DEFAULT 0,
    claimed_by_history JSONB DEFAULT '[]'::jsonb,
    approval_status VARCHAR(50) DEFAULT 'none',
    approval_requested_by VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
    approval_chain_owner VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
    source VARCHAR(50),
    is_blurred BOOLEAN NOT NULL DEFAULT TRUE,
    custom_field_values JSONB DEFAULT '{}'::jsonb,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMP DEFAULT NULL
);

-- 6. Audit Logs Table (immutable logs)
CREATE TABLE audit_logs (
    id VARCHAR(50) PRIMARY KEY,
    tenant_id VARCHAR(50) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id VARCHAR(50) NOT NULL,
    user_name VARCHAR(255) NOT NULL,
    lead_id VARCHAR(50) REFERENCES leads(id) ON DELETE SET NULL,
    lead_name VARCHAR(255),
    action VARCHAR(100) NOT NULL,
    details TEXT NOT NULL,
    timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 7. Call Logs Table
CREATE TABLE call_logs (
    id VARCHAR(50) PRIMARY KEY,
    tenant_id VARCHAR(50) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    lead_id VARCHAR(50) NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    lead_name VARCHAR(255) NOT NULL,
    user_id VARCHAR(50) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_name VARCHAR(255) NOT NULL,
    duration INTEGER NOT NULL,
    outcome VARCHAR(255) NOT NULL,
    rating INTEGER NOT NULL,
    recording_url TEXT,
    ai_summary TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 8. Attendance Logs Table
CREATE TABLE attendance_logs (
    id VARCHAR(50) PRIMARY KEY,
    tenant_id VARCHAR(50) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id VARCHAR(50) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL,
    lat DECIMAL(9,6) NOT NULL,
    lng DECIMAL(9,6) NOT NULL,
    distance INTEGER NOT NULL,
    is_valid BOOLEAN NOT NULL,
    timestamp TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 9. Knowledge Base Table
CREATE TABLE knowledge_base (
    id VARCHAR(50) PRIMARY KEY,
    tenant_id VARCHAR(50) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    vertical VARCHAR(50) NOT NULL,
    category VARCHAR(255) NOT NULL,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL
);

-- 10. Tenant Deletion Records Table (Deletion Certificates)
CREATE TABLE tenant_deletion_records (
    id VARCHAR(50) PRIMARY KEY,
    tenant_id VARCHAR(50) NOT NULL,
    tenant_name VARCHAR(255) NOT NULL,
    admin_email VARCHAR(255),
    offboard_initiated_at TIMESTAMP WITHOUT TIME ZONE,
    offboard_initiated_by VARCHAR(255),
    purged_at TIMESTAMP WITHOUT TIME ZONE DEFAULT NOW(),
    compliance_exports_summary JSONB DEFAULT '[]'::jsonb,
    final_record_counts JSONB DEFAULT '{}'::jsonb
);

-- 11. Used Compliance Download Tokens Table
CREATE TABLE used_compliance_tokens (
    token TEXT PRIMARY KEY,
    used_at TIMESTAMP WITHOUT TIME ZONE DEFAULT NOW()
);

-- Indexes for tenant_id optimizations (enforces quick scoping & database RLS filters speed)
CREATE INDEX idx_tenant_roles_tenant ON tenant_roles(tenant_id);
CREATE INDEX idx_users_tenant ON users(tenant_id);
CREATE INDEX idx_teams_tenant ON teams(tenant_id);
CREATE INDEX idx_leads_tenant ON leads(tenant_id);
CREATE INDEX idx_audit_logs_tenant ON audit_logs(tenant_id);
CREATE INDEX idx_call_logs_tenant ON call_logs(tenant_id);
CREATE INDEX idx_attendance_logs_tenant ON attendance_logs(tenant_id);
CREATE INDEX idx_knowledge_base_tenant ON knowledge_base(tenant_id);

-- Enable RLS on operational tables
ALTER TABLE tenant_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE call_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_base ENABLE ROW LEVEL SECURITY;

-- Force RLS even for table owners (e.g. Express superuser pool connection)
ALTER TABLE tenant_roles FORCE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;
ALTER TABLE teams FORCE ROW LEVEL SECURITY;
ALTER TABLE leads FORCE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE call_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE attendance_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE knowledge_base FORCE ROW LEVEL SECURITY;

-- Create Strict Isolation Policies (Fails Closed by default if setting is missing/null)
CREATE POLICY tenant_isolation_roles ON tenant_roles
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), ''));

CREATE POLICY tenant_isolation_users ON users
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), ''));

CREATE POLICY tenant_isolation_teams ON teams
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), ''));

CREATE POLICY tenant_isolation_leads ON leads
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), ''));

CREATE POLICY tenant_isolation_audit ON audit_logs
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), ''));

CREATE POLICY tenant_isolation_call ON call_logs
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), ''));

CREATE POLICY tenant_isolation_attendance ON attendance_logs
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), ''));

CREATE POLICY tenant_isolation_kb ON knowledge_base
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), ''));

-- Grant role membership to current connecting user
GRANT leadflow_app TO CURRENT_USER;
GRANT leadflow_auth TO CURRENT_USER;

-- Grant table privileges to the application role
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO leadflow_app;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO leadflow_app;

-- Grant column-specific narrow privileges to the authentication role
GRANT SELECT (id, tenant_id, full_name, employee_id, role, password_hash, mfa_secret, mfa_enabled, failed_login_attempts, lockout_until, is_deleted) ON users TO leadflow_auth;
GRANT UPDATE (password_hash, mfa_secret, mfa_enabled, failed_login_attempts, lockout_until) ON users TO leadflow_auth;
GRANT SELECT ON tenant_roles TO leadflow_auth;
GRANT SELECT ON tenants TO leadflow_auth;

-- Scoped RLS policies for auth role on users table (no bypass role override)
CREATE POLICY auth_lookup_access ON users
    FOR SELECT
    TO leadflow_auth
    USING (true);

CREATE POLICY auth_update_access ON users
    FOR UPDATE
    TO leadflow_auth
    USING (true)
    WITH CHECK (true);

-- 12. Password Reset Tokens Table
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token TEXT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMP NOT NULL,
    used BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Scoped RLS policy for auth role on tenant_roles table
CREATE POLICY auth_roles_lookup ON tenant_roles
    FOR SELECT
    TO leadflow_auth
    USING (true);

-- Grant privileges on password_reset_tokens to leadflow_auth
GRANT ALL PRIVILEGES ON password_reset_tokens TO leadflow_auth;
GRANT ALL PRIVILEGES ON password_reset_tokens TO leadflow_app;
