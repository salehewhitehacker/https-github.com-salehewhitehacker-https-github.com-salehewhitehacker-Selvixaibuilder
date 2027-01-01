-- ============================================================================
-- SELVIX AI BUILDER — Supabase PostgreSQL Schema & Row Level Security (RLS)
-- Paste and execute this entire script inside Supabase Dashboard -> SQL Editor.
-- All statements are idempotent (safe to re-run without dropping existing data).
-- ============================================================================

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  workspace_name TEXT NOT NULL DEFAULT 'Selvix Workspace',
  region TEXT NOT NULL DEFAULT 'Africa / Global',
  plan_tier TEXT NOT NULL DEFAULT 'Free',
  credits_balance INTEGER NOT NULL DEFAULT 30,
  monthly_credits_limit INTEGER NOT NULL DEFAULT 30,
  top_up_credits INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  watermark_override TEXT NOT NULL DEFAULT 'auto',
  templates_enabled BOOLEAN NOT NULL DEFAULT false,
  last_active_at TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW()
);

-- 2. User Roles (RBAC) — uses selvix_user_roles to avoid colliding with Supabase auth uuid user_roles tables
CREATE TABLE IF NOT EXISTS selvix_user_roles (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'user',
  assigned_by_uid TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'user_roles' AND column_name = 'id'
  ) THEN
    INSERT INTO selvix_user_roles (user_id, role, assigned_by_uid, created_at, updated_at)
    SELECT user_id, role, assigned_by_uid, created_at, updated_at
    FROM user_roles
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
END $$;

-- 3. Admin Credentials
CREATE TABLE IF NOT EXISTS admin_credentials (
  id SERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  owner_uid TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  two_factor_enabled BOOLEAN NOT NULL DEFAULT false,
  two_factor_secret TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 4. Admin Sessions
CREATE TABLE IF NOT EXISTS admin_sessions (
  id SERIAL PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_uid TEXT NOT NULL,
  role TEXT NOT NULL,
  auth_method TEXT NOT NULL,
  ip_address TEXT,
  expires_at TIMESTAMP NOT NULL,
  revoked_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

-- 5. Platform Templates
CREATE TABLE IF NOT EXISTS platform_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  tagline TEXT NOT NULL,
  description TEXT NOT NULL,
  target_use_case TEXT NOT NULL,
  preview_image TEXT NOT NULL,
  files_json JSONB,
  is_active BOOLEAN NOT NULL DEFAULT false,
  updated_by TEXT,
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 6. Plan Configs
CREATE TABLE IF NOT EXISTS plan_configs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  monthly_price_usd INTEGER NOT NULL DEFAULT 0,
  default_monthly_credits INTEGER NOT NULL DEFAULT 30,
  features_json JSONB NOT NULL,
  tiers_json JSONB NOT NULL,
  highlighted BOOLEAN NOT NULL DEFAULT false,
  updated_by TEXT,
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 7. AI System Settings
CREATE TABLE IF NOT EXISTS ai_system_settings (
  id TEXT PRIMARY KEY,
  active_model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
  fallback_model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
  free_tier_model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
  pro_tier_model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
  architect_model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
  coder_model TEXT NOT NULL DEFAULT 'deepseek/deepseek-chat-v3-0324',
  debugger_model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
  multi_agent_enabled BOOLEAN NOT NULL DEFAULT true,
  default_watermark_enabled BOOLEAN NOT NULL DEFAULT true,
  watermark_target_url TEXT,
  api_key_override_encrypted TEXT,
  openrouter_key_encrypted TEXT,
  deepseek_key_encrypted TEXT,
  groq_key_encrypted TEXT,
  max_tokens_per_request INTEGER NOT NULL DEFAULT 32000,
  daily_free_credits INTEGER NOT NULL DEFAULT 5,
  maintenance_mode BOOLEAN NOT NULL DEFAULT false,
  request10_migrated BOOLEAN NOT NULL DEFAULT false,
  updated_by TEXT,
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 8. Immutable Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  actor_uid TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  details JSONB NOT NULL,
  ip_address TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 9. Analytics Events
CREATE TABLE IF NOT EXISTS analytics_events (
  id SERIAL PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT 'platform',
  owner_uid TEXT NOT NULL DEFAULT 'platform',
  visitor_hash TEXT NOT NULL,
  session_id TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT 'page_view',
  page_path TEXT NOT NULL DEFAULT '/',
  source TEXT NOT NULL DEFAULT 'Direct',
  device_type TEXT NOT NULL DEFAULT 'Desktop',
  country_code TEXT NOT NULL DEFAULT 'TZ',
  country_name TEXT NOT NULL DEFAULT 'Tanzania',
  duration_sec INTEGER NOT NULL DEFAULT 45,
  bounced BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 10. Published Deployments
CREATE TABLE IF NOT EXISTS published_deployments (
  slug TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  owner_uid TEXT NOT NULL,
  title TEXT NOT NULL,
  bundled_code TEXT NOT NULL,
  bundled_css TEXT NOT NULL DEFAULT '',
  files_count INTEGER NOT NULL DEFAULT 0,
  visits_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  is_featured BOOLEAN NOT NULL DEFAULT false,
  deploy_engine TEXT NOT NULL DEFAULT 'selvix_local_dev',
  active_run_id TEXT,
  framework TEXT NOT NULL DEFAULT 'react-vite',
  external_url TEXT,
  custom_domain TEXT,
  show_watermark BOOLEAN NOT NULL DEFAULT true,
  source_files_json JSONB,
  published_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 11. Deployment Configs
CREATE TABLE IF NOT EXISTS deployment_configs (
  project_id TEXT PRIMARY KEY,
  owner_uid TEXT NOT NULL,
  slug TEXT NOT NULL,
  framework TEXT NOT NULL DEFAULT 'auto',
  detected_framework TEXT NOT NULL DEFAULT 'react-vite',
  build_command TEXT NOT NULL DEFAULT 'vite build',
  install_command TEXT NOT NULL DEFAULT 'npm ci',
  output_directory TEXT NOT NULL DEFAULT 'dist',
  root_directory TEXT NOT NULL DEFAULT '.',
  node_version TEXT NOT NULL DEFAULT '22',
  custom_domain TEXT,
  custom_domain_verified BOOLEAN NOT NULL DEFAULT false,
  auto_ssl_enabled BOOLEAN NOT NULL DEFAULT true,
  environment_mode TEXT NOT NULL DEFAULT 'local_dev',
  runtime_type TEXT NOT NULL DEFAULT 'static',
  hosting_plan TEXT NOT NULL DEFAULT 'starter',
  cpu_limit TEXT NOT NULL DEFAULT '1.0',
  memory_limit_mb INTEGER NOT NULL DEFAULT 512,
  timeout_sec INTEGER NOT NULL DEFAULT 60,
  db_provisioned BOOLEAN NOT NULL DEFAULT false,
  env_var_keys_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 12. Deployment Runs
CREATE TABLE IF NOT EXISTS deployment_runs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  owner_uid TEXT NOT NULL,
  slug TEXT NOT NULL,
  version_number INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  environment TEXT NOT NULL DEFAULT 'local_dev',
  status TEXT NOT NULL DEFAULT 'queued',
  trigger_type TEXT NOT NULL DEFAULT 'manual',
  framework TEXT NOT NULL DEFAULT 'react-vite',
  build_command TEXT NOT NULL DEFAULT 'vite build',
  output_directory TEXT NOT NULL DEFAULT 'dist',
  files_count INTEGER NOT NULL DEFAULT 0,
  bundle_size_bytes INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  deployment_credits_used INTEGER NOT NULL DEFAULT 0,
  live_url TEXT,
  future_domain_url TEXT NOT NULL,
  custom_domain TEXT,
  ssl_status TEXT NOT NULL DEFAULT 'not_configured',
  logs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  validation_json JSONB,
  bundled_code TEXT,
  bundled_css TEXT,
  artifact_checksum TEXT,
  error_message TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMP
);

-- 13. User Projects Directory
CREATE TABLE IF NOT EXISTS user_projects (
  project_id TEXT PRIMARY KEY,
  owner_uid TEXT NOT NULL,
  owner_email TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  subdomain_slug TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'private',
  link_access TEXT NOT NULL DEFAULT 'view',
  files_count INTEGER NOT NULL DEFAULT 0,
  files_json JSONB,
  messages_json JSONB,
  versions_json JSONB,
  last_prompt TEXT,
  template_id TEXT,
  preview_image TEXT,
  starred BOOLEAN NOT NULL DEFAULT false,
  published_at TIMESTAMP,
  watermark_override TEXT NOT NULL DEFAULT 'auto',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE user_projects ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
ALTER TABLE user_projects ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'private';
ALTER TABLE user_projects ADD COLUMN IF NOT EXISTS link_access TEXT NOT NULL DEFAULT 'view';
ALTER TABLE user_projects ADD COLUMN IF NOT EXISTS files_json JSONB;
ALTER TABLE user_projects ADD COLUMN IF NOT EXISTS messages_json JSONB;
ALTER TABLE user_projects ADD COLUMN IF NOT EXISTS versions_json JSONB;
ALTER TABLE user_projects ADD COLUMN IF NOT EXISTS last_prompt TEXT;
ALTER TABLE user_projects ADD COLUMN IF NOT EXISTS template_id TEXT;
ALTER TABLE user_projects ADD COLUMN IF NOT EXISTS preview_image TEXT;
ALTER TABLE user_projects ADD COLUMN IF NOT EXISTS starred BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE user_projects ADD COLUMN IF NOT EXISTS published_at TIMESTAMP;

-- 14. Platform Integrations & Gateways
CREATE TABLE IF NOT EXISTS platform_integrations (
  id TEXT PRIMARY KEY,
  azampay_enabled BOOLEAN NOT NULL DEFAULT false,
  azampay_key_encrypted TEXT,
  selcom_enabled BOOLEAN NOT NULL DEFAULT false,
  selcom_key_encrypted TEXT,
  flutterwave_enabled BOOLEAN NOT NULL DEFAULT false,
  flutterwave_key_encrypted TEXT,
  stripe_enabled BOOLEAN NOT NULL DEFAULT false,
  stripe_key_encrypted TEXT,
  paypal_enabled BOOLEAN NOT NULL DEFAULT false,
  paypal_key_encrypted TEXT,
  whatsapp_merchant_phone TEXT NOT NULL DEFAULT '+255755000000',
  whatsapp_enabled BOOLEAN NOT NULL DEFAULT false,
  payment_gateway_rules_json JSONB,
  vercel_enabled BOOLEAN NOT NULL DEFAULT false,
  vercel_token_encrypted TEXT,
  netlify_enabled BOOLEAN NOT NULL DEFAULT false,
  netlify_token_encrypted TEXT,
  github_oauth_encrypted TEXT,
  supabase_oauth_encrypted TEXT,
  cpanel_host TEXT,
  cpanel_username TEXT,
  cpanel_token_encrypted TEXT,
  resend_key_encrypted TEXT,
  support_email TEXT NOT NULL DEFAULT 'support@selvixtech.online',
  primary_domain TEXT NOT NULL DEFAULT 'builder.selvixtech.online',
  wildcard_domain TEXT NOT NULL DEFAULT 'selvixtech.online',
  updated_by TEXT,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 15. Hosting Infrastructure
CREATE TABLE IF NOT EXISTS hosting_infrastructure (
  id TEXT PRIMARY KEY,
  vps_hosting_enabled BOOLEAN NOT NULL DEFAULT false,
  vps_host TEXT,
  vps_agent_url TEXT,
  vps_agent_secret_encrypted TEXT,
  vps_docker_image TEXT NOT NULL DEFAULT 'node:22-alpine',
  cloudflare_token_encrypted TEXT,
  cloudflare_zone_id TEXT,
  hosting_base_domain TEXT NOT NULL DEFAULT 'selvix.site',
  nginx_auto_reload BOOLEAN NOT NULL DEFAULT true,
  max_cpu_cores TEXT NOT NULL DEFAULT '1.0',
  max_memory_mb INTEGER NOT NULL DEFAULT 512,
  max_timeout_sec INTEGER NOT NULL DEFAULT 60,
  updated_by TEXT,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 16. Payment Transactions
CREATE TABLE IF NOT EXISTS payment_transactions (
  id SERIAL PRIMARY KEY,
  user_uid TEXT NOT NULL,
  user_email TEXT NOT NULL,
  market TEXT NOT NULL DEFAULT 'local_tz',
  provider TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'TZS',
  amount INTEGER NOT NULL DEFAULT 0,
  plan_tier TEXT NOT NULL,
  credits_added INTEGER NOT NULL DEFAULT 0,
  phone_number TEXT,
  status TEXT NOT NULL DEFAULT 'completed',
  reference TEXT NOT NULL UNIQUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 17. Referral Settings
CREATE TABLE IF NOT EXISTS referral_settings (
  id TEXT PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT true,
  referrer_reward_credits INTEGER NOT NULL DEFAULT 100,
  invitee_bonus_credits INTEGER NOT NULL DEFAULT 100,
  require_first_ai_use BOOLEAN NOT NULL DEFAULT true,
  updated_by TEXT,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 18. Referral Codes
CREATE TABLE IF NOT EXISTS referral_codes (
  user_uid TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 19. Referrals Ledger
CREATE TABLE IF NOT EXISTS referrals (
  id SERIAL PRIMARY KEY,
  referral_code TEXT NOT NULL,
  referrer_uid TEXT NOT NULL,
  referred_uid TEXT NOT NULL UNIQUE,
  referred_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  reward_credits INTEGER NOT NULL DEFAULT 0,
  invitee_bonus_granted INTEGER NOT NULL DEFAULT 0,
  fraud_flag TEXT,
  ip_hash TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  qualified_at TIMESTAMP,
  rewarded_at TIMESTAMP
);

-- 20. Legal Documents
CREATE TABLE IF NOT EXISTS legal_documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  last_updated_label TEXT NOT NULL DEFAULT 'December 2026',
  content_markdown TEXT NOT NULL,
  updated_by TEXT,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 21. Customer Stories
CREATE TABLE IF NOT EXISTS customer_stories (
  id TEXT PRIMARY KEY,
  company TEXT NOT NULL,
  headline TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL,
  before_text TEXT NOT NULL DEFAULT '',
  outcome_text TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  metrics_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 22. Workspace Integrations Catalog
CREATE TABLE IF NOT EXISTS workspace_integrations_catalog (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Productivity',
  auth_type TEXT NOT NULL DEFAULT 'api_key',
  google_service TEXT,
  description TEXT NOT NULL DEFAULT '',
  logo_url TEXT NOT NULL DEFAULT '',
  brand_color TEXT NOT NULL DEFAULT '#0B57D0',
  api_key_label TEXT NOT NULL DEFAULT 'API Key',
  api_key_placeholder TEXT NOT NULL DEFAULT 'Paste your API key...',
  docs_url TEXT NOT NULL DEFAULT '',
  terms_url TEXT NOT NULL DEFAULT '',
  pricing_url TEXT NOT NULL DEFAULT '',
  provider_rules_url TEXT NOT NULL DEFAULT '',
  credentials_url TEXT NOT NULL DEFAULT '',
  created_by_label TEXT NOT NULL DEFAULT '',
  created_by_url TEXT NOT NULL DEFAULT '',
  limitations_text TEXT NOT NULL DEFAULT '',
  uses_credits BOOLEAN NOT NULL DEFAULT false,
  supports_environment BOOLEAN NOT NULL DEFAULT false,
  is_recommended BOOLEAN NOT NULL DEFAULT false,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 22B. Solutions Pages CMS
CREATE TABLE IF NOT EXISTS solution_pages (
  slug TEXT PRIMARY KEY,
  menu_label TEXT NOT NULL,
  menu_description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  payload_json JSONB NOT NULL,
  updated_by TEXT,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 23. User Integration Connections
CREATE TABLE IF NOT EXISTS user_integration_connections (
  id TEXT PRIMARY KEY,
  owner_uid TEXT NOT NULL,
  integration_id TEXT NOT NULL,
  custom_name TEXT,
  custom_category TEXT,
  custom_description TEXT,
  custom_logo_url TEXT,
  custom_endpoint_url TEXT,
  auth_type TEXT NOT NULL DEFAULT 'api_key',
  status TEXT NOT NULL DEFAULT 'connected',
  account_label TEXT NOT NULL DEFAULT '',
  secret_encrypted TEXT,
  masked_secret TEXT NOT NULL DEFAULT '',
  connected_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 24. User Email/Password & GitHub OAuth Accounts
CREATE TABLE IF NOT EXISTS user_auth_accounts (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  auth_providers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  github_id TEXT,
  github_username TEXT,
  avatar_url TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT false,
  welcome_email_sent_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 25. Password Reset 6-Digit Email OTPs
CREATE TABLE IF NOT EXISTS password_reset_otps (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMP NOT NULL,
  used_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 26. Verified Project Collaborator Invitations
CREATE TABLE IF NOT EXISTS project_invitations (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  project_name TEXT NOT NULL,
  owner_uid TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  invitee_email TEXT NOT NULL,
  invitee_name TEXT NOT NULL DEFAULT '',
  invitee_uid TEXT,
  role TEXT NOT NULL DEFAULT 'editor',
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending',
  expires_at TIMESTAMP NOT NULL,
  verified_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Performance Indexes
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_analytics_events_project_created
  ON analytics_events (project_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_deployment_runs_project_version
  ON deployment_runs (project_id, version_number DESC);

CREATE INDEX IF NOT EXISTS idx_user_projects_owner
  ON user_projects (owner_uid);

CREATE INDEX IF NOT EXISTS idx_user_integration_connections_owner
  ON user_integration_connections (owner_uid, integration_id);

CREATE INDEX IF NOT EXISTS idx_referrals_referrer
  ON referrals (referrer_uid);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_user
  ON payment_transactions (user_uid, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_password_reset_otps_email
  ON password_reset_otps (email, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_project_invitations_project
  ON project_invitations (project_id, status);

CREATE INDEX IF NOT EXISTS idx_project_invitations_invitee
  ON project_invitations (invitee_email, status);

-- ============================================================================
-- Enable Row Level Security (RLS) on All Tables
-- ============================================================================
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE selvix_user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE published_deployments ENABLE ROW LEVEL SECURITY;
ALTER TABLE deployment_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE deployment_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_infrastructure ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE legal_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_integrations_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_integration_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_auth_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE password_reset_otps ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE solution_pages ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- Row Level Security Policies
-- ============================================================================

-- users
DROP POLICY IF EXISTS users_select_policy ON users;
CREATE POLICY users_select_policy ON users
  FOR SELECT TO public
  USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','owner_bootstrap','system_analytics'])) OR (uid = current_setting('app.current_uid', true)));

DROP POLICY IF EXISTS users_insert_policy ON users;
CREATE POLICY users_insert_policy ON users
  FOR INSERT TO public
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','owner_bootstrap']));

DROP POLICY IF EXISTS users_update_policy ON users;
CREATE POLICY users_update_policy ON users
  FOR UPDATE TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','owner_bootstrap']));

-- selvix_user_roles
DROP POLICY IF EXISTS selvix_user_roles_select_policy ON selvix_user_roles;
CREATE POLICY selvix_user_roles_select_policy ON selvix_user_roles
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','owner_bootstrap']));

DROP POLICY IF EXISTS selvix_user_roles_insert_policy ON selvix_user_roles;
CREATE POLICY selvix_user_roles_insert_policy ON selvix_user_roles
  FOR INSERT TO public
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']));

DROP POLICY IF EXISTS selvix_user_roles_update_policy ON selvix_user_roles;
CREATE POLICY selvix_user_roles_update_policy ON selvix_user_roles
  FOR UPDATE TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']));

DROP POLICY IF EXISTS selvix_user_roles_delete_policy ON selvix_user_roles;
CREATE POLICY selvix_user_roles_delete_policy ON selvix_user_roles
  FOR DELETE TO public
  USING (current_setting('app.current_role', true) = 'super_admin');

-- admin_credentials (strictly Super Admin / system_auth / owner_bootstrap only)
DROP POLICY IF EXISTS admin_creds_all_policy ON admin_credentials;
CREATE POLICY admin_creds_all_policy ON admin_credentials
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']));

-- admin_sessions (read own or Super Admin; mutate strictly Super Admin / system_auth / owner_bootstrap)
DROP POLICY IF EXISTS admin_sessions_select_policy ON admin_sessions;
CREATE POLICY admin_sessions_select_policy ON admin_sessions
  FOR SELECT TO public
  USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap'])) OR (user_uid = current_setting('app.current_uid', true)));

DROP POLICY IF EXISTS admin_sessions_all_policy ON admin_sessions;
CREATE POLICY admin_sessions_all_policy ON admin_sessions
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap']));

-- platform_templates
DROP POLICY IF EXISTS templates_select_policy ON platform_templates;
CREATE POLICY templates_select_policy ON platform_templates
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','owner_bootstrap']));

DROP POLICY IF EXISTS templates_write_policy ON platform_templates;
CREATE POLICY templates_write_policy ON platform_templates
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

-- plan_configs
DROP POLICY IF EXISTS plans_select_policy ON plan_configs;
CREATE POLICY plans_select_policy ON plan_configs
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','owner_bootstrap','system_analytics']));

DROP POLICY IF EXISTS plans_write_policy ON plan_configs;
CREATE POLICY plans_write_policy ON plan_configs
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

-- ai_system_settings
DROP POLICY IF EXISTS ai_settings_select_policy ON ai_system_settings;
CREATE POLICY ai_settings_select_policy ON ai_system_settings
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','system_ai_runtime']));

DROP POLICY IF EXISTS ai_settings_write_policy ON ai_system_settings;
CREATE POLICY ai_settings_write_policy ON ai_system_settings
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']));

-- audit_logs
DROP POLICY IF EXISTS audit_select_policy ON audit_logs;
CREATE POLICY audit_select_policy ON audit_logs
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_analytics']));

DROP POLICY IF EXISTS audit_insert_policy ON audit_logs;
CREATE POLICY audit_insert_policy ON audit_logs
  FOR INSERT TO public
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','owner_bootstrap']));

DROP POLICY IF EXISTS audit_no_update_policy ON audit_logs;
CREATE POLICY audit_no_update_policy ON audit_logs
  FOR UPDATE TO public
  USING (false);

DROP POLICY IF EXISTS audit_no_delete_policy ON audit_logs;
CREATE POLICY audit_no_delete_policy ON audit_logs
  FOR DELETE TO public
  USING (false);

-- analytics_events
DROP POLICY IF EXISTS analytics_insert_policy ON analytics_events;
CREATE POLICY analytics_insert_policy ON analytics_events
  FOR INSERT TO public
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','system_analytics']));

DROP POLICY IF EXISTS analytics_select_policy ON analytics_events;
CREATE POLICY analytics_select_policy ON analytics_events
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','system_analytics']));

-- published_deployments
DROP POLICY IF EXISTS deployments_select_policy ON published_deployments;
CREATE POLICY deployments_select_policy ON published_deployments
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','system_analytics']));

DROP POLICY IF EXISTS deployments_write_policy ON published_deployments;
CREATE POLICY deployments_write_policy ON published_deployments
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_analytics']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_analytics']));

-- deployment_configs
DROP POLICY IF EXISTS deployment_configs_select_policy ON deployment_configs;
CREATE POLICY deployment_configs_select_policy ON deployment_configs
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','system_auth','system_analytics','public']));

DROP POLICY IF EXISTS deployment_configs_write_policy ON deployment_configs;
CREATE POLICY deployment_configs_write_policy ON deployment_configs
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_analytics']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_analytics']));

-- deployment_runs
DROP POLICY IF EXISTS deployment_runs_select_policy ON deployment_runs;
CREATE POLICY deployment_runs_select_policy ON deployment_runs
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','system_auth','system_analytics','public']));

DROP POLICY IF EXISTS deployment_runs_write_policy ON deployment_runs;
CREATE POLICY deployment_runs_write_policy ON deployment_runs
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_analytics']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_analytics']));

-- user_projects
DROP POLICY IF EXISTS user_projects_select_policy ON user_projects;
CREATE POLICY user_projects_select_policy ON user_projects
  FOR SELECT TO public
  USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','system_analytics','public'])) OR (owner_uid = current_setting('app.current_uid', true)));

DROP POLICY IF EXISTS user_projects_insert_policy ON user_projects;
CREATE POLICY user_projects_insert_policy ON user_projects
  FOR INSERT TO public
  WITH CHECK ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_analytics','public'])) OR (owner_uid = current_setting('app.current_uid', true)));

DROP POLICY IF EXISTS user_projects_update_policy ON user_projects;
CREATE POLICY user_projects_update_policy ON user_projects
  FOR UPDATE TO public
  USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_analytics'])) OR (owner_uid = current_setting('app.current_uid', true)));

DROP POLICY IF EXISTS user_projects_delete_policy ON user_projects;
CREATE POLICY user_projects_delete_policy ON user_projects
  FOR DELETE TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

-- platform_integrations
DROP POLICY IF EXISTS platform_integrations_select_policy ON platform_integrations;
CREATE POLICY platform_integrations_select_policy ON platform_integrations
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','public','system_auth']));

DROP POLICY IF EXISTS platform_integrations_write_policy ON platform_integrations;
CREATE POLICY platform_integrations_write_policy ON platform_integrations
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']));

-- hosting_infrastructure
DROP POLICY IF EXISTS hosting_infrastructure_select_policy ON hosting_infrastructure;
CREATE POLICY hosting_infrastructure_select_policy ON hosting_infrastructure
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','public','system_auth']));

DROP POLICY IF EXISTS hosting_infrastructure_write_policy ON hosting_infrastructure;
CREATE POLICY hosting_infrastructure_write_policy ON hosting_infrastructure
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']));

-- payment_transactions
DROP POLICY IF EXISTS payment_transactions_select_policy ON payment_transactions;
CREATE POLICY payment_transactions_select_policy ON payment_transactions
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth']));

DROP POLICY IF EXISTS payment_transactions_write_policy ON payment_transactions;
CREATE POLICY payment_transactions_write_policy ON payment_transactions
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

-- referral_settings
DROP POLICY IF EXISTS referral_settings_select_policy ON referral_settings;
CREATE POLICY referral_settings_select_policy ON referral_settings
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth']));

DROP POLICY IF EXISTS referral_settings_write_policy ON referral_settings;
CREATE POLICY referral_settings_write_policy ON referral_settings
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

-- referral_codes
DROP POLICY IF EXISTS referral_codes_select_policy ON referral_codes;
CREATE POLICY referral_codes_select_policy ON referral_codes
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth']));

DROP POLICY IF EXISTS referral_codes_insert_policy ON referral_codes;
CREATE POLICY referral_codes_insert_policy ON referral_codes
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

-- referrals
DROP POLICY IF EXISTS referrals_select_policy ON referrals;
CREATE POLICY referrals_select_policy ON referrals
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','system_analytics']));

DROP POLICY IF EXISTS referrals_write_policy ON referrals;
CREATE POLICY referrals_write_policy ON referrals
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

-- legal_documents
DROP POLICY IF EXISTS legal_documents_select_policy ON legal_documents;
CREATE POLICY legal_documents_select_policy ON legal_documents
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','owner_bootstrap']));

DROP POLICY IF EXISTS legal_documents_write_policy ON legal_documents;
CREATE POLICY legal_documents_write_policy ON legal_documents
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

-- customer_stories
DROP POLICY IF EXISTS customer_stories_select_policy ON customer_stories;
CREATE POLICY customer_stories_select_policy ON customer_stories
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','owner_bootstrap']));

DROP POLICY IF EXISTS customer_stories_write_policy ON customer_stories;
CREATE POLICY customer_stories_write_policy ON customer_stories
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

-- workspace_integrations_catalog
DROP POLICY IF EXISTS workspace_integrations_catalog_select_policy ON workspace_integrations_catalog;
CREATE POLICY workspace_integrations_catalog_select_policy ON workspace_integrations_catalog
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','owner_bootstrap']));

DROP POLICY IF EXISTS workspace_integrations_catalog_write_policy ON workspace_integrations_catalog;
CREATE POLICY workspace_integrations_catalog_write_policy ON workspace_integrations_catalog
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

-- user_integration_connections
DROP POLICY IF EXISTS user_integration_connections_select_policy ON user_integration_connections;
CREATE POLICY user_integration_connections_select_policy ON user_integration_connections
  FOR SELECT TO public
  USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true)));

DROP POLICY IF EXISTS user_integration_connections_insert_policy ON user_integration_connections;
CREATE POLICY user_integration_connections_insert_policy ON user_integration_connections
  FOR INSERT TO public
  WITH CHECK ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true)));

DROP POLICY IF EXISTS user_integration_connections_update_policy ON user_integration_connections;
CREATE POLICY user_integration_connections_update_policy ON user_integration_connections
  FOR UPDATE TO public
  USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true)));

DROP POLICY IF EXISTS user_integration_connections_delete_policy ON user_integration_connections;
CREATE POLICY user_integration_connections_delete_policy ON user_integration_connections
  FOR DELETE TO public
  USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true)));

-- user_auth_accounts
DROP POLICY IF EXISTS user_auth_accounts_all_policy ON user_auth_accounts;
CREATE POLICY user_auth_accounts_all_policy ON user_auth_accounts
  FOR ALL TO public
  USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (uid = current_setting('app.current_uid', true)))
  WITH CHECK ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (uid = current_setting('app.current_uid', true)));

-- password_reset_otps
DROP POLICY IF EXISTS password_reset_otps_all_policy ON password_reset_otps;
CREATE POLICY password_reset_otps_all_policy ON password_reset_otps
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

-- project_invitations
DROP POLICY IF EXISTS project_invitations_select_policy ON project_invitations;
CREATE POLICY project_invitations_select_policy ON project_invitations
  FOR SELECT TO public
  USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','public'])) OR (owner_uid = current_setting('app.current_uid', true)) OR (invitee_uid = current_setting('app.current_uid', true)));

DROP POLICY IF EXISTS project_invitations_write_policy ON project_invitations;
CREATE POLICY project_invitations_write_policy ON project_invitations
  FOR ALL TO public
  USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true)))
  WITH CHECK ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true)));

-- solution_pages
DROP POLICY IF EXISTS solution_pages_select_policy ON solution_pages;
CREATE POLICY solution_pages_select_policy ON solution_pages
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','owner_bootstrap']));

DROP POLICY IF EXISTS solution_pages_write_policy ON solution_pages;
CREATE POLICY solution_pages_write_policy ON solution_pages
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

-- in_app_notifications (additive, VPS-safe)
CREATE TABLE IF NOT EXISTS in_app_notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  image_url TEXT,
  cta_label TEXT,
  cta_url TEXT,
  kind TEXT NOT NULL DEFAULT 'announcement',
  target_mode TEXT NOT NULL DEFAULT 'all',
  target_uids_json JSONB,
  created_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_in_app_notifications_created_at ON in_app_notifications (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_in_app_notifications_target_mode ON in_app_notifications (target_mode);
ALTER TABLE in_app_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS in_app_notifications_select_policy ON in_app_notifications;
CREATE POLICY in_app_notifications_select_policy ON in_app_notifications
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth']));

DROP POLICY IF EXISTS in_app_notifications_write_policy ON in_app_notifications;
CREATE POLICY in_app_notifications_write_policy ON in_app_notifications
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

-- user_notification_states (per-user read & delete tracking)
CREATE TABLE IF NOT EXISTS user_notification_states (
  id TEXT PRIMARY KEY,
  notification_id TEXT NOT NULL,
  user_uid TEXT NOT NULL,
  read_at TIMESTAMP,
  deleted_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_notification_states_user_uid ON user_notification_states (user_uid);
CREATE INDEX IF NOT EXISTS idx_user_notification_states_notif_id ON user_notification_states (notification_id);
ALTER TABLE user_notification_states ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_notification_states_select_policy ON user_notification_states;
CREATE POLICY user_notification_states_select_policy ON user_notification_states
  FOR SELECT TO public
  USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (user_uid = current_setting('app.current_uid', true)));

DROP POLICY IF EXISTS user_notification_states_write_policy ON user_notification_states;
CREATE POLICY user_notification_states_write_policy ON user_notification_states
  FOR ALL TO public
  USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (user_uid = current_setting('app.current_uid', true)))
  WITH CHECK ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (user_uid = current_setting('app.current_uid', true)));

-- notification_settings (global sound toggle + uploaded ringtone pointer)
CREATE TABLE IF NOT EXISTS notification_settings (
  id TEXT PRIMARY KEY,
  sound_enabled BOOLEAN NOT NULL DEFAULT true,
  ringtone_asset_id TEXT,
  ringtone_name TEXT,
  ringtone_mime_type TEXT,
  updated_by TEXT,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
ALTER TABLE notification_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notification_settings_select_policy ON notification_settings;
CREATE POLICY notification_settings_select_policy ON notification_settings
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth']));

DROP POLICY IF EXISTS notification_settings_write_policy ON notification_settings;
CREATE POLICY notification_settings_write_policy ON notification_settings
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

-- notification_media_assets (uploaded images & custom audio ringtones)
CREATE TABLE IF NOT EXISTS notification_media_assets (
  id TEXT PRIMARY KEY,
  asset_kind TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  original_name TEXT NOT NULL DEFAULT '',
  base64_data TEXT NOT NULL,
  byte_size INTEGER NOT NULL DEFAULT 0,
  uploaded_by TEXT NOT NULL DEFAULT 'admin',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
ALTER TABLE notification_media_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notification_media_assets_select_policy ON notification_media_assets;
CREATE POLICY notification_media_assets_select_policy ON notification_media_assets
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth']));

DROP POLICY IF EXISTS notification_media_assets_write_policy ON notification_media_assets;
CREATE POLICY notification_media_assets_write_policy ON notification_media_assets
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));


-- =========================================================================
-- ENTERPRISE SUPER ADMIN CONTROL CENTER — ADDITIVE TABLES
-- =========================================================================

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id SERIAL PRIMARY KEY,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  agent_role TEXT NOT NULL DEFAULT 'coder',
  user_uid TEXT,
  project_id TEXT,
  request_type TEXT NOT NULL DEFAULT 'build',
  status TEXT NOT NULL DEFAULT 'success',
  latency_ms INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  estimated_cost_micro_usd INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_created_at ON ai_usage_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_provider ON ai_usage_logs (provider);
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_user_uid ON ai_usage_logs (user_uid);
ALTER TABLE ai_usage_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ai_usage_logs_select_policy ON ai_usage_logs;
CREATE POLICY ai_usage_logs_select_policy ON ai_usage_logs
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','system_analytics','system_ai_runtime']));
DROP POLICY IF EXISTS ai_usage_logs_insert_policy ON ai_usage_logs;
CREATE POLICY ai_usage_logs_insert_policy ON ai_usage_logs
  FOR INSERT TO public
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_ai_runtime','system_analytics']));

CREATE TABLE IF NOT EXISTS ai_budget_settings (
  id TEXT PRIMARY KEY,
  monthly_budget_usd INTEGER NOT NULL DEFAULT 200,
  alert_threshold_pct INTEGER NOT NULL DEFAULT 80,
  per_user_daily_limit INTEGER NOT NULL DEFAULT 100,
  request_timeout_ms INTEGER NOT NULL DEFAULT 60000,
  disabled_models_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  fallback_order_json JSONB NOT NULL DEFAULT '["gemini","openrouter","deepseek","groq"]'::jsonb,
  provider_pricing_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
ALTER TABLE ai_budget_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ai_budget_settings_select_policy ON ai_budget_settings;
CREATE POLICY ai_budget_settings_select_policy ON ai_budget_settings
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','system_ai_runtime','system_analytics']));
DROP POLICY IF EXISTS ai_budget_settings_write_policy ON ai_budget_settings;
CREATE POLICY ai_budget_settings_write_policy ON ai_budget_settings
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

CREATE TABLE IF NOT EXISTS security_events (
  id SERIAL PRIMARY KEY,
  user_uid TEXT,
  email TEXT,
  event_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'low',
  risk_score INTEGER NOT NULL DEFAULT 0,
  ip_address TEXT,
  country_code TEXT,
  country_name TEXT,
  region TEXT,
  city TEXT,
  device_category TEXT,
  os TEXT,
  browser TEXT,
  user_agent TEXT,
  status TEXT NOT NULL DEFAULT 'recorded',
  details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_security_events_created_at ON security_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_user_uid ON security_events (user_uid);
ALTER TABLE security_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS security_events_select_policy ON security_events;
CREATE POLICY security_events_select_policy ON security_events
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','system_analytics']));
DROP POLICY IF EXISTS security_events_insert_policy ON security_events;
CREATE POLICY security_events_insert_policy ON security_events
  FOR INSERT TO public
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','owner_bootstrap','system_analytics']));
DROP POLICY IF EXISTS security_events_update_policy ON security_events;
CREATE POLICY security_events_update_policy ON security_events
  FOR UPDATE TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

CREATE TABLE IF NOT EXISTS support_tickets (
  id TEXT PRIMARY KEY,
  user_uid TEXT NOT NULL,
  user_email TEXT NOT NULL,
  user_name TEXT NOT NULL DEFAULT 'User',
  category TEXT NOT NULL DEFAULT 'support',
  priority TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'open',
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  assigned_to TEXT,
  rating INTEGER,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_support_tickets_created_at ON support_tickets (created_at DESC);
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS support_tickets_select_policy ON support_tickets;
CREATE POLICY support_tickets_select_policy ON support_tickets
  FOR SELECT TO public
  USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])) OR (user_uid = current_setting('app.current_uid', true)));
DROP POLICY IF EXISTS support_tickets_insert_policy ON support_tickets;
CREATE POLICY support_tickets_insert_policy ON support_tickets
  FOR INSERT TO public
  WITH CHECK ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','user'])) OR (user_uid = current_setting('app.current_uid', true)));
DROP POLICY IF EXISTS support_tickets_update_policy ON support_tickets;
CREATE POLICY support_tickets_update_policy ON support_tickets
  FOR UPDATE TO public
  USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])) OR (user_uid = current_setting('app.current_uid', true)));

CREATE TABLE IF NOT EXISTS support_ticket_messages (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL,
  sender_uid TEXT NOT NULL,
  sender_email TEXT NOT NULL,
  sender_role TEXT NOT NULL DEFAULT 'user',
  message TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_support_ticket_messages_ticket ON support_ticket_messages (ticket_id);
ALTER TABLE support_ticket_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS support_ticket_messages_select_policy ON support_ticket_messages;
CREATE POLICY support_ticket_messages_select_policy ON support_ticket_messages
  FOR SELECT TO public
  USING ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])) OR EXISTS (SELECT 1 FROM support_tickets t WHERE t.id = ticket_id AND t.user_uid = current_setting('app.current_uid', true)));
DROP POLICY IF EXISTS support_ticket_messages_insert_policy ON support_ticket_messages;
CREATE POLICY support_ticket_messages_insert_policy ON support_ticket_messages
  FOR INSERT TO public
  WITH CHECK ((current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])) OR (sender_uid = current_setting('app.current_uid', true) AND EXISTS (SELECT 1 FROM support_tickets t WHERE t.id = ticket_id AND t.user_uid = current_setting('app.current_uid', true))));

CREATE TABLE IF NOT EXISTS discount_coupons (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  discount_type TEXT NOT NULL DEFAULT 'percent',
  discount_value INTEGER NOT NULL DEFAULT 10,
  max_uses INTEGER NOT NULL DEFAULT 100,
  used_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMP,
  created_by TEXT NOT NULL DEFAULT 'admin',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
ALTER TABLE discount_coupons ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS discount_coupons_select_policy ON discount_coupons;
CREATE POLICY discount_coupons_select_policy ON discount_coupons
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth']));
DROP POLICY IF EXISTS discount_coupons_write_policy ON discount_coupons;
CREATE POLICY discount_coupons_write_policy ON discount_coupons
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

CREATE TABLE IF NOT EXISTS platform_announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info',
  is_active BOOLEAN NOT NULL DEFAULT true,
  show_banner BOOLEAN NOT NULL DEFAULT false,
  created_by TEXT NOT NULL DEFAULT 'admin',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
ALTER TABLE platform_announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS platform_announcements_select_policy ON platform_announcements;
CREATE POLICY platform_announcements_select_policy ON platform_announcements
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth']));
DROP POLICY IF EXISTS platform_announcements_write_policy ON platform_announcements;
CREATE POLICY platform_announcements_write_policy ON platform_announcements
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

CREATE TABLE IF NOT EXISTS platform_feature_flags (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'platform',
  enabled BOOLEAN NOT NULL DEFAULT true,
  updated_by TEXT,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
ALTER TABLE platform_feature_flags ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS platform_feature_flags_select_policy ON platform_feature_flags;
CREATE POLICY platform_feature_flags_select_policy ON platform_feature_flags
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth']));
DROP POLICY IF EXISTS platform_feature_flags_write_policy ON platform_feature_flags;
CREATE POLICY platform_feature_flags_write_policy ON platform_feature_flags
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));

CREATE TABLE IF NOT EXISTS database_backup_logs (
  id TEXT PRIMARY KEY,
  backup_type TEXT NOT NULL DEFAULT 'metadata_snapshot',
  status TEXT NOT NULL DEFAULT 'completed',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  retention_days INTEGER NOT NULL DEFAULT 30,
  notes TEXT NOT NULL DEFAULT '',
  initiated_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMP
);
ALTER TABLE database_backup_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS database_backup_logs_select_policy ON database_backup_logs;
CREATE POLICY database_backup_logs_select_policy ON database_backup_logs
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth']));
DROP POLICY IF EXISTS database_backup_logs_write_policy ON database_backup_logs;
CREATE POLICY database_backup_logs_write_policy ON database_backup_logs
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']));

CREATE TABLE IF NOT EXISTS admin_alert_states (
  alert_id TEXT PRIMARY KEY,
  acknowledged_by TEXT NOT NULL,
  acknowledged_at TIMESTAMP NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMP
);
ALTER TABLE admin_alert_states ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admin_alert_states_select_policy ON admin_alert_states;
CREATE POLICY admin_alert_states_select_policy ON admin_alert_states
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth']));
DROP POLICY IF EXISTS admin_alert_states_write_policy ON admin_alert_states;
CREATE POLICY admin_alert_states_write_policy ON admin_alert_states
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth']));

CREATE TABLE IF NOT EXISTS enterprise_role_profiles (
  user_uid TEXT PRIMARY KEY,
  enterprise_role TEXT NOT NULL DEFAULT 'read_only_analyst',
  custom_permissions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  assigned_by TEXT NOT NULL DEFAULT 'system',
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
ALTER TABLE IF EXISTS enterprise_role_profiles ADD COLUMN IF NOT EXISTS custom_permissions_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS session_revoked_at TIMESTAMP;
ALTER TABLE enterprise_role_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS enterprise_role_profiles_select_policy ON enterprise_role_profiles;
CREATE POLICY enterprise_role_profiles_select_policy ON enterprise_role_profiles
  FOR SELECT TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth']));
DROP POLICY IF EXISTS enterprise_role_profiles_write_policy ON enterprise_role_profiles;
CREATE POLICY enterprise_role_profiles_write_policy ON enterprise_role_profiles
  FOR ALL TO public
  USING (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']))
  WITH CHECK (current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth']));

-- Owner-controlled Emergency Lockdown state (singleton row 'default')
CREATE TABLE IF NOT EXISTS platform_security_state (
  id TEXT PRIMARY KEY,
  lockdown_enabled BOOLEAN NOT NULL DEFAULT false,
  lockdown_reason TEXT NOT NULL DEFAULT '',
  lockdown_started_by TEXT,
  lockdown_started_at TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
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
