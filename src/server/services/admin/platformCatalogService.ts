import { asc, eq } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import {
  aiSystemSettings,
  planConfigs,
  platformIntegrations,
  platformTemplates,
  publishedDeployments,
  userProjects,
  users,
} from '../../../db/schema.ts';
import { STARTER_TEMPLATES } from '../../../shared/templates/starterTemplates.ts';
import { buildCustomTemplateFiles } from '../../../shared/templates/templateResolver.ts';
import { isPaidNoWatermarkTier } from '../../../shared/watermark/selvixBadge.ts';
import type {
  AIConfigSummary,
  IntegrationConfigSummary,
  PlanConfigDTO,
  PlatformTemplateSummary,
  PublicPaymentMethodsDTO,
  WatermarkEntitlementDTO,
  WatermarkOverride,
} from '../../../shared/types/models.ts';
import { decryptSecret, maskApiKey } from './cryptoSecurity.ts';
import { getEffectiveDomainConfig } from '../deployment/domainManagementService.ts';
import {
  getAdminHostingSummary,
  getDeploymentInfrastructureStatus,
} from '../deployment/vpsInfrastructure.ts';
import { getEnvDomainDefaults } from '../../../shared/config/domainConfig.ts';
import type { DomainConfigDTO } from '../../../shared/types/models.ts';

export function buildDefaultPlanSeeds(publishDomain = getEnvDomainDefaults().publishDomain): PlanConfigDTO[] {
  return [
    {
      id: 'Free',
      name: 'Free',
      subtitle: `For exploring AI app creation on *.${publishDomain}`,
      monthlyPriceUsd: 0,
      defaultMonthlyCredits: 30,
      highlighted: false,
      features: [
        `Public projects & *.${publishDomain} preview link`,
        'Free Auto-Fix bug repairs (0 credits)',
        'Monaco code editor & live sandbox',
        'Clean cPanel HTML/PHP + Vite ZIP export',
        'Includes Built with Selvix AI viral badge',
      ],
      tiers: [{ credits: 30, monthlyUsd: 0 }],
    },
    {
      id: 'Pay-As-You-Go',
      name: 'Pay-As-You-Go',
      subtitle: 'Starter package from TZS 2,000 (~$1) — no monthly lock-in',
      monthlyPriceUsd: 1,
      defaultMonthlyCredits: 25,
      highlighted: false,
      features: [
        'Instant +25 AI credits from TZS 2,000',
        'M-Pesa, Mixx by Yas, Airtel Money & HaloPesa',
        'Free Auto-Fix & One-Click Undo rollback',
        `Instant *.${publishDomain} hosting + cPanel ZIP`,
      ],
      tiers: [
        { credits: 25, monthlyUsd: 1 },
        { credits: 75, monthlyUsd: 3 },
        { credits: 150, monthlyUsd: 6 },
      ],
    },
    {
      id: 'Pro',
      name: 'Pro',
      subtitle: 'For solo founders & shipping products fast',
      monthlyPriceUsd: 25,
      defaultMonthlyCredits: 100,
      highlighted: true,
      features: [
        'Everything in Free + 5 daily bonus credits',
        `Private projects & custom *.${publishDomain} subdomain`,
        'Remove Selvix AI watermark automatically',
        'Role-based sharing (Owner, Admin, Can edit)',
        'Priority Pro AI Coder (DeepSeek V3 / Gemini Pro)',
      ],
      tiers: [
        { credits: 100, monthlyUsd: 25 },
        { credits: 200, monthlyUsd: 50 },
        { credits: 400, monthlyUsd: 100 },
        { credits: 800, monthlyUsd: 200 },
        { credits: 1200, monthlyUsd: 290 },
        { credits: 2000, monthlyUsd: 450 },
        { credits: 5000, monthlyUsd: 990 },
      ],
    },
    {
      id: 'Business',
      name: 'Business',
      subtitle: 'For teams, agencies & scaling startups',
      monthlyPriceUsd: 50,
      defaultMonthlyCredits: 100,
      highlighted: false,
      features: [
        'Everything in Pro across unlimited seats',
        'Centralized workspace credit management',
        'Granular RBAC: Owner, Admin, Can edit, View',
        'Selvix Hosting custom domains & instant SSL readiness',
        'Zero Selvix watermark across all team apps',
      ],
      tiers: [
        { credits: 100, monthlyUsd: 50 },
        { credits: 200, monthlyUsd: 100 },
        { credits: 400, monthlyUsd: 200 },
        { credits: 800, monthlyUsd: 400 },
        { credits: 2000, monthlyUsd: 950 },
        { credits: 5000, monthlyUsd: 2100 },
        { credits: 10000, monthlyUsd: 3900 },
      ],
    },
    {
      id: 'White-Label',
      name: 'White-Label',
      subtitle: 'Full agency brand ownership with zero Selvix branding',
      monthlyPriceUsd: 99,
      defaultMonthlyCredits: 600,
      highlighted: false,
      features: [
        '100% White-Label sites & client exports',
        'Remove Selvix badge globally across all projects',
        'Custom client domains + cPanel PHP packages',
        'Priority Multi-Agent Architect + Coder + Auto-Debugger',
      ],
      tiers: [
        { credits: 600, monthlyUsd: 99 },
        { credits: 1500, monthlyUsd: 220 },
        { credits: 4000, monthlyUsd: 520 },
      ],
    },
    {
      id: 'Enterprise',
      name: 'Enterprise',
      subtitle: 'For large African & global organizations',
      monthlyPriceUsd: 0,
      defaultMonthlyCredits: 15000,
      highlighted: false,
      features: [
        'Dedicated AI inference capacity & rate limits',
        'Custom invoicing (USD, TZS, KES, UGX, ZAR)',
        'Private VPC & PostgreSQL cloud deployment',
        'Dedicated solutions architect & onboarding',
      ],
      tiers: [{ credits: 15000, monthlyUsd: 0 }],
    },
  ];
}

export const DEFAULT_PLAN_SEEDS: PlanConfigDTO[] = buildDefaultPlanSeeds();

const RETIRED_GEMINI_MODELS = new Set([
  'gemini-pro',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-3.5-flash',
  'gemini-4-flash',
]);

export function normalizeSupportedGeminiModel(
  model: string | null | undefined,
  fallback = 'gemini-4-hydrogen'
): string {
  const cleaned = (model ?? '').trim().replace(/^models\//, '');
  if (!cleaned) return fallback;
  if (RETIRED_GEMINI_MODELS.has(cleaned)) {
    return fallback;
  }
  return cleaned;
}

let catalogSeeded = false;

export async function ensurePlatformCatalogSeeded(): Promise<void> {
  if (catalogSeeded) return;
  await withRlsContext('system', 'system_auth', async (tx) => {
    // Only seed starter templates on initial empty database boot so admin deletions persist cleanly
    const existingPlans = await tx.select({ id: planConfigs.id }).from(planConfigs).limit(1);
    if (existingPlans.length === 0) {
      for (const tpl of STARTER_TEMPLATES) {
        await tx
          .insert(platformTemplates)
          .values({
            id: tpl.id,
            name: tpl.name,
            category: tpl.category,
            tagline: tpl.tagline,
            description: tpl.description,
            targetUseCase: tpl.targetUseCase,
            previewImage: tpl.previewImage ?? '',
            filesJson: tpl.files,
            isActive: true,
            updatedBy: 'system',
          })
          .onConflictDoNothing({ target: platformTemplates.id });
      }
    }

    for (const plan of DEFAULT_PLAN_SEEDS) {
      await tx
        .insert(planConfigs)
        .values({
          id: plan.id,
          name: plan.name,
          subtitle: plan.subtitle,
          monthlyPriceUsd: plan.monthlyPriceUsd,
          defaultMonthlyCredits: plan.defaultMonthlyCredits,
          featuresJson: plan.features,
          tiersJson: plan.tiers,
          highlighted: plan.highlighted,
          updatedBy: 'system',
        })
        .onConflictDoNothing({ target: planConfigs.id });
    }

    await tx
      .insert(aiSystemSettings)
      .values({
        id: 'default',
        activeModel: 'gemini-4-hydrogen',
        fallbackModel: 'gemini-4-hydrogen',
        freeTierModel: 'gemini-4-hydrogen',
        proTierModel: 'gemini-4-hydrogen',
        architectModel: 'gemini-4-hydrogen',
        coderModel: 'deepseek/deepseek-chat-v3-0324',
        debuggerModel: 'gemini-4-hydrogen',
        multiAgentEnabled: true,
        defaultWatermarkEnabled: true,
        apiKeyOverrideEncrypted: null,
        maxTokensPerRequest: 32000,
        dailyFreeCredits: 5,
        maintenanceMode: false,
        updatedBy: 'system',
      })
      .onConflictDoNothing({ target: aiSystemSettings.id });

    // Upgrade any existing DB row that still references retired Gemini models (e.g. gemini-2.5-flash)
    const aiRows = await tx
      .select()
      .from(aiSystemSettings)
      .where(eq(aiSystemSettings.id, 'default'));
    const aiRow = aiRows[0];
    if (aiRow) {
      const nextActive = normalizeSupportedGeminiModel(aiRow.activeModel);
      const nextFallback = normalizeSupportedGeminiModel(aiRow.fallbackModel);
      const nextFree = normalizeSupportedGeminiModel(aiRow.freeTierModel);
      const nextPro = normalizeSupportedGeminiModel(aiRow.proTierModel);
      const nextArch = normalizeSupportedGeminiModel(aiRow.architectModel);
      const nextDbg = normalizeSupportedGeminiModel(aiRow.debuggerModel);
      if (
        nextActive !== aiRow.activeModel ||
        nextFallback !== aiRow.fallbackModel ||
        nextFree !== aiRow.freeTierModel ||
        nextPro !== aiRow.proTierModel ||
        nextArch !== aiRow.architectModel ||
        nextDbg !== aiRow.debuggerModel
      ) {
        await tx
          .update(aiSystemSettings)
          .set({
            activeModel: nextActive,
            fallbackModel: nextFallback,
            freeTierModel: nextFree,
            proTierModel: nextPro,
            architectModel: nextArch,
            debuggerModel: nextDbg,
            updatedAt: new Date(),
          })
          .where(eq(aiSystemSettings.id, 'default'));
      }
    }

    const envDomains = getEnvDomainDefaults();
    await tx
      .insert(platformIntegrations)
      .values({
        id: 'default',
        azampayEnabled: true,
        selcomEnabled: true,
        flutterwaveEnabled: true,
        stripeEnabled: true,
        paypalEnabled: true,
        whatsappMerchantPhone: '+255755000000',
        supportEmail: envDomains.supportEmail,
        primaryDomain: envDomains.studioDomain,
        wildcardDomain: envDomains.publishDomain,
        updatedBy: 'system',
      })
      .onConflictDoNothing({ target: platformIntegrations.id });
  });
  catalogSeeded = true;
}

export async function restoreDefaultTemplates(
  actorUid: string,
  actorRole: string
): Promise<{ templates: PlatformTemplateSummary[]; restoredCount: number }> {
  await ensurePlatformCatalogSeeded();
  return withRlsContext(actorUid, actorRole, async (tx) => {
    let restoredCount = 0;
    for (const tpl of STARTER_TEMPLATES) {
      const inserted = await tx
        .insert(platformTemplates)
        .values({
          id: tpl.id,
          name: tpl.name,
          category: tpl.category,
          tagline: tpl.tagline,
          description: tpl.description,
          targetUseCase: tpl.targetUseCase,
          previewImage: tpl.previewImage ?? '',
          filesJson: tpl.files,
          isActive: true,
          updatedBy: actorUid,
          updatedAt: new Date(),
        })
        .onConflictDoNothing({ target: platformTemplates.id })
        .returning({ id: platformTemplates.id });
      if (inserted.length > 0) restoredCount += 1;
    }

    const rows = await tx.select().from(platformTemplates).orderBy(asc(platformTemplates.name));
    return {
      restoredCount,
      templates: rows.map((row) => ({
        id: row.id,
        name: row.name,
        category: row.category,
        tagline: row.tagline,
        description: row.description,
        targetUseCase: row.targetUseCase,
        previewImage: row.previewImage,
        filesCount: row.filesJson ? Object.keys(row.filesJson).length : 2,
        isActive: row.isActive,
        updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
      })),
    };
  });
}

export async function getPublicCatalog(): Promise<{
  templates: PlatformTemplateSummary[];
  plans: PlanConfigDTO[];
  domains: DomainConfigDTO;
}> {
  await ensurePlatformCatalogSeeded();
  const starterById = new Map(STARTER_TEMPLATES.map((t) => [t.id, t]));
  const domains = await getEffectiveDomainConfig();
  return withRlsContext('public', 'public', async (tx) => {
    const [tplRows, planRows] = await Promise.all([
      tx.select().from(platformTemplates).orderBy(asc(platformTemplates.name)),
      tx.select().from(planConfigs),
    ]);

    const templates: PlatformTemplateSummary[] = tplRows.map((row) => {
      const starter = starterById.get(row.id);
      const files =
        row.filesJson && Object.keys(row.filesJson).length > 0
          ? row.filesJson
          : starter?.files ??
            buildCustomTemplateFiles({
              name: row.name,
              category: row.category,
              tagline: row.tagline,
              description: row.description,
            });
      return {
        id: row.id,
        name: row.name,
        category: row.category,
        tagline: row.tagline,
        description: row.description,
        targetUseCase: row.targetUseCase,
        previewImage: row.previewImage,
        files,
        filesCount: Object.keys(files).length,
        isActive: row.isActive,
        updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
      };
    });

    const order = ['Free', 'Pay-As-You-Go', 'Pro', 'Business', 'White-Label', 'Enterprise'];
    const plans: PlanConfigDTO[] = planRows
      .map((row) => ({
        id: row.id,
        name: row.name,
        subtitle: row.subtitle,
        monthlyPriceUsd: row.monthlyPriceUsd,
        defaultMonthlyCredits: row.defaultMonthlyCredits,
        features: Array.isArray(row.featuresJson) ? row.featuresJson : [],
        tiers: Array.isArray(row.tiersJson) ? row.tiersJson : [],
        highlighted: row.highlighted,
        updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
      }))
      .sort((a, b) => {
        const ia = order.indexOf(a.id);
        const ib = order.indexOf(b.id);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });

    return { templates, plans, domains };
  });
}

export async function getSafeAIConfigSummary(
  actorUid: string,
  actorRole: string
): Promise<AIConfigSummary> {
  await ensurePlatformCatalogSeeded();
  return withRlsContext(actorUid, actorRole, async (tx) => {
    const rows = await tx
      .select()
      .from(aiSystemSettings)
      .where(eq(aiSystemSettings.id, 'default'));
    const row = rows[0];
    const envKey = process.env.GEMINI_API_KEY?.trim() ?? '';
    const overrideKey = row?.apiKeyOverrideEncrypted
      ? decryptSecret(row.apiKeyOverrideEncrypted) ?? ''
      : '';
    const effectiveKey = overrideKey || envKey;

    const openrouterKey =
      (row?.openrouterKeyEncrypted ? decryptSecret(row.openrouterKeyEncrypted) ?? '' : '') ||
      process.env.OPENROUTER_API_KEY?.trim() ||
      '';
    const deepseekKey =
      (row?.deepseekKeyEncrypted ? decryptSecret(row.deepseekKeyEncrypted) ?? '' : '') ||
      process.env.DEEPSEEK_API_KEY?.trim() ||
      '';
    const groqKey =
      (row?.groqKeyEncrypted ? decryptSecret(row.groqKeyEncrypted) ?? '' : '') ||
      process.env.GROQ_API_KEY?.trim() ||
      '';

    return {
      activeModel: normalizeSupportedGeminiModel(row?.activeModel),
      fallbackModel: normalizeSupportedGeminiModel(row?.fallbackModel),
      freeTierModel: normalizeSupportedGeminiModel(row?.freeTierModel),
      proTierModel: normalizeSupportedGeminiModel(row?.proTierModel),
      architectModel: normalizeSupportedGeminiModel(row?.architectModel),
      coderModel: row?.coderModel ?? 'deepseek/deepseek-chat-v3-0324',
      debuggerModel: normalizeSupportedGeminiModel(row?.debuggerModel),
      multiAgentEnabled: row?.multiAgentEnabled ?? true,
      defaultWatermarkEnabled: row?.defaultWatermarkEnabled ?? true,
      hasEnvKey: Boolean(envKey),
      hasOverrideKey: Boolean(overrideKey),
      keySource: overrideKey
        ? 'database_override'
        : envKey
        ? 'environment_secret'
        : 'unconfigured',
      maskedKey: maskApiKey(effectiveKey),
      hasOpenrouterKey: Boolean(openrouterKey),
      maskedOpenrouterKey: maskApiKey(openrouterKey),
      hasDeepseekKey: Boolean(deepseekKey),
      maskedDeepseekKey: maskApiKey(deepseekKey),
      hasGroqKey: Boolean(groqKey),
      maskedGroqKey: maskApiKey(groqKey),
      maxTokensPerRequest: row?.maxTokensPerRequest ?? 32000,
      dailyFreeCredits: row?.dailyFreeCredits ?? 5,
      maintenanceMode: row?.maintenanceMode ?? false,
      updatedBy: row?.updatedBy ?? null,
      updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
    };
  });
}

export async function getEffectiveGeminiRuntimeConfig(): Promise<{
  apiKey: string;
  openrouterApiKey: string;
  deepseekApiKey: string;
  groqApiKey: string;
  activeModel: string;
  fallbackModel: string;
  freeTierModel: string;
  proTierModel: string;
  architectModel: string;
  coderModel: string;
  debuggerModel: string;
  multiAgentEnabled: boolean;
  defaultWatermarkEnabled: boolean;
  maxTokensPerRequest: number;
  maintenanceMode: boolean;
}> {
  try {
    await ensurePlatformCatalogSeeded();
    const row = await withRlsContext('system', 'system_ai_runtime', async (tx) => {
      const rows = await tx
        .select()
        .from(aiSystemSettings)
        .where(eq(aiSystemSettings.id, 'default'));
      return rows[0];
    });
    const overrideKey = row?.apiKeyOverrideEncrypted
      ? decryptSecret(row.apiKeyOverrideEncrypted) ?? ''
      : '';
    const openrouterKey = row?.openrouterKeyEncrypted
      ? decryptSecret(row.openrouterKeyEncrypted) ?? ''
      : '';
    const deepseekKey = row?.deepseekKeyEncrypted
      ? decryptSecret(row.deepseekKeyEncrypted) ?? ''
      : '';
    const groqKey = row?.groqKeyEncrypted
      ? decryptSecret(row.groqKeyEncrypted) ?? ''
      : '';

    return {
      apiKey: overrideKey || process.env.GEMINI_API_KEY?.trim() || '',
      openrouterApiKey: openrouterKey || process.env.OPENROUTER_API_KEY?.trim() || '',
      deepseekApiKey: deepseekKey || process.env.DEEPSEEK_API_KEY?.trim() || '',
      groqApiKey: groqKey || process.env.GROQ_API_KEY?.trim() || '',
      activeModel: normalizeSupportedGeminiModel(row?.activeModel),
      fallbackModel: normalizeSupportedGeminiModel(row?.fallbackModel),
      freeTierModel: normalizeSupportedGeminiModel(row?.freeTierModel),
      proTierModel: normalizeSupportedGeminiModel(row?.proTierModel),
      architectModel: normalizeSupportedGeminiModel(row?.architectModel),
      coderModel: row?.coderModel ?? 'deepseek/deepseek-chat-v3-0324',
      debuggerModel: normalizeSupportedGeminiModel(row?.debuggerModel),
      multiAgentEnabled: row?.multiAgentEnabled ?? true,
      defaultWatermarkEnabled: row?.defaultWatermarkEnabled ?? true,
      maxTokensPerRequest: row?.maxTokensPerRequest ?? 32000,
      maintenanceMode: row?.maintenanceMode ?? false,
    };
  } catch {
    return {
      apiKey: process.env.GEMINI_API_KEY?.trim() || '',
      openrouterApiKey: process.env.OPENROUTER_API_KEY?.trim() || '',
      deepseekApiKey: process.env.DEEPSEEK_API_KEY?.trim() || '',
      groqApiKey: process.env.GROQ_API_KEY?.trim() || '',
      activeModel: 'gemini-4-hydrogen',
      fallbackModel: 'gemini-4-hydrogen',
      freeTierModel: 'gemini-4-hydrogen',
      proTierModel: 'gemini-4-hydrogen',
      architectModel: 'gemini-4-hydrogen',
      coderModel: 'deepseek/deepseek-chat-v3-0324',
      debuggerModel: 'gemini-4-hydrogen',
      multiAgentEnabled: true,
      defaultWatermarkEnabled: true,
      maxTokensPerRequest: 32000,
      maintenanceMode: false,
    };
  }
}

export async function getSafeIntegrationsSummary(
  actorUid: string,
  actorRole: string
): Promise<IntegrationConfigSummary> {
  await ensurePlatformCatalogSeeded();
  const [hosting, row] = await Promise.all([
    getAdminHostingSummary(),
    withRlsContext(actorUid, actorRole, async (tx) => {
      const rows = await tx
        .select()
        .from(platformIntegrations)
        .where(eq(platformIntegrations.id, 'default'));
      return rows[0];
    }),
  ]);

  const resolve = (encrypted: string | null | undefined, envVal: string | undefined) => {
    const dbVal = encrypted ? decryptSecret(encrypted) ?? '' : '';
    const envTrimmed = envVal?.trim() || '';
    const effective = dbVal || envTrimmed;
    const source: 'database' | 'env' | 'none' = dbVal
      ? 'database'
      : envTrimmed
      ? 'env'
      : 'none';
    return { effective, source };
  };

  const azam = resolve(row?.azampayKeyEncrypted, process.env.AZAMPAY_API_KEY);
  const selcom = resolve(row?.selcomKeyEncrypted, process.env.SELCOM_API_KEY);
  const flw = resolve(row?.flutterwaveKeyEncrypted, process.env.FLUTTERWAVE_SECRET_KEY);
  const stripe = resolve(row?.stripeKeyEncrypted, process.env.STRIPE_SECRET_KEY);
  const paypal = resolve(row?.paypalKeyEncrypted, process.env.PAYPAL_CLIENT_SECRET);
  const github = resolve(row?.githubOauthEncrypted, process.env.GITHUB_OAUTH_SECRET);
  const supabase = resolve(row?.supabaseOauthEncrypted, process.env.SUPABASE_OAUTH_SECRET);
  const cpanel = resolve(row?.cpanelTokenEncrypted, process.env.CPANEL_API_TOKEN);
  const resend = resolve(row?.resendKeyEncrypted, process.env.RESEND_API_KEY);

  return {
    azampayEnabled: row?.azampayEnabled ?? true,
    hasAzampayKey: Boolean(azam.effective),
    maskedAzampayKey: maskApiKey(azam.effective),
    selcomEnabled: row?.selcomEnabled ?? true,
    hasSelcomKey: Boolean(selcom.effective),
    maskedSelcomKey: maskApiKey(selcom.effective),
    flutterwaveEnabled: row?.flutterwaveEnabled ?? true,
    hasFlutterwaveKey: Boolean(flw.effective),
    maskedFlutterwaveKey: maskApiKey(flw.effective),
    stripeEnabled: row?.stripeEnabled ?? true,
    hasStripeKey: Boolean(stripe.effective),
    maskedStripeKey: maskApiKey(stripe.effective),
    paypalEnabled: row?.paypalEnabled ?? true,
    hasPaypalKey: Boolean(paypal.effective),
    maskedPaypalKey: maskApiKey(paypal.effective),
    whatsappMerchantPhone: row?.whatsappMerchantPhone ?? '+255755000000',
    vpsHostingEnabled: hosting.vpsHostingEnabled,
    vpsHost: hosting.vpsHost,
    vpsAgentUrl: hosting.vpsAgentUrl,
    hasVpsAgentSecret: hosting.hasVpsAgentSecret,
    maskedVpsAgentSecret: hosting.maskedVpsAgentSecret,
    vpsDockerImage: hosting.vpsDockerImage,
    hasCloudflareToken: hosting.hasCloudflareToken,
    maskedCloudflareToken: hosting.maskedCloudflareToken,
    cloudflareZoneId: hosting.cloudflareZoneId,
    hostingBaseDomain: hosting.hostingBaseDomain,
    hasGithubOauth: Boolean(github.effective),
    maskedGithubOauth: maskApiKey(github.effective),
    hasSupabaseOauth: Boolean(supabase.effective),
    maskedSupabaseOauth: maskApiKey(supabase.effective),
    cpanelHost: row?.cpanelHost?.trim() || process.env.CPANEL_HOST?.trim() || '',
    cpanelUsername: row?.cpanelUsername?.trim() || process.env.CPANEL_USERNAME?.trim() || '',
    hasCpanelToken: Boolean(cpanel.effective),
    maskedCpanelToken: maskApiKey(cpanel.effective),
    hasResendKey: Boolean(resend.effective),
    maskedResendKey: maskApiKey(resend.effective),
    supportEmail: row?.supportEmail ?? getEnvDomainDefaults().supportEmail,
    primaryDomain: row?.primaryDomain ?? getEnvDomainDefaults().studioDomain,
    wildcardDomain: hosting.hostingBaseDomain || row?.wildcardDomain || getEnvDomainDefaults().publishDomain,
    keySources: {
      azampay: azam.source,
      selcom: selcom.source,
      flutterwave: flw.source,
      stripe: stripe.source,
      paypal: paypal.source,
      vpsAgentSecret: hosting.keySources.vpsAgentSecret,
      cloudflareToken: hosting.keySources.cloudflareToken,
      github: github.source,
      supabase: supabase.source,
      cpanel: cpanel.source,
      resend: resend.source,
    },
    updatedBy: hosting.updatedAt && (!row?.updatedAt || new Date(hosting.updatedAt) > row.updatedAt)
      ? hosting.updatedBy
      : row?.updatedBy ?? null,
    updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : hosting.updatedAt,
  };
}

export async function getDecryptedIntegrationTokens(): Promise<{
  stripeKey: string;
  flutterwaveKey: string;
  resendKey: string;
}> {
  await ensurePlatformCatalogSeeded();
  return withRlsContext('system', 'system_auth', async (tx) => {
    const rows = await tx
      .select()
      .from(platformIntegrations)
      .where(eq(platformIntegrations.id, 'default'));
    const row = rows[0];
    return {
      stripeKey:
        (row?.stripeKeyEncrypted ? decryptSecret(row.stripeKeyEncrypted) ?? '' : '') ||
        process.env.STRIPE_SECRET_KEY?.trim() ||
        '',
      flutterwaveKey:
        (row?.flutterwaveKeyEncrypted ? decryptSecret(row.flutterwaveKeyEncrypted) ?? '' : '') ||
        process.env.FLUTTERWAVE_SECRET_KEY?.trim() ||
        '',
      resendKey:
        (row?.resendKeyEncrypted ? decryptSecret(row.resendKeyEncrypted) ?? '' : '') ||
        process.env.RESEND_API_KEY?.trim() ||
        '',
    };
  });
}

export async function getPublicPaymentMethods(): Promise<PublicPaymentMethodsDTO> {
  await ensurePlatformCatalogSeeded();
  const [infraStatus, row] = await Promise.all([
    getDeploymentInfrastructureStatus(),
    withRlsContext('public', 'public', async (tx) => {
      const rows = await tx
        .select()
        .from(platformIntegrations)
        .where(eq(platformIntegrations.id, 'default'));
      return rows[0];
    }),
  ]);

  return {
    azampayEnabled: row?.azampayEnabled ?? true,
    selcomEnabled: row?.selcomEnabled ?? true,
    flutterwaveEnabled: row?.flutterwaveEnabled ?? true,
    stripeEnabled: row?.stripeEnabled ?? true,
    paypalEnabled: row?.paypalEnabled ?? true,
    whatsappMerchantPhone: row?.whatsappMerchantPhone ?? '+255755000000',
    vpsProductionReady: infraStatus.vpsConfigured,
    hostingBaseDomain: infraStatus.hostingBaseDomain,
  };
}

function normalizeWatermarkOverride(raw?: string | null): WatermarkOverride {
  if (raw === 'force_on') return 'force_on';
  if (raw === 'force_off') return 'force_off';
  return 'auto';
}

export function resolveEffectiveWatermark(params: {
  globalEnabled: boolean;
  planTier?: string | null;
  userOverride?: string | null;
  projectOverride?: string | null;
  deploymentShowWatermark?: boolean | null;
}): boolean {
  const projMode = normalizeWatermarkOverride(params.projectOverride);
  const userMode = normalizeWatermarkOverride(params.userOverride);

  if (projMode === 'force_off') return false;
  if (projMode === 'force_on') return true;
  if (params.deploymentShowWatermark === false) return false;

  if (userMode === 'force_off') return false;
  if (userMode === 'force_on') return true;

  if (!params.globalEnabled) return false;
  return !isPaidNoWatermarkTier(params.planTier);
}

export async function getWatermarkEntitlements(
  ownerUid: string,
  projectId?: string
): Promise<WatermarkEntitlementDTO> {
  try {
    await ensurePlatformCatalogSeeded();
    return await withRlsContext(ownerUid || 'public', 'system_auth', async (tx) => {
      const [settingsRows, userRows, projectRows, depRows] = await Promise.all([
        tx.select().from(aiSystemSettings).where(eq(aiSystemSettings.id, 'default')),
        ownerUid ? tx.select().from(users).where(eq(users.uid, ownerUid)) : Promise.resolve([]),
        projectId
          ? tx.select().from(userProjects).where(eq(userProjects.projectId, projectId))
          : Promise.resolve([]),
        projectId
          ? tx
              .select({ showWatermark: publishedDeployments.showWatermark })
              .from(publishedDeployments)
              .where(eq(publishedDeployments.projectId, projectId))
          : Promise.resolve([]),
      ]);

      const globalWatermarkEnabled = settingsRows[0]?.defaultWatermarkEnabled ?? true;
      const u = userRows[0];
      const p = projectRows[0];
      const dep = depRows[0];

      const planTier = u?.planTier ?? 'Free';
      const userWatermarkOverride = normalizeWatermarkOverride(u?.watermarkOverride);
      const projectWatermarkOverride = normalizeWatermarkOverride(p?.watermarkOverride);

      const showWatermark = resolveEffectiveWatermark({
        globalEnabled: globalWatermarkEnabled,
        planTier,
        userOverride: userWatermarkOverride,
        projectOverride: projectWatermarkOverride,
        deploymentShowWatermark: dep?.showWatermark ?? null,
      });

      return {
        planTier,
        creditsBalance: u?.creditsBalance ?? 30,
        userWatermarkOverride,
        projectWatermarkOverride,
        globalWatermarkEnabled,
        showWatermark,
        canRemoveByPlan: isPaidNoWatermarkTier(planTier),
        requiresPlanUsd: 25,
      };
    });
  } catch {
    return {
      planTier: 'Free',
      creditsBalance: 30,
      userWatermarkOverride: 'auto',
      projectWatermarkOverride: 'auto',
      globalWatermarkEnabled: true,
      showWatermark: true,
      canRemoveByPlan: false,
      requiresPlanUsd: 25,
    };
  }
}

export async function shouldShowWatermarkForUser(
  ownerUid: string,
  projectId?: string
): Promise<boolean> {
  const ent = await getWatermarkEntitlements(ownerUid, projectId);
  return ent.showWatermark;
}

export async function syncUserProjectsMetadata(params: {
  ownerUid: string;
  ownerEmail?: string;
  projects: Array<{
    id: string;
    name: string;
    subdomainSlug?: string;
    filesCount?: number;
  }>;
}): Promise<void> {
  const ownerUid = params.ownerUid.trim().slice(0, 120);
  if (!ownerUid || !Array.isArray(params.projects) || params.projects.length === 0) return;
  const ownerEmail = (params.ownerEmail || '').trim().toLowerCase().slice(0, 180);

  await withRlsContext(ownerUid, 'system_auth', async (tx) => {
    for (const proj of params.projects.slice(0, 60)) {
      const projectId = typeof proj.id === 'string' ? proj.id.trim().slice(0, 120) : '';
      const name = typeof proj.name === 'string' && proj.name.trim() ? proj.name.trim().slice(0, 120) : 'Untitled App';
      const subdomainSlug =
        typeof proj.subdomainSlug === 'string' ? proj.subdomainSlug.trim().slice(0, 100) : '';
      const filesCount =
        typeof proj.filesCount === 'number' && Number.isFinite(proj.filesCount)
          ? Math.max(0, Math.round(proj.filesCount))
          : 0;
      if (!projectId) continue;

      await tx
        .insert(userProjects)
        .values({
          projectId,
          ownerUid,
          ownerEmail,
          name,
          subdomainSlug,
          filesCount,
          watermarkOverride: 'auto',
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: userProjects.projectId,
          set: {
            ownerUid,
            ...(ownerEmail ? { ownerEmail } : {}),
            name,
            subdomainSlug,
            filesCount,
            updatedAt: new Date(),
          },
        });
    }
  });
}
