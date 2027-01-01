import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type {
  ConversationMessage,
  CustomerStoryMetricDTO,
  DeploymentLogEntry,
  GatewayCapabilityConfig,
  GeneratedFile,
  ProjectValidationSummary,
  ProjectVersion,
  SolutionPageDTO,
} from '../shared/types/models.ts';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    fullName: text('full_name').notNull(),
    workspaceName: text('workspace_name').notNull().default('Selvix Workspace'),
    region: text('region').notNull().default('Africa / Global'),
    planTier: text('plan_tier').notNull().default('Free'),
    creditsBalance: integer('credits_balance').notNull().default(30),
    monthlyCreditsLimit: integer('monthly_credits_limit').notNull().default(30),
    topUpCredits: integer('top_up_credits').notNull().default(0),
    status: text('status').notNull().default('active'),
    watermarkOverride: text('watermark_override').notNull().default('auto'), // auto | force_on | force_off
    templatesEnabled: boolean('templates_enabled').notNull().default(false),
    sessionRevokedAt: timestamp('session_revoked_at'),
    lastActiveAt: timestamp('last_active_at').defaultNow(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  () => [
    pgPolicy('users_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','owner_bootstrap','system_analytics'])) OR (uid = current_setting('app.current_uid', true))`,
    }),
    pgPolicy('users_insert_policy', {
      for: 'insert',
      to: 'public',
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','owner_bootstrap'])`,
    }),
    pgPolicy('users_update_policy', {
      for: 'update',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','owner_bootstrap'])`,
    }),
  ]
);

export const userRoles = pgTable(
  'selvix_user_roles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    role: text('role').notNull().default('user'), // super_admin | admin | support | user
    assignedByUid: text('assigned_by_uid'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  () => [
    pgPolicy('selvix_user_roles_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','owner_bootstrap'])`,
    }),
    pgPolicy('selvix_user_roles_insert_policy', {
      for: 'insert',
      to: 'public',
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap'])`,
    }),
    pgPolicy('selvix_user_roles_update_policy', {
      for: 'update',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap'])`,
    }),
    pgPolicy('selvix_user_roles_delete_policy', {
      for: 'delete',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = 'super_admin'`,
    }),
  ]
);

export const adminCredentials = pgTable(
  'admin_credentials',
  {
    id: serial('id').primaryKey(),
    username: text('username').notNull().unique(),
    ownerUid: text('owner_uid').notNull(),
    ownerEmail: text('owner_email').notNull(),
    passwordHash: text('password_hash').notNull(),
    twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
    twoFactorSecret: text('two_factor_secret'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  () => [
    pgPolicy('admin_creds_all_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap'])`,
    }),
  ]
);

export const adminSessions = pgTable(
  'admin_sessions',
  {
    id: serial('id').primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    userUid: text('user_uid').notNull(),
    role: text('role').notNull(),
    authMethod: text('auth_method').notNull(),
    ipAddress: text('ip_address'),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  () => [
    pgPolicy('admin_sessions_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap'])) OR (user_uid = current_setting('app.current_uid', true))`,
    }),
    pgPolicy('admin_sessions_all_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth','owner_bootstrap'])`,
    }),
  ]
);

export const platformTemplates = pgTable(
  'platform_templates',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    tagline: text('tagline').notNull(),
    description: text('description').notNull(),
    targetUseCase: text('target_use_case').notNull(),
    previewImage: text('preview_image').notNull(),
    filesJson: jsonb('files_json').$type<Record<string, GeneratedFile>>(),
    isActive: boolean('is_active').notNull().default(false),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  () => [
    pgPolicy('templates_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','owner_bootstrap'])`,
    }),
    pgPolicy('templates_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const planConfigs = pgTable(
  'plan_configs',
  {
    id: text('id').primaryKey(), // free | payg | pro | business | whitelabel | enterprise
    name: text('name').notNull(),
    subtitle: text('subtitle').notNull(),
    monthlyPriceUsd: integer('monthly_price_usd').notNull().default(0),
    defaultMonthlyCredits: integer('default_monthly_credits').notNull().default(30),
    featuresJson: jsonb('features_json').$type<string[]>().notNull(),
    tiersJson: jsonb('tiers_json')
      .$type<Array<{ credits: number; monthlyUsd: number }>>()
      .notNull(),
    highlighted: boolean('highlighted').notNull().default(false),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  () => [
    pgPolicy('plans_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','owner_bootstrap','system_analytics'])`,
    }),
    pgPolicy('plans_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const aiSystemSettings = pgTable(
  'ai_system_settings',
  {
    id: text('id').primaryKey(),
    activeModel: text('active_model').notNull().default('gemini-4-hydrogen'),
    fallbackModel: text('fallback_model').notNull().default('gemini-4-hydrogen'),
    freeTierModel: text('free_tier_model').notNull().default('gemini-4-hydrogen'),
    proTierModel: text('pro_tier_model').notNull().default('gemini-4-hydrogen'),
    architectModel: text('architect_model').notNull().default('gemini-4-hydrogen'),
    coderModel: text('coder_model').notNull().default('deepseek/deepseek-chat-v3-0324'),
    debuggerModel: text('debugger_model').notNull().default('gemini-4-hydrogen'),
    multiAgentEnabled: boolean('multi_agent_enabled').notNull().default(true),
    defaultWatermarkEnabled: boolean('default_watermark_enabled').notNull().default(true),
    watermarkTargetUrl: text('watermark_target_url'),
    apiKeyOverrideEncrypted: text('api_key_override_encrypted'),
    openrouterKeyEncrypted: text('openrouter_key_encrypted'),
    deepseekKeyEncrypted: text('deepseek_key_encrypted'),
    groqKeyEncrypted: text('groq_key_encrypted'),
    maxTokensPerRequest: integer('max_tokens_per_request').notNull().default(32000),
    dailyFreeCredits: integer('daily_free_credits').notNull().default(5),
    maintenanceMode: boolean('maintenance_mode').notNull().default(false),
    request10Migrated: boolean('request10_migrated').notNull().default(false),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  () => [
    pgPolicy('ai_settings_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','system_ai_runtime'])`,
    }),
    pgPolicy('ai_settings_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth'])`,
    }),
  ]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUid: text('actor_uid').notNull(),
    actorEmail: text('actor_email').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    details: jsonb('details').$type<Record<string, unknown>>().notNull(),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('audit_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_analytics'])`,
    }),
    pgPolicy('audit_insert_policy', {
      for: 'insert',
      to: 'public',
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','owner_bootstrap'])`,
    }),
    pgPolicy('audit_no_update_policy', {
      for: 'update',
      to: 'public',
      using: sql`false`,
    }),
    pgPolicy('audit_no_delete_policy', {
      for: 'delete',
      to: 'public',
      using: sql`false`,
    }),
  ]
);

export const analyticsEvents = pgTable(
  'analytics_events',
  {
    id: serial('id').primaryKey(),
    projectId: text('project_id').notNull().default('platform'),
    ownerUid: text('owner_uid').notNull().default('platform'),
    visitorHash: text('visitor_hash').notNull(),
    sessionId: text('session_id').notNull(),
    eventType: text('event_type').notNull().default('page_view'), // page_view | heartbeat
    pagePath: text('page_path').notNull().default('/'),
    source: text('source').notNull().default('Direct'), // Direct | Google / SEO | Social Media | Referral | Paid Ads
    deviceType: text('device_type').notNull().default('Desktop'), // Desktop | Mobile | Tablet
    countryCode: text('country_code').notNull().default('TZ'),
    countryName: text('country_name').notNull().default('Tanzania'),
    durationSec: integer('duration_sec').notNull().default(45),
    bounced: boolean('bounced').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('analytics_insert_policy', {
      for: 'insert',
      to: 'public',
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','system_analytics'])`,
    }),
    pgPolicy('analytics_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','system_analytics'])`,
    }),
  ]
);

export const publishedDeployments = pgTable(
  'published_deployments',
  {
    slug: text('slug').primaryKey(),
    projectId: text('project_id').notNull(),
    ownerUid: text('owner_uid').notNull(),
    title: text('title').notNull(),
    bundledCode: text('bundled_code').notNull(),
    bundledCss: text('bundled_css').notNull().default(''),
    filesCount: integer('files_count').notNull().default(0),
    visitsCount: integer('visits_count').notNull().default(0),
    status: text('status').notNull().default('active'), // active | suspended
    isFeatured: boolean('is_featured').notNull().default(false),
    deployEngine: text('deploy_engine').notNull().default('selvix_local_dev'), // selvix_local_dev | selvix_vps
    activeRunId: text('active_run_id'),
    framework: text('framework').notNull().default('react-vite'),
    externalUrl: text('external_url'),
    customDomain: text('custom_domain'),
    showWatermark: boolean('show_watermark').notNull().default(true),
    sourceFilesJson: jsonb('source_files_json').$type<Array<{ path: string; content: string }>>(),
    publishedAt: timestamp('published_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('deployments_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','system_analytics'])`,
    }),
    pgPolicy('deployments_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_analytics'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_analytics'])`,
    }),
  ]
);

export const deploymentConfigs = pgTable(
  'deployment_configs',
  {
    projectId: text('project_id').primaryKey(),
    ownerUid: text('owner_uid').notNull(),
    slug: text('slug').notNull(),
    framework: text('framework').notNull().default('auto'), // auto | react-vite | react | vite | html-css-js
    detectedFramework: text('detected_framework').notNull().default('react-vite'),
    buildCommand: text('build_command').notNull().default('vite build'),
    installCommand: text('install_command').notNull().default('npm ci'),
    outputDirectory: text('output_directory').notNull().default('dist'),
    rootDirectory: text('root_directory').notNull().default('.'),
    nodeVersion: text('node_version').notNull().default('22'),
    customDomain: text('custom_domain'),
    customDomainVerified: boolean('custom_domain_verified').notNull().default(false),
    autoSslEnabled: boolean('auto_ssl_enabled').notNull().default(true),
    environmentMode: text('environment_mode').notNull().default('local_dev'), // local_dev | vps_production
    runtimeType: text('runtime_type').notNull().default('static'), // static | node
    hostingPlan: text('hosting_plan').notNull().default('starter'), // starter | pro | scale
    cpuLimit: text('cpu_limit').notNull().default('1.0'),
    memoryLimitMb: integer('memory_limit_mb').notNull().default(512),
    timeoutSec: integer('timeout_sec').notNull().default(60),
    dbProvisioned: boolean('db_provisioned').notNull().default(false),
    envVarKeysJson: jsonb('env_var_keys_json')
      .$type<Array<{ key: string; isSecret: boolean }>>()
      .notNull()
      .default([]),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('deployment_configs_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','system_auth','system_analytics','public'])`,
    }),
    pgPolicy('deployment_configs_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_analytics'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_analytics'])`,
    }),
  ]
);

export const deploymentRuns = pgTable(
  'deployment_runs',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id').notNull(),
    ownerUid: text('owner_uid').notNull(),
    slug: text('slug').notNull(),
    versionNumber: integer('version_number').notNull().default(1),
    title: text('title').notNull(),
    environment: text('environment').notNull().default('local_dev'), // local_dev | vps_production
    status: text('status').notNull().default('queued'), // queued | validating | building | ready | failed | deleted
    triggerType: text('trigger_type').notNull().default('manual'), // manual | redeploy | rollback
    framework: text('framework').notNull().default('react-vite'),
    buildCommand: text('build_command').notNull().default('vite build'),
    outputDirectory: text('output_directory').notNull().default('dist'),
    filesCount: integer('files_count').notNull().default(0),
    bundleSizeBytes: integer('bundle_size_bytes').notNull().default(0),
    durationMs: integer('duration_ms').notNull().default(0),
    deploymentCreditsUsed: integer('deployment_credits_used').notNull().default(0),
    liveUrl: text('live_url'),
    futureDomainUrl: text('future_domain_url').notNull(),
    customDomain: text('custom_domain'),
    sslStatus: text('ssl_status').notNull().default('not_configured'), // not_configured | pending_dns | active
    logsJson: jsonb('logs_json').$type<DeploymentLogEntry[]>().notNull().default([]),
    validationJson: jsonb('validation_json').$type<ProjectValidationSummary>(),
    bundledCode: text('bundled_code'),
    bundledCss: text('bundled_css'),
    artifactChecksum: text('artifact_checksum'),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  () => [
    pgPolicy('deployment_runs_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','system_auth','system_analytics','public'])`,
    }),
    pgPolicy('deployment_runs_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_analytics'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_analytics'])`,
    }),
  ]
);

export const userProjects = pgTable(
  'user_projects',
  {
    projectId: text('project_id').primaryKey(),
    ownerUid: text('owner_uid').notNull(),
    ownerEmail: text('owner_email').notNull().default(''),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    subdomainSlug: text('subdomain_slug').notNull().default(''),
    visibility: text('visibility').notNull().default('private'), // private | workspace | public
    linkAccess: text('link_access').notNull().default('view'), // none | view | edit
    filesCount: integer('files_count').notNull().default(0),
    filesJson: jsonb('files_json').$type<Record<string, GeneratedFile>>(),
    messagesJson: jsonb('messages_json').$type<ConversationMessage[]>(),
    versionsJson: jsonb('versions_json').$type<ProjectVersion[]>(),
    lastPrompt: text('last_prompt'),
    templateId: text('template_id'),
    previewImage: text('preview_image'),
    starred: boolean('starred').notNull().default(false),
    publishedAt: timestamp('published_at'),
    watermarkOverride: text('watermark_override').notNull().default('auto'), // auto | force_on | force_off
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('user_projects_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','system_analytics','public'])) OR (owner_uid = current_setting('app.current_uid', true))`,
    }),
    pgPolicy('user_projects_insert_policy', {
      for: 'insert',
      to: 'public',
      withCheck: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_analytics','public'])) OR (owner_uid = current_setting('app.current_uid', true))`,
    }),
    pgPolicy('user_projects_update_policy', {
      for: 'update',
      to: 'public',
      using: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_analytics'])) OR (owner_uid = current_setting('app.current_uid', true))`,
    }),
    pgPolicy('user_projects_delete_policy', {
      for: 'delete',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const platformIntegrations = pgTable(
  'platform_integrations',
  {
    id: text('id').primaryKey(), // 'default'
    azampayEnabled: boolean('azampay_enabled').notNull().default(false),
    azampayKeyEncrypted: text('azampay_key_encrypted'),
    selcomEnabled: boolean('selcom_enabled').notNull().default(false),
    selcomKeyEncrypted: text('selcom_key_encrypted'),
    flutterwaveEnabled: boolean('flutterwave_enabled').notNull().default(false),
    flutterwaveKeyEncrypted: text('flutterwave_key_encrypted'),
    stripeEnabled: boolean('stripe_enabled').notNull().default(false),
    stripeKeyEncrypted: text('stripe_key_encrypted'),
    paypalEnabled: boolean('paypal_enabled').notNull().default(false),
    paypalKeyEncrypted: text('paypal_key_encrypted'),
    palmpesaEnabled: boolean('palmpesa_enabled').notNull().default(false),
    palmpesaKeyEncrypted: text('palmpesa_key_encrypted'),
    palmpesaSigningSecretEncrypted: text('palmpesa_signing_secret_encrypted'),
    whatsappMerchantPhone: text('whatsapp_merchant_phone').notNull().default('+255755000000'),
    whatsappEnabled: boolean('whatsapp_enabled').notNull().default(false),
    paymentGatewayRulesJson: jsonb('payment_gateway_rules_json').$type<Record<string, GatewayCapabilityConfig>>(),
    vercelEnabled: boolean('vercel_enabled').notNull().default(false),
    vercelTokenEncrypted: text('vercel_token_encrypted'),
    netlifyEnabled: boolean('netlify_enabled').notNull().default(false),
    netlifyTokenEncrypted: text('netlify_token_encrypted'),
    githubOauthEncrypted: text('github_oauth_encrypted'),
    supabaseOauthEncrypted: text('supabase_oauth_encrypted'),
    cpanelHost: text('cpanel_host'),
    cpanelUsername: text('cpanel_username'),
    cpanelTokenEncrypted: text('cpanel_token_encrypted'),
    resendKeyEncrypted: text('resend_key_encrypted'),
    supportEmail: text('support_email').notNull().default('support@selvixtech.online'),
    primaryDomain: text('primary_domain').notNull().default('builder.selvixtech.online'),
    wildcardDomain: text('wildcard_domain').notNull().default('selvixtech.online'),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('platform_integrations_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','public','system_auth'])`,
    }),
    pgPolicy('platform_integrations_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth'])`,
    }),
  ]
);

export const hostingInfrastructure = pgTable(
  'hosting_infrastructure',
  {
    id: text('id').primaryKey(), // 'default'
    vpsHostingEnabled: boolean('vps_hosting_enabled').notNull().default(false),
    vpsHost: text('vps_host'),
    vpsAgentUrl: text('vps_agent_url'),
    vpsAgentSecretEncrypted: text('vps_agent_secret_encrypted'),
    vpsDockerImage: text('vps_docker_image').notNull().default('node:22-alpine'),
    cloudflareTokenEncrypted: text('cloudflare_token_encrypted'),
    cloudflareZoneId: text('cloudflare_zone_id'),
    hostingBaseDomain: text('hosting_base_domain').notNull().default('selvix.site'),
    nginxAutoReload: boolean('nginx_auto_reload').notNull().default(true),
    maxCpuCores: text('max_cpu_cores').notNull().default('1.0'),
    maxMemoryMb: integer('max_memory_mb').notNull().default(512),
    maxTimeoutSec: integer('max_timeout_sec').notNull().default(60),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('hosting_infrastructure_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','public','system_auth'])`,
    }),
    pgPolicy('hosting_infrastructure_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth'])`,
    }),
  ]
);

export const paymentTransactions = pgTable(
  'payment_transactions',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid').notNull(),
    userEmail: text('user_email').notNull(),
    customerName: text('customer_name'),
    market: text('market').notNull().default('local_tz'), // local_tz | international
    provider: text('provider').notNull(), // palmpesa | azampay | selcom | flutterwave | stripe | paypal | whatsapp
    currency: text('currency').notNull().default('TZS'), // TZS | KES | UGX | USD | EUR
    amount: integer('amount').notNull().default(0),
    planTier: text('plan_tier').notNull(),
    creditsAdded: integer('credits_added').notNull().default(0),
    phoneNumber: text('phone_number'),
    status: text('status').notNull().default('completed'), // pending | completed | failed
    reference: text('reference').notNull().unique(),
    externalOrderId: text('external_order_id'),
    providerReference: text('provider_reference'),
    providerChannel: text('provider_channel'),
    providerStatus: text('provider_status'),
    failureReason: text('failure_reason'),
    lastEventId: text('last_event_id'),
    processedEventIdsJson: jsonb('processed_event_ids_json').$type<string[]>(),
    statusUrl: text('status_url'),
    fulfilledAt: timestamp('fulfilled_at'),
    updatedAt: timestamp('updated_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('payment_transactions_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])`,
    }),
    pgPolicy('payment_transactions_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const referralSettings = pgTable(
  'referral_settings',
  {
    id: text('id').primaryKey(), // 'default'
    enabled: boolean('enabled').notNull().default(true),
    referrerRewardCredits: integer('referrer_reward_credits').notNull().default(100),
    inviteeBonusCredits: integer('invitee_bonus_credits').notNull().default(100),
    requireFirstAiUse: boolean('require_first_ai_use').notNull().default(true),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('referral_settings_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth'])`,
    }),
    pgPolicy('referral_settings_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const referralCodes = pgTable(
  'referral_codes',
  {
    userUid: text('user_uid').primaryKey(),
    code: text('code').notNull().unique(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('referral_codes_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth'])`,
    }),
    pgPolicy('referral_codes_insert_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const referrals = pgTable(
  'referrals',
  {
    id: serial('id').primaryKey(),
    referralCode: text('referral_code').notNull(),
    referrerUid: text('referrer_uid').notNull(),
    referredUid: text('referred_uid').notNull().unique(),
    referredEmail: text('referred_email').notNull(),
    status: text('status').notNull().default('pending'), // pending | rewarded | blocked
    rewardCredits: integer('reward_credits').notNull().default(0),
    inviteeBonusGranted: integer('invitee_bonus_granted').notNull().default(0),
    fraudFlag: text('fraud_flag'),
    ipHash: text('ip_hash'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    qualifiedAt: timestamp('qualified_at'),
    rewardedAt: timestamp('rewarded_at'),
  },
  () => [
    pgPolicy('referrals_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','system_analytics'])`,
    }),
    pgPolicy('referrals_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const legalDocuments = pgTable(
  'legal_documents',
  {
    id: text('id').primaryKey(), // 'privacy' | 'terms'
    title: text('title').notNull(),
    subtitle: text('subtitle').notNull().default(''),
    lastUpdatedLabel: text('last_updated_label').notNull().default('December 2026'),
    contentMarkdown: text('content_markdown').notNull(),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('legal_documents_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','owner_bootstrap'])`,
    }),
    pgPolicy('legal_documents_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const customerStories = pgTable(
  'customer_stories',
  {
    id: text('id').primaryKey(),
    company: text('company').notNull(),
    headline: text('headline').notNull().default(''),
    summary: text('summary').notNull(),
    beforeText: text('before_text').notNull().default(''),
    outcomeText: text('outcome_text').notNull().default(''),
    imageUrl: text('image_url').notNull().default(''),
    metricsJson: jsonb('metrics_json').$type<CustomerStoryMetricDTO[]>().notNull().default([]),
    isFeatured: boolean('is_featured').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('customer_stories_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','owner_bootstrap'])`,
    }),
    pgPolicy('customer_stories_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const workspaceIntegrationsCatalog = pgTable(
  'workspace_integrations_catalog',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    category: text('category').notNull().default('Productivity'),
    authType: text('auth_type').notNull().default('api_key'), // google_oauth | api_key | webhook
    googleService: text('google_service'), // gmail | drive | sheets | calendar | null
    description: text('description').notNull().default(''),
    logoUrl: text('logo_url').notNull().default(''),
    brandColor: text('brand_color').notNull().default('#0B57D0'),
    apiKeyLabel: text('api_key_label').notNull().default('API Key'),
    apiKeyPlaceholder: text('api_key_placeholder').notNull().default('Paste your API key...'),
    docsUrl: text('docs_url').notNull().default(''),
    termsUrl: text('terms_url').notNull().default(''),
    pricingUrl: text('pricing_url').notNull().default(''),
    providerRulesUrl: text('provider_rules_url').notNull().default(''),
    credentialsUrl: text('credentials_url').notNull().default(''),
    createdByLabel: text('created_by_label').notNull().default(''),
    createdByUrl: text('created_by_url').notNull().default(''),
    limitationsText: text('limitations_text').notNull().default(''),
    usesCredits: boolean('uses_credits').notNull().default(false),
    supportsEnvironment: boolean('supports_environment').notNull().default(false),
    isRecommended: boolean('is_recommended').notNull().default(false),
    isFeatured: boolean('is_featured').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('workspace_integrations_catalog_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','owner_bootstrap'])`,
    }),
    pgPolicy('workspace_integrations_catalog_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const userIntegrationConnections = pgTable(
  'user_integration_connections',
  {
    id: text('id').primaryKey(),
    ownerUid: text('owner_uid').notNull(),
    integrationId: text('integration_id').notNull(),
    customName: text('custom_name'),
    customCategory: text('custom_category'),
    customDescription: text('custom_description'),
    customLogoUrl: text('custom_logo_url'),
    customEndpointUrl: text('custom_endpoint_url'),
    authType: text('auth_type').notNull().default('api_key'),
    status: text('status').notNull().default('connected'), // connected | disconnected
    accountLabel: text('account_label').notNull().default(''),
    secretEncrypted: text('secret_encrypted'),
    maskedSecret: text('masked_secret').notNull().default(''),
    environment: text('environment').notNull().default('live'), // sandbox | live
    publicClientId: text('public_client_id'),
    accessScope: text('access_scope').notNull().default('workspace'), // workspace | private | restricted
    approvalMode: text('approval_mode').notNull().default('ask'), // ask | always_allow | read_only
    linkedProjectIdsJson: jsonb('linked_project_ids_json').$type<string[]>().notNull().default([]),
    creditsUsed30d: integer('credits_used_30d').notNull().default(0),
    connectedAt: timestamp('connected_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('user_integration_connections_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true))`,
    }),
    pgPolicy('user_integration_connections_insert_policy', {
      for: 'insert',
      to: 'public',
      withCheck: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true))`,
    }),
    pgPolicy('user_integration_connections_update_policy', {
      for: 'update',
      to: 'public',
      using: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true))`,
    }),
    pgPolicy('user_integration_connections_delete_policy', {
      for: 'delete',
      to: 'public',
      using: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true))`,
    }),
  ]
);

export const userAuthAccounts = pgTable(
  'user_auth_accounts',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'),
    authProvidersJson: jsonb('auth_providers_json').$type<string[]>().notNull().default([]),
    githubId: text('github_id'),
    githubUsername: text('github_username'),
    avatarUrl: text('avatar_url'),
    emailVerified: boolean('email_verified').notNull().default(false),
    phoneNormalized: text('phone_normalized'),
    phoneMasked: text('phone_masked'),
    phoneVerified: boolean('phone_verified').notNull().default(false),
    whatsappOtpEnabled: boolean('whatsapp_otp_enabled').notNull().default(false),
    welcomeEmailSentAt: timestamp('welcome_email_sent_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => []
);

export const passwordResetOtps = pgTable(
  'password_reset_otps',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull(),
    otpHash: text('otp_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => []
);

export const projectInvitations = pgTable(
  'project_invitations',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id').notNull(),
    projectName: text('project_name').notNull(),
    ownerUid: text('owner_uid').notNull(),
    ownerEmail: text('owner_email').notNull(),
    ownerName: text('owner_name').notNull(),
    inviteeEmail: text('invitee_email').notNull(),
    inviteeName: text('invitee_name').notNull().default(''),
    inviteeUid: text('invitee_uid'),
    role: text('role').notNull().default('editor'), // owner | admin | editor | viewer
    tokenHash: text('token_hash').notNull().unique(),
    status: text('status').notNull().default('pending'), // pending | verified | revoked
    expiresAt: timestamp('expires_at').notNull(),
    verifiedAt: timestamp('verified_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => []
);

export const solutionPages = pgTable(
  'solution_pages',
  {
    slug: text('slug').primaryKey(),
    menuLabel: text('menu_label').notNull(),
    menuDescription: text('menu_description').notNull().default(''),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    payloadJson: jsonb('payload_json').$type<SolutionPageDTO>().notNull(),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('solution_pages_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth','owner_bootstrap'])`,
    }),
    pgPolicy('solution_pages_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const usersRelations = relations(users, ({ one }) => ({
  roleRecord: one(userRoles, {
    fields: [users.id],
    references: [userRoles.userId],
  }),
}));

export const userRolesRelations = relations(userRoles, ({ one }) => ({
  user: one(users, {
    fields: [userRoles.userId],
    references: [users.id],
  }),
}));

export const inAppNotifications = pgTable(
  'in_app_notifications',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    imageUrl: text('image_url'),
    ctaLabel: text('cta_label'),
    ctaUrl: text('cta_url'),
    kind: text('kind').notNull().default('announcement'), // welcome | announcement | system | personal
    targetMode: text('target_mode').notNull().default('all'), // all | selected
    targetUidsJson: jsonb('target_uids_json').$type<string[]>(),
    createdBy: text('created_by').notNull().default('system'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('in_app_notifications_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth'])`,
    }),
    pgPolicy('in_app_notifications_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const userNotificationStates = pgTable(
  'user_notification_states',
  {
    id: text('id').primaryKey(),
    notificationId: text('notification_id').notNull(),
    userUid: text('user_uid').notNull(),
    readAt: timestamp('read_at'),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('user_notification_states_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (user_uid = current_setting('app.current_uid', true))`,
    }),
    pgPolicy('user_notification_states_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (user_uid = current_setting('app.current_uid', true))`,
      withCheck: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (user_uid = current_setting('app.current_uid', true))`,
    }),
  ]
);

export const notificationSettings = pgTable(
  'notification_settings',
  {
    id: text('id').primaryKey(),
    soundEnabled: boolean('sound_enabled').notNull().default(true),
    ringtoneAssetId: text('ringtone_asset_id'),
    ringtoneName: text('ringtone_name'),
    ringtoneMimeType: text('ringtone_mime_type'),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('notification_settings_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth'])`,
    }),
    pgPolicy('notification_settings_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const notificationMediaAssets = pgTable(
  'notification_media_assets',
  {
    id: text('id').primaryKey(),
    assetKind: text('asset_kind').notNull(), // image | audio
    mimeType: text('mime_type').notNull(),
    originalName: text('original_name').notNull().default(''),
    base64Data: text('base64_data').notNull(),
    byteSize: integer('byte_size').notNull().default(0),
    uploadedBy: text('uploaded_by').notNull().default('admin'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('notification_media_assets_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth'])`,
    }),
    pgPolicy('notification_media_assets_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

// =========================================================================
// ENTERPRISE SUPER ADMIN CONTROL CENTER — ADDITIVE TABLES
// =========================================================================

export const aiUsageLogs = pgTable(
  'ai_usage_logs',
  {
    id: serial('id').primaryKey(),
    provider: text('provider').notNull(), // gemini | openrouter | deepseek | groq
    model: text('model').notNull(),
    agentRole: text('agent_role').notNull().default('coder'), // architect | coder | debugger | image | assistant
    userUid: text('user_uid'),
    projectId: text('project_id'),
    requestType: text('request_type').notNull().default('build'), // build | chat | repair | image | assistant
    status: text('status').notNull().default('success'), // success | failed
    latencyMs: integer('latency_ms').notNull().default(0),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    totalTokens: integer('total_tokens').notNull().default(0),
    estimatedCostMicroUsd: integer('estimated_cost_micro_usd').notNull().default(0), // $1 = 1,000,000 micro-USD
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('ai_usage_logs_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','system_analytics','system_ai_runtime'])`,
    }),
    pgPolicy('ai_usage_logs_insert_policy', {
      for: 'insert',
      to: 'public',
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','system_ai_runtime','system_analytics'])`,
    }),
  ]
);

export const aiBudgetSettings = pgTable(
  'ai_budget_settings',
  {
    id: text('id').primaryKey(), // 'default'
    monthlyBudgetUsd: integer('monthly_budget_usd').notNull().default(200),
    alertThresholdPct: integer('alert_threshold_pct').notNull().default(80),
    perUserDailyLimit: integer('per_user_daily_limit').notNull().default(100),
    requestTimeoutMs: integer('request_timeout_ms').notNull().default(60000),
    disabledModelsJson: jsonb('disabled_models_json').$type<string[]>().notNull().default([]),
    fallbackOrderJson: jsonb('fallback_order_json').$type<string[]>().notNull().default(['gemini', 'openrouter', 'deepseek', 'groq']),
    providerPricingJson: jsonb('provider_pricing_json')
      .$type<Record<string, { inputPer1MTokensUsd: number; outputPer1MTokensUsd: number }>>()
      .notNull()
      .default({}),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('ai_budget_settings_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','system_ai_runtime','system_analytics'])`,
    }),
    pgPolicy('ai_budget_settings_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const securityEvents = pgTable(
  'security_events',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid'),
    email: text('email'),
    eventType: text('event_type').notNull(), // login_success | login_failed | signup | google_signup | new_device | ip_change | session_revoked | admin_action | rate_limit
    severity: text('severity').notNull().default('low'), // low | medium | high | critical
    riskScore: integer('risk_score').notNull().default(0),
    ipAddress: text('ip_address'),
    countryCode: text('country_code'),
    countryName: text('country_name'),
    region: text('region'),
    city: text('city'),
    deviceCategory: text('device_category'),
    os: text('os'),
    browser: text('browser'),
    userAgent: text('user_agent'),
    status: text('status').notNull().default('recorded'), // recorded | flagged | resolved
    detailsJson: jsonb('details_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('security_events_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','system_analytics'])`,
    }),
    pgPolicy('security_events_insert_policy', {
      for: 'insert',
      to: 'public',
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','owner_bootstrap','system_analytics'])`,
    }),
    pgPolicy('security_events_update_policy', {
      for: 'update',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const supportTickets = pgTable(
  'support_tickets',
  {
    id: text('id').primaryKey(),
    userUid: text('user_uid').notNull(),
    userEmail: text('user_email').notNull(),
    userName: text('user_name').notNull().default('User'),
    category: text('category').notNull().default('support'), // support | bug | feature | complaint | billing
    priority: text('priority').notNull().default('medium'), // low | medium | high | urgent
    status: text('status').notNull().default('open'), // open | in_progress | resolved | closed
    subject: text('subject').notNull(),
    description: text('description').notNull(),
    assignedTo: text('assigned_to'),
    rating: integer('rating'), // 1..5 CSAT
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('support_tickets_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])) OR (user_uid = current_setting('app.current_uid', true))`,
    }),
    pgPolicy('support_tickets_insert_policy', {
      for: 'insert',
      to: 'public',
      withCheck: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','user'])) OR (user_uid = current_setting('app.current_uid', true))`,
    }),
    pgPolicy('support_tickets_update_policy', {
      for: 'update',
      to: 'public',
      using: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])) OR (user_uid = current_setting('app.current_uid', true))`,
    }),
  ]
);

export const supportTicketMessages = pgTable(
  'support_ticket_messages',
  {
    id: text('id').primaryKey(),
    ticketId: text('ticket_id').notNull(),
    senderUid: text('sender_uid').notNull(),
    senderEmail: text('sender_email').notNull(),
    senderRole: text('sender_role').notNull().default('user'), // user | admin | support
    message: text('message').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('support_ticket_messages_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])) OR EXISTS (SELECT 1 FROM support_tickets t WHERE t.id = ticket_id AND t.user_uid = current_setting('app.current_uid', true))`,
    }),
    pgPolicy('support_ticket_messages_insert_policy', {
      for: 'insert',
      to: 'public',
      withCheck: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])) OR (sender_uid = current_setting('app.current_uid', true) AND EXISTS (SELECT 1 FROM support_tickets t WHERE t.id = ticket_id AND t.user_uid = current_setting('app.current_uid', true)))`,
    }),
  ]
);

export const discountCoupons = pgTable(
  'discount_coupons',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    description: text('description').notNull().default(''),
    discountType: text('discount_type').notNull().default('percent'), // percent | fixed_usd | credits
    discountValue: integer('discount_value').notNull().default(10),
    maxUses: integer('max_uses').notNull().default(100),
    usedCount: integer('used_count').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    expiresAt: timestamp('expires_at'),
    createdBy: text('created_by').notNull().default('admin'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('discount_coupons_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])`,
    }),
    pgPolicy('discount_coupons_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const platformAnnouncements = pgTable(
  'platform_announcements',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    severity: text('severity').notNull().default('info'), // info | warning | critical | success
    isActive: boolean('is_active').notNull().default(true),
    showBanner: boolean('show_banner').notNull().default(false),
    createdBy: text('created_by').notNull().default('admin'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('platform_announcements_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth'])`,
    }),
    pgPolicy('platform_announcements_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const platformFeatureFlags = pgTable(
  'platform_feature_flags',
  {
    key: text('key').primaryKey(),
    label: text('label').notNull(),
    description: text('description').notNull().default(''),
    category: text('category').notNull().default('platform'), // platform | ai | billing | security
    enabled: boolean('enabled').notNull().default(true),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('platform_feature_flags_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','user','public','system_auth'])`,
    }),
    pgPolicy('platform_feature_flags_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const databaseBackupLogs = pgTable(
  'database_backup_logs',
  {
    id: text('id').primaryKey(),
    backupType: text('backup_type').notNull().default('metadata_snapshot'), // metadata_snapshot | scheduled | manual_export
    status: text('status').notNull().default('completed'), // running | completed | failed
    sizeBytes: integer('size_bytes').notNull().default(0),
    retentionDays: integer('retention_days').notNull().default(30),
    notes: text('notes').notNull().default(''),
    initiatedBy: text('initiated_by').notNull().default('system'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  () => [
    pgPolicy('database_backup_logs_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
    pgPolicy('database_backup_logs_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth'])`,
    }),
  ]
);

export const adminAlertStates = pgTable(
  'admin_alert_states',
  {
    alertId: text('alert_id').primaryKey(),
    acknowledgedBy: text('acknowledged_by').notNull(),
    acknowledgedAt: timestamp('acknowledged_at').defaultNow().notNull(),
    resolvedAt: timestamp('resolved_at'),
  },
  () => [
    pgPolicy('admin_alert_states_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])`,
    }),
    pgPolicy('admin_alert_states_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])`,
    }),
  ]
);

export const enterpriseRoleProfiles = pgTable(
  'enterprise_role_profiles',
  {
    userUid: text('user_uid').primaryKey(),
    enterpriseRole: text('enterprise_role').notNull().default('read_only_analyst'), // super_admin | system_admin | support_admin | finance_admin | read_only_analyst
    customPermissionsJson: jsonb('custom_permissions_json').$type<string[]>().notNull().default([]),
    assignedBy: text('assigned_by').notNull().default('system'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('enterprise_role_profiles_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])`,
    }),
    pgPolicy('enterprise_role_profiles_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth'])`,
    }),
  ]
);

export const platformSecurityState = pgTable(
  'platform_security_state',
  {
    id: text('id').primaryKey(), // 'default'
    lockdownEnabled: boolean('lockdown_enabled').notNull().default(false),
    lockdownReason: text('lockdown_reason').notNull().default(''),
    lockdownStartedBy: text('lockdown_started_by'),
    lockdownStartedAt: timestamp('lockdown_started_at'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('platform_security_state_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth'])`,
    }),
    pgPolicy('platform_security_state_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth'])`,
    }),
  ]
);

export const projectMemories = pgTable(
  'project_memories',
  {
    projectId: text('project_id').primaryKey(),
    ownerUid: text('owner_uid').notNull(),
    architectureSummary: text('architecture_summary').notNull().default(''),
    techStack: text('tech_stack').notNull().default('react-vite'),
    fileStructureJson: jsonb('file_structure_json').$type<string[]>().notNull().default([]),
    designSystemJson: jsonb('design_system_json').$type<Record<string, unknown> | null>(),
    implementationDecisionsJson: jsonb('implementation_decisions_json').$type<string[]>().notNull().default([]),
    completedFeaturesJson: jsonb('completed_features_json').$type<string[]>().notNull().default([]),
    pendingFeaturesJson: jsonb('pending_features_json').$type<string[]>().notNull().default([]),
    requirementsChecklistJson: jsonb('requirements_checklist_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    knownBugsJson: jsonb('known_bugs_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    userRequirementsJson: jsonb('user_requirements_json').$type<string[]>().notNull().default([]),
    buildHistoryJson: jsonb('build_history_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    resourceSummaryJson: jsonb('resource_summary_json').$type<Record<string, unknown>>().notNull().default({}),
    lastInspectedAt: timestamp('last_inspected_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('project_memories_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true))`,
    }),
    pgPolicy('project_memories_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true))`,
      withCheck: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true))`,
    }),
  ]
);

export const projectCheckpoints = pgTable(
  'project_checkpoints',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id').notNull(),
    ownerUid: text('owner_uid').notNull(),
    label: text('label').notNull(),
    source: text('source').notNull().default('ai'), // ai | manual | pre_restore | recovery
    summary: text('summary').notNull().default(''),
    filesCount: integer('files_count').notNull().default(0),
    addedFilesJson: jsonb('added_files_json').$type<string[]>().notNull().default([]),
    modifiedFilesJson: jsonb('modified_files_json').$type<string[]>().notNull().default([]),
    deletedFilesJson: jsonb('deleted_files_json').$type<string[]>().notNull().default([]),
    filesSnapshotJson: jsonb('files_snapshot_json').$type<Record<string, GeneratedFile>>().notNull(),
    validationPassed: boolean('validation_passed'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('project_checkpoints_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true))`,
    }),
    pgPolicy('project_checkpoints_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true))`,
      withCheck: sql`(current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])) OR (owner_uid = current_setting('app.current_uid', true))`,
    }),
  ]
);

// =========================================================================
// NEXTSMS API v2 — WHATSAPP OTP, DUAL-CHANNEL ADMIN MFA & DELIVERY LOGS
// =========================================================================

export const otpChallenges = pgTable(
  'otp_challenges',
  {
    id: text('id').primaryKey(),
    challengeGroupId: text('challenge_group_id').notNull(),
    userUid: text('user_uid'),
    purpose: text('purpose').notNull(), // user_register | user_login | user_reset | admin_login | admin_setup
    channel: text('channel').notNull(), // whatsapp | email
    destinationHash: text('destination_hash').notNull(),
    destinationMasked: text('destination_masked').notNull(),
    otpHash: text('otp_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(5),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>().notNull().default({}),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    invalidatedAt: timestamp('invalidated_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('otp_challenges_system_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const otpDeliveryLogs = pgTable(
  'otp_delivery_logs',
  {
    id: serial('id').primaryKey(),
    challengeId: text('challenge_id'),
    provider: text('provider').notNull(), // nextsms_whatsapp | email
    providerMessageId: text('provider_message_id'),
    destinationMasked: text('destination_masked').notNull(),
    purpose: text('purpose').notNull(),
    status: text('status').notNull().default('queued'), // queued | sent | delivered | read | failed | test_mode
    isTest: boolean('is_test').notNull().default(false),
    errorCode: text('error_code'),
    errorSummary: text('error_summary'),
    callbackPayloadJson: jsonb('callback_payload_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('otp_delivery_logs_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
    pgPolicy('otp_delivery_logs_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
  ]
);

export const adminMfaSettings = pgTable(
  'admin_mfa_settings',
  {
    id: text('id').primaryKey(), // 'default'
    whatsappOtpEnabled: boolean('whatsapp_otp_enabled').notNull().default(false),
    emailOtpEnabled: boolean('email_otp_enabled').notNull().default(true),
    requireBothChannels: boolean('require_both_channels').notNull().default(true),
    otpExpiryMinutes: integer('otp_expiry_minutes').notNull().default(5),
    resendCooldownSec: integer('resend_cooldown_sec').notNull().default(60),
    primaryWhatsappEncrypted: text('primary_whatsapp_encrypted'),
    primaryWhatsappMasked: text('primary_whatsapp_masked'),
    backupWhatsappEncrypted: text('backup_whatsapp_encrypted'),
    backupWhatsappMasked: text('backup_whatsapp_masked'),
    backupEmailEncrypted: text('backup_email_encrypted'),
    backupEmailMasked: text('backup_email_masked'),
    loginAlertWhatsappEnabled: boolean('login_alert_whatsapp_enabled').notNull().default(true),
    loginAlertEmailEnabled: boolean('login_alert_email_enabled').notNull().default(true),
    nextsmsConfigEncrypted: text('nextsms_config_encrypted'),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [
    pgPolicy('admin_mfa_settings_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth'])`,
    }),
    pgPolicy('admin_mfa_settings_write_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','system_auth'])`,
    }),
  ]
);
