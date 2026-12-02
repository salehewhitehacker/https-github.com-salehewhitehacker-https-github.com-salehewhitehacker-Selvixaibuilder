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
import type { GeneratedFile } from '../shared/types/models.ts';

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
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','owner_bootstrap'])`,
    }),
  ]
);

export const userRoles = pgTable(
  'user_roles',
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
    pgPolicy('user_roles_select_policy', {
      for: 'select',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','owner_bootstrap'])`,
    }),
    pgPolicy('user_roles_insert_policy', {
      for: 'insert',
      to: 'public',
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','owner_bootstrap'])`,
    }),
    pgPolicy('user_roles_update_policy', {
      for: 'update',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','system_auth','owner_bootstrap'])`,
    }),
    pgPolicy('user_roles_delete_policy', {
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
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','owner_bootstrap'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','owner_bootstrap'])`,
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
    pgPolicy('admin_sessions_all_policy', {
      for: 'all',
      to: 'public',
      using: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','owner_bootstrap'])`,
      withCheck: sql`current_setting('app.current_role', true) = ANY (ARRAY['super_admin','admin','support','system_auth','owner_bootstrap'])`,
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
    isActive: boolean('is_active').notNull().default(true),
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
    fallbackModel: text('fallback_model').notNull().default('gemini-2.5-flash'),
    freeTierModel: text('free_tier_model').notNull().default('gemini-2.5-flash'),
    proTierModel: text('pro_tier_model').notNull().default('gemini-4-hydrogen'),
    architectModel: text('architect_model').notNull().default('gemini-2.5-flash'),
    coderModel: text('coder_model').notNull().default('deepseek/deepseek-chat-v3-0324'),
    debuggerModel: text('debugger_model').notNull().default('gemini-2.5-flash'),
    multiAgentEnabled: boolean('multi_agent_enabled').notNull().default(true),
    defaultWatermarkEnabled: boolean('default_watermark_enabled').notNull().default(true),
    apiKeyOverrideEncrypted: text('api_key_override_encrypted'),
    openrouterKeyEncrypted: text('openrouter_key_encrypted'),
    deepseekKeyEncrypted: text('deepseek_key_encrypted'),
    groqKeyEncrypted: text('groq_key_encrypted'),
    maxTokensPerRequest: integer('max_tokens_per_request').notNull().default(32000),
    dailyFreeCredits: integer('daily_free_credits').notNull().default(5),
    maintenanceMode: boolean('maintenance_mode').notNull().default(false),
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
    deployEngine: text('deploy_engine').notNull().default('selvix_cloud'), // selvix_cloud | vercel | netlify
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

export const userProjects = pgTable(
  'user_projects',
  {
    projectId: text('project_id').primaryKey(),
    ownerUid: text('owner_uid').notNull(),
    ownerEmail: text('owner_email').notNull().default(''),
    name: text('name').notNull(),
    subdomainSlug: text('subdomain_slug').notNull().default(''),
    filesCount: integer('files_count').notNull().default(0),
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
    azampayEnabled: boolean('azampay_enabled').notNull().default(true),
    azampayKeyEncrypted: text('azampay_key_encrypted'),
    selcomEnabled: boolean('selcom_enabled').notNull().default(true),
    selcomKeyEncrypted: text('selcom_key_encrypted'),
    flutterwaveEnabled: boolean('flutterwave_enabled').notNull().default(true),
    flutterwaveKeyEncrypted: text('flutterwave_key_encrypted'),
    stripeEnabled: boolean('stripe_enabled').notNull().default(true),
    stripeKeyEncrypted: text('stripe_key_encrypted'),
    paypalEnabled: boolean('paypal_enabled').notNull().default(true),
    paypalKeyEncrypted: text('paypal_key_encrypted'),
    whatsappMerchantPhone: text('whatsapp_merchant_phone').notNull().default('+255755000000'),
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

export const paymentTransactions = pgTable(
  'payment_transactions',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid').notNull(),
    userEmail: text('user_email').notNull(),
    market: text('market').notNull().default('local_tz'), // local_tz | international
    provider: text('provider').notNull(), // azampay | selcom | flutterwave | stripe | paypal | whatsapp
    currency: text('currency').notNull().default('TZS'), // TZS | KES | UGX | USD | EUR
    amount: integer('amount').notNull().default(0),
    planTier: text('plan_tier').notNull(),
    creditsAdded: integer('credits_added').notNull().default(0),
    phoneNumber: text('phone_number'),
    status: text('status').notNull().default('completed'), // pending | completed | failed
    reference: text('reference').notNull().unique(),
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
