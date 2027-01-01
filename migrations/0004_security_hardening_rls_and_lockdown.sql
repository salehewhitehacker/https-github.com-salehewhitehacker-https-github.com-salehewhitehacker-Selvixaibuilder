-- ============================================================================
-- SELVIX AI BUILDER — Security Hardening Migration 0004
-- Non-destructive & idempotent. Run as database owner (e.g., Supabase SQL Editor
-- or psql with owner privileges).
-- ============================================================================

-- 1. Additive columns for session revocation & non-escalating custom permissions
ALTER TABLE IF EXISTS users
  ADD COLUMN IF NOT EXISTS session_revoked_at TIMESTAMP;

ALTER TABLE IF EXISTS enterprise_role_profiles
  ADD COLUMN IF NOT EXISTS custom_permissions_json JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 2. Owner-controlled Emergency Lockdown state table (singleton row 'default')
CREATE TABLE IF NOT EXISTS platform_security_state (
  id TEXT PRIMARY KEY,
  lockdown_enabled BOOLEAN NOT NULL DEFAULT false,
  lockdown_reason TEXT NOT NULL DEFAULT '',
  lockdown_started_by TEXT,
  lockdown_started_at TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

INSERT INTO platform_security_state (id, lockdown_enabled, lockdown_reason)
VALUES ('default', false, '')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE platform_security_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_security_state_select_policy ON platform_security_state;
CREATE POLICY platform_security_state_select_policy ON platform_security_state
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth']));

DROP POLICY IF EXISTS platform_security_state_write_policy ON platform_security_state;
CREATE POLICY platform_security_state_write_policy ON platform_security_state
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']));

-- 3. Tighten users UPDATE policy (exclude support role)
DROP POLICY IF EXISTS users_update_policy ON users;
CREATE POLICY users_update_policy ON users
  FOR UPDATE TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','owner_bootstrap']));

-- 4. Tighten selvix_user_roles INSERT/UPDATE policies (strictly super_admin/system_auth/owner_bootstrap)
DROP POLICY IF EXISTS selvix_user_roles_insert_policy ON selvix_user_roles;
CREATE POLICY selvix_user_roles_insert_policy ON selvix_user_roles
  FOR INSERT TO public
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']));

DROP POLICY IF EXISTS selvix_user_roles_update_policy ON selvix_user_roles;
CREATE POLICY selvix_user_roles_update_policy ON selvix_user_roles
  FOR UPDATE TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']));

-- 5. Tighten admin_credentials policy (strictly super_admin/system_auth/owner_bootstrap)
DROP POLICY IF EXISTS admin_creds_all_policy ON admin_credentials;
CREATE POLICY admin_creds_all_policy ON admin_credentials
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']));

-- 6. Tighten admin_sessions policies (read own or super_admin; mutate strictly super_admin/system_auth/owner_bootstrap)
DROP POLICY IF EXISTS admin_sessions_select_policy ON admin_sessions;
CREATE POLICY admin_sessions_select_policy ON admin_sessions
  FOR SELECT TO public
  USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap'])) OR (user_uid = current_setting('app.current_uid', true)));

DROP POLICY IF EXISTS admin_sessions_all_policy ON admin_sessions;
CREATE POLICY admin_sessions_all_policy ON admin_sessions
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']));

-- 7. Fix cross-user RLS leak on support_ticket_messages (enforce ticket ownership)
DROP POLICY IF EXISTS support_ticket_messages_select_policy ON support_ticket_messages;
CREATE POLICY support_ticket_messages_select_policy ON support_ticket_messages
  FOR SELECT TO public
  USING (
    (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth']))
    OR EXISTS (
      SELECT 1 FROM support_tickets t
      WHERE t.id = ticket_id AND t.user_uid = current_setting('app.current_uid', true)
    )
  );

DROP POLICY IF EXISTS support_ticket_messages_insert_policy ON support_ticket_messages;
CREATE POLICY support_ticket_messages_insert_policy ON support_ticket_messages
  FOR INSERT TO public
  WITH CHECK (
    (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth']))
    OR (
      sender_uid = current_setting('app.current_uid', true)
      AND EXISTS (
        SELECT 1 FROM support_tickets t
        WHERE t.id = ticket_id AND t.user_uid = current_setting('app.current_uid', true)
      )
    )
  );
