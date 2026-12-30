import { and, asc, desc, eq } from 'drizzle-orm';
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
import {
  isPaidNoWatermarkTier,
  sanitizeWatermarkTargetUrl,
} from '../../../shared/watermark/selvixBadge.ts';
import type {
  AIConfigSummary,
  AvailablePaymentGatewayDTO,
  ConversationMessage,
  CustomerStoryDTO,
  DomainConfigDTO,
  GatewayCapabilityConfig,
  GeneratedFile,
  IntegrationConfigSummary,
  LandingMarqueeConfigDTO,
  LandingStackConfigDTO,
  LegalDocumentsBundleDTO,
  LinkAccessPermission,
  PaymentGatewayId,
  PlanConfigDTO,
  PlatformTemplateSummary,
  Project,
  ProjectVersion,
  ProjectVisibility,
  PromptAttachment,
  PublicPaymentMethodsDTO,
  SolutionPageDTO,
  WatermarkEntitlementDTO,
  WatermarkOverride,
} from '../../../shared/types/models.ts';
import { decryptSecret, maskApiKey } from './cryptoSecurity.ts';
import { summarizeStoredOAuthPair } from './oauthConfigHelper.ts';
import { getPublicCustomerStories } from './customerStoriesService.ts';
import { getPublicLandingMarquee } from './landingMarqueeService.ts';
import { getPublicLandingStack } from './landingStackService.ts';
import { getPublicLegalDocuments } from './legalDocumentsService.ts';
import { getPublicSolutionsPages } from './solutionsService.ts';
import { getEffectiveDomainConfig } from '../deployment/domainManagementService.ts';
import {
  getAdminHostingSummary,
  getDeploymentInfrastructureStatus,
} from '../deployment/vpsInfrastructure.ts';
import { getEnvDomainDefaults } from '../../../shared/config/domainConfig.ts';
import {
  COUNTRY_MOBILE_NETWORKS,
  DEFAULT_GATEWAY_RULES,
  GATEWAY_METADATA,
  SUPPORTED_PAYMENT_COUNTRIES,
  gatewaySupportsCountry,
  normalizeCountryCode,
  parseSupportedCountriesList,
  resolveCountryOption,
} from '../../../shared/config/paymentConfig.ts';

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
        'Universal Web Bundle (.zip) + Vite/React export',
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
        'Mobile Money & Card options by your country',
        'Free Auto-Fix & One-Click Undo rollback',
        `Instant *.${publishDomain} hosting + Universal ZIP`,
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
        'Custom client domains + Universal portable web ZIP',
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

export function normalizeGatewayRules(
  rawRules: Record<string, unknown> | null | undefined,
  row?: {
    palmpesaEnabled?: boolean;
    azampayEnabled?: boolean;
    selcomEnabled?: boolean;
    flutterwaveEnabled?: boolean;
    stripeEnabled?: boolean;
    paypalEnabled?: boolean;
  } | null
): Record<PaymentGatewayId, GatewayCapabilityConfig> {
  const ids: PaymentGatewayId[] = ['palmpesa', 'azampay', 'selcom', 'flutterwave', 'stripe', 'paypal'];
  const out = {} as Record<PaymentGatewayId, GatewayCapabilityConfig>;

  for (const id of ids) {
    const def = DEFAULT_GATEWAY_RULES[id];
    const entry =
      rawRules && typeof rawRules[id] === 'object' && rawRules[id] !== null
        ? (rawRules[id] as Record<string, unknown>)
        : {};
    const rowEnabled =
      id === 'palmpesa'
        ? Boolean(row?.palmpesaEnabled)
        : id === 'azampay'
        ? Boolean(row?.azampayEnabled)
        : id === 'selcom'
        ? Boolean(row?.selcomEnabled)
        : id === 'flutterwave'
        ? Boolean(row?.flutterwaveEnabled)
        : id === 'stripe'
        ? Boolean(row?.stripeEnabled)
        : Boolean(row?.paypalEnabled);

    out[id] = {
      enabled: rowEnabled,
      supportedCountries: parseSupportedCountriesList(
        entry.supportedCountries,
        def.supportedCountries
      ),
      supportsMobileMoney:
        typeof entry.supportsMobileMoney === 'boolean'
          ? entry.supportsMobileMoney
          : def.supportsMobileMoney,
      supportsCard:
        typeof entry.supportsCard === 'boolean' ? entry.supportsCard : def.supportsCard,
    };
  }
  return out;
}

let catalogSeeded = false;

export async function ensurePlatformCatalogSeeded(): Promise<void> {
  if (catalogSeeded) return;
  await withRlsContext('system', 'system_auth', async (tx) => {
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
        request10Migrated: true,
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
    const hasPalmPesaEnvToken = Boolean(process.env.PALMPESA_API_TOKEN?.trim());
    const initialGatewayRules = {
      ...DEFAULT_GATEWAY_RULES,
      palmpesa: {
        ...DEFAULT_GATEWAY_RULES.palmpesa,
        enabled: hasPalmPesaEnvToken,
        supportedCountries: ['TZ'],
      },
    };
    await tx
      .insert(platformIntegrations)
      .values({
        id: 'default',
        palmpesaEnabled: hasPalmPesaEnvToken,
        azampayEnabled: false,
        selcomEnabled: false,
        flutterwaveEnabled: false,
        stripeEnabled: false,
        paypalEnabled: false,
        whatsappMerchantPhone: '+255755000000',
        whatsappEnabled: false,
        paymentGatewayRulesJson: initialGatewayRules,
        supportEmail: envDomains.supportEmail,
        primaryDomain: envDomains.studioDomain,
        wildcardDomain: envDomains.publishDomain,
        updatedBy: 'system',
      })
      .onConflictDoNothing({ target: platformIntegrations.id });

    // One-time migration for Request 10: disable all starter templates & unconfigured gateway defaults once
    if (aiRow && !aiRow.request10Migrated) {
      await tx.update(platformTemplates).set({ isActive: false });
      await tx.update(users).set({ templatesEnabled: false });

      const existingPlanRows = await tx.select().from(planConfigs);
      for (const pRow of existingPlanRows) {
        const cleanedFeatures = Array.isArray(pRow.featuresJson)
          ? pRow.featuresJson.map((f) =>
              f
                .replace('Clean cPanel HTML/PHP + Vite ZIP export', 'Universal Web Bundle (.zip) + Vite/React export')
                .replace('cPanel PHP packages', 'Universal portable web ZIP')
                .replace('cPanel ZIP', 'Universal ZIP')
                .replace('M-Pesa, Mixx by Yas, Airtel Money & HaloPesa', 'Mobile Money & Card options by your country')
            )
          : [];
        await tx
          .update(planConfigs)
          .set({ featuresJson: cleanedFeatures, updatedAt: new Date() })
          .where(eq(planConfigs.id, pRow.id));
      }

      const intRows = await tx
        .select()
        .from(platformIntegrations)
        .where(eq(platformIntegrations.id, 'default'));
      const intRow = intRows[0];
      if (intRow) {
        const hasKey = (enc?: string | null, env?: string) =>
          Boolean((enc ? decryptSecret(enc) : '') || env?.trim());
        await tx
          .update(platformIntegrations)
          .set({
            azampayEnabled: hasKey(intRow.azampayKeyEncrypted, process.env.AZAMPAY_API_KEY)
              ? intRow.azampayEnabled
              : false,
            selcomEnabled: hasKey(intRow.selcomKeyEncrypted, process.env.SELCOM_API_KEY)
              ? intRow.selcomEnabled
              : false,
            flutterwaveEnabled: hasKey(intRow.flutterwaveKeyEncrypted, process.env.FLUTTERWAVE_SECRET_KEY)
              ? intRow.flutterwaveEnabled
              : false,
            stripeEnabled: hasKey(intRow.stripeKeyEncrypted, process.env.STRIPE_SECRET_KEY)
              ? intRow.stripeEnabled
              : false,
            paypalEnabled: hasKey(intRow.paypalKeyEncrypted, process.env.PAYPAL_CLIENT_SECRET)
              ? intRow.paypalEnabled
              : false,
            paymentGatewayRulesJson: intRow.paymentGatewayRulesJson ?? DEFAULT_GATEWAY_RULES,
            updatedAt: new Date(),
          })
          .where(eq(platformIntegrations.id, 'default'));
      }

      await tx
        .update(aiSystemSettings)
        .set({ request10Migrated: true, updatedAt: new Date() })
        .where(eq(aiSystemSettings.id, 'default'));
    }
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
          isActive: false,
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

interface PublicCatalogPayload {
  templates: PlatformTemplateSummary[];
  templatesEnabledForUser: boolean;
  plans: PlanConfigDTO[];
  domains: DomainConfigDTO;
  legalDocuments: LegalDocumentsBundleDTO;
  customerStories: CustomerStoryDTO[];
  solutionsPages: SolutionPageDTO[];
  landingMarquee: LandingMarqueeConfigDTO;
  landingStack: LandingStackConfigDTO;
}

const PUBLIC_CATALOG_CACHE_TTL_MS = 30_000;
const GEMINI_RUNTIME_CACHE_TTL_MS = 30_000;
let anonymousCatalogCache: { expiresAt: number; payload: PublicCatalogPayload } | null = null;
let geminiRuntimeCache: {
  expiresAt: number;
  value: {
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
    watermarkTargetUrl: string | null;
    maxTokensPerRequest: number;
    maintenanceMode: boolean;
  };
} | null = null;

export function invalidatePublicCatalogCache(): void {
  anonymousCatalogCache = null;
  geminiRuntimeCache = null;
}

export async function getPublicCatalog(ownerUid?: string): Promise<PublicCatalogPayload> {
  if (!ownerUid && anonymousCatalogCache && anonymousCatalogCache.expiresAt > Date.now()) {
    return anonymousCatalogCache.payload;
  }

  await ensurePlatformCatalogSeeded();
  const starterById = new Map(STARTER_TEMPLATES.map((t) => [t.id, t]));
  const [domains, legalDocs, stories, solutions, landingMarquee, landingStack] = await Promise.all([
    getEffectiveDomainConfig(),
    getPublicLegalDocuments(),
    getPublicCustomerStories(),
    getPublicSolutionsPages(),
    getPublicLandingMarquee(),
    getPublicLandingStack(),
  ]);
  const payload = await withRlsContext(
    ownerUid || 'public',
    ownerUid ? 'system_auth' : 'public',
    async (tx) => {
      const tplRows = await tx.select().from(platformTemplates).orderBy(asc(platformTemplates.name));
      const planRows = await tx.select().from(planConfigs);
      const userRows = ownerUid
        ? await tx
            .select({ templatesEnabled: users.templatesEnabled })
            .from(users)
            .where(eq(users.uid, ownerUid))
            .limit(1)
        : [];

      const templatesEnabledForUser = Boolean(userRows[0]?.templatesEnabled);
      const activeRows = tplRows.filter((row) => row.isActive === true);

      // Only expose templates if templates are enabled for that registered user AND marked active by Admin
      const visibleRows = templatesEnabledForUser ? activeRows : [];

      const templates: PlatformTemplateSummary[] = visibleRows.map((row) => {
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

      const watermarkTargetUrl = await getEffectiveWatermarkTargetUrl(domains.studioUrl);

      return {
        templates,
        templatesEnabledForUser,
        plans,
        domains,
        watermarkTargetUrl,
        legalDocuments: legalDocs,
        customerStories: stories,
        solutionsPages: solutions,
        landingMarquee,
        landingStack,
      };
    }
  );

  if (!ownerUid) {
    anonymousCatalogCache = {
      expiresAt: Date.now() + PUBLIC_CATALOG_CACHE_TTL_MS,
      payload,
    };
  }

  return payload;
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
      watermarkTargetUrl: row?.watermarkTargetUrl ?? null,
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
  watermarkTargetUrl: string | null;
  maxTokensPerRequest: number;
  maintenanceMode: boolean;
}> {
  if (geminiRuntimeCache && geminiRuntimeCache.expiresAt > Date.now()) {
    return geminiRuntimeCache.value;
  }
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

    const value = {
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
      watermarkTargetUrl: row?.watermarkTargetUrl ?? null,
      maxTokensPerRequest: row?.maxTokensPerRequest ?? 32000,
      maintenanceMode: row?.maintenanceMode ?? false,
    };
    geminiRuntimeCache = { expiresAt: Date.now() + GEMINI_RUNTIME_CACHE_TTL_MS, value };
    return value;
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
      watermarkTargetUrl: null,
      maxTokensPerRequest: 32000,
      maintenanceMode: false,
    };
  }
}

export async function getEffectiveWatermarkTargetUrl(
  fallbackStudioUrl?: string
): Promise<string> {
  const fallback = fallbackStudioUrl || getEnvDomainDefaults().studioUrl;
  try {
    const rows = await withRlsContext('system', 'system_ai_runtime', async (tx) => {
      return tx
        .select({ watermarkTargetUrl: aiSystemSettings.watermarkTargetUrl })
        .from(aiSystemSettings)
        .where(eq(aiSystemSettings.id, 'default'))
        .limit(1);
    });
    return sanitizeWatermarkTargetUrl(rows[0]?.watermarkTargetUrl, fallback);
  } catch {
    return fallback;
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
    const unreadable = Boolean(encrypted && !dbVal);
    return { effective, source, unreadable };
  };

  const palmpesa = resolve(row?.palmpesaKeyEncrypted, process.env.PALMPESA_API_TOKEN);
  const palmpesaSigning = resolve(
    row?.palmpesaSigningSecretEncrypted,
    process.env.PALMPESA_SIGNING_SECRET
  );
  const azam = resolve(row?.azampayKeyEncrypted, process.env.AZAMPAY_API_KEY);
  const selcom = resolve(row?.selcomKeyEncrypted, process.env.SELCOM_API_KEY);
  const flw = resolve(row?.flutterwaveKeyEncrypted, process.env.FLUTTERWAVE_SECRET_KEY);
  const stripe = resolve(row?.stripeKeyEncrypted, process.env.STRIPE_SECRET_KEY);
  const paypal = resolve(row?.paypalKeyEncrypted, process.env.PAYPAL_CLIENT_SECRET);
  const githubOauth = summarizeStoredOAuthPair(
    row?.githubOauthEncrypted,
    process.env.GITHUB_CLIENT_ID,
    process.env.GITHUB_OAUTH_SECRET,
    'github'
  );
  const googleOauth = summarizeStoredOAuthPair(
    row?.netlifyTokenEncrypted,
    process.env.GOOGLE_OAUTH_CLIENT_ID ||
      process.env.GOOGLE_CLIENT_ID ||
      process.env.VITE_GOOGLE_OAUTH_CLIENT_ID ||
      process.env.VITE_GOOGLE_CLIENT_ID,
    process.env.GOOGLE_OAUTH_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET,
    'google'
  );
  const supabase = resolve(row?.supabaseOauthEncrypted, process.env.SUPABASE_OAUTH_SECRET);
  const cpanel = resolve(row?.cpanelTokenEncrypted, process.env.CPANEL_API_TOKEN);
  const resend = resolve(row?.resendKeyEncrypted, process.env.RESEND_API_KEY);

  const gatewayRules = normalizeGatewayRules(row?.paymentGatewayRulesJson ?? null, row);

  return {
    palmpesaEnabled: row?.palmpesaEnabled ?? false,
    hasPalmpesaKey: Boolean(palmpesa.effective),
    maskedPalmpesaKey: maskApiKey(palmpesa.effective),
    hasPalmpesaSigningSecret: Boolean(palmpesaSigning.effective),
    maskedPalmpesaSigningSecret: maskApiKey(palmpesaSigning.effective),
    azampayEnabled: row?.azampayEnabled ?? false,
    hasAzampayKey: Boolean(azam.effective),
    maskedAzampayKey: maskApiKey(azam.effective),
    selcomEnabled: row?.selcomEnabled ?? false,
    hasSelcomKey: Boolean(selcom.effective),
    maskedSelcomKey: maskApiKey(selcom.effective),
    flutterwaveEnabled: row?.flutterwaveEnabled ?? false,
    hasFlutterwaveKey: Boolean(flw.effective),
    maskedFlutterwaveKey: maskApiKey(flw.effective),
    stripeEnabled: row?.stripeEnabled ?? false,
    hasStripeKey: Boolean(stripe.effective),
    maskedStripeKey: maskApiKey(stripe.effective),
    paypalEnabled: row?.paypalEnabled ?? false,
    hasPaypalKey: Boolean(paypal.effective),
    maskedPaypalKey: maskApiKey(paypal.effective),
    whatsappMerchantPhone: row?.whatsappMerchantPhone ?? '+255755000000',
    whatsappEnabled: row?.whatsappEnabled ?? false,
    gatewayRules,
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
    hasGithubOauth: githubOauth.configured,
    maskedGithubOauth: githubOauth.maskedDisplay,
    githubClientId: githubOauth.clientId,
    hasGoogleOauth: googleOauth.configured,
    maskedGoogleOauth: googleOauth.maskedDisplay,
    googleClientId: googleOauth.clientId,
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
      palmpesa: palmpesa.source,
      palmpesaSigningSecret: palmpesaSigning.source,
      azampay: azam.source,
      selcom: selcom.source,
      flutterwave: flw.source,
      stripe: stripe.source,
      paypal: paypal.source,
      vpsAgentSecret: hosting.keySources.vpsAgentSecret,
      cloudflareToken: hosting.keySources.cloudflareToken,
      github: githubOauth.source,
      google: googleOauth.source,
      supabase: supabase.source,
      cpanel: cpanel.source,
      resend: resend.source,
    },
    unreadableKeys: {
      palmpesa: palmpesa.unreadable,
      palmpesaSigningSecret: palmpesaSigning.unreadable,
      azampay: azam.unreadable,
      selcom: selcom.unreadable,
      flutterwave: flw.unreadable,
      stripe: stripe.unreadable,
      paypal: paypal.unreadable,
      supabase: supabase.unreadable,
      cpanel: cpanel.unreadable,
      resend: resend.unreadable,
      google: Boolean(row?.netlifyTokenEncrypted && !googleOauth.configured),
      github: Boolean(row?.githubOauthEncrypted && !githubOauth.configured),
    },
    updatedBy: hosting.updatedAt && (!row?.updatedAt || new Date(hosting.updatedAt) > row.updatedAt)
      ? hosting.updatedBy
      : row?.updatedBy ?? null,
    updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : hosting.updatedAt,
  };
}

export async function getDecryptedIntegrationTokens(): Promise<{
  palmpesaKey: string;
  palmpesaSigningSecret: string;
  azampayKey: string;
  selcomKey: string;
  flutterwaveKey: string;
  stripeKey: string;
  paypalKey: string;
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
      palmpesaKey:
        (row?.palmpesaKeyEncrypted ? decryptSecret(row.palmpesaKeyEncrypted) ?? '' : '') ||
        process.env.PALMPESA_API_TOKEN?.trim() ||
        '',
      palmpesaSigningSecret:
        (row?.palmpesaSigningSecretEncrypted
          ? decryptSecret(row.palmpesaSigningSecretEncrypted) ?? ''
          : '') ||
        process.env.PALMPESA_SIGNING_SECRET?.trim() ||
        '',
      azampayKey:
        (row?.azampayKeyEncrypted ? decryptSecret(row.azampayKeyEncrypted) ?? '' : '') ||
        process.env.AZAMPAY_API_KEY?.trim() ||
        '',
      selcomKey:
        (row?.selcomKeyEncrypted ? decryptSecret(row.selcomKeyEncrypted) ?? '' : '') ||
        process.env.SELCOM_API_KEY?.trim() ||
        '',
      flutterwaveKey:
        (row?.flutterwaveKeyEncrypted ? decryptSecret(row.flutterwaveKeyEncrypted) ?? '' : '') ||
        process.env.FLUTTERWAVE_SECRET_KEY?.trim() ||
        '',
      stripeKey:
        (row?.stripeKeyEncrypted ? decryptSecret(row.stripeKeyEncrypted) ?? '' : '') ||
        process.env.STRIPE_SECRET_KEY?.trim() ||
        '',
      paypalKey:
        (row?.paypalKeyEncrypted ? decryptSecret(row.paypalKeyEncrypted) ?? '' : '') ||
        process.env.PAYPAL_CLIENT_SECRET?.trim() ||
        '',
      resendKey:
        (row?.resendKeyEncrypted ? decryptSecret(row.resendKeyEncrypted) ?? '' : '') ||
        process.env.RESEND_API_KEY?.trim() ||
        '',
    };
  });
}

export async function getPublicPaymentMethods(params?: {
  countryCode?: string;
  detectedCountryCode?: string;
  detectionSource?: PublicPaymentMethodsDTO['detectionSource'];
}): Promise<PublicPaymentMethodsDTO> {
  await ensurePlatformCatalogSeeded();
  const [infraStatus, row, tokens] = await Promise.all([
    getDeploymentInfrastructureStatus(),
    withRlsContext('public', 'public', async (tx) => {
      const rows = await tx
        .select()
        .from(platformIntegrations)
        .where(eq(platformIntegrations.id, 'default'));
      return rows[0];
    }),
    getDecryptedIntegrationTokens(),
  ]);

  const detectedCountryCode = normalizeCountryCode(params?.detectedCountryCode || 'TZ');
  const selectedCountryCode = normalizeCountryCode(params?.countryCode || detectedCountryCode);
  const selectedCountry = resolveCountryOption(selectedCountryCode);

  const rules = normalizeGatewayRules(row?.paymentGatewayRulesJson ?? null, row);

  const keyPresent: Record<PaymentGatewayId, boolean> = {
    palmpesa: Boolean(tokens.palmpesaKey),
    azampay: Boolean(tokens.azampayKey),
    selcom: Boolean(tokens.selcomKey),
    flutterwave: Boolean(tokens.flutterwaveKey),
    stripe: Boolean(tokens.stripeKey),
    paypal: Boolean(tokens.paypalKey),
  };

  const countryMobileNetworks = COUNTRY_MOBILE_NETWORKS[selectedCountryCode] ?? [];
  const orderedIds: PaymentGatewayId[] = ['palmpesa', 'azampay', 'selcom', 'flutterwave', 'stripe', 'paypal'];

  const availableGateways: AvailablePaymentGatewayDTO[] = [];
  for (const id of orderedIds) {
    const cfg = rules[id];
    const hasKey = keyPresent[id];
    const isEnabled = cfg.enabled && hasKey;
    if (!isEnabled) continue;
    if (!gatewaySupportsCountry(cfg.supportedCountries, selectedCountryCode)) continue;

    const canMobile = cfg.supportsMobileMoney && countryMobileNetworks.length > 0;
    const canCard = cfg.supportsCard;
    if (!canMobile && !canCard) continue;

    availableGateways.push({
      id,
      label: GATEWAY_METADATA[id].label,
      description: GATEWAY_METADATA[id].description,
      supportsMobileMoney: canMobile,
      supportsCard: canCard,
      supportedCountries: cfg.supportedCountries,
      mobileNetworks: canMobile ? countryMobileNetworks : [],
    });
  }

  const hasMobileMoney = availableGateways.some((g) => g.supportsMobileMoney);
  const hasCardPayment = availableGateways.some((g) => g.supportsCard);
  const whatsappPhone = (row?.whatsappMerchantPhone ?? '').trim();
  const whatsappAvailable =
    Boolean(row?.whatsappEnabled) && whatsappPhone.replace(/[^\d]/g, '').length >= 9;

  const countries = SUPPORTED_PAYMENT_COUNTRIES.some((c) => c.code === selectedCountry.code)
    ? SUPPORTED_PAYMENT_COUNTRIES
    : [selectedCountry, ...SUPPORTED_PAYMENT_COUNTRIES];

  return {
    detectedCountryCode,
    selectedCountryCode,
    detectionSource: params?.detectionSource ?? 'fallback',
    selectedCountry,
    countries,
    availableGateways,
    mobileMoneyNetworks: hasMobileMoney ? countryMobileNetworks : [],
    hasMobileMoney,
    hasCardPayment,
    hasAutomatedGateway: availableGateways.length > 0,
    whatsappAvailable,
    whatsappMerchantPhone: whatsappAvailable ? whatsappPhone : '',
    palmpesaEnabled: availableGateways.some((g) => g.id === 'palmpesa'),
    azampayEnabled: availableGateways.some((g) => g.id === 'azampay'),
    selcomEnabled: availableGateways.some((g) => g.id === 'selcom'),
    flutterwaveEnabled: availableGateways.some((g) => g.id === 'flutterwave'),
    stripeEnabled: availableGateways.some((g) => g.id === 'stripe'),
    paypalEnabled: availableGateways.some((g) => g.id === 'paypal'),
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
      const settingsRows = await tx.select().from(aiSystemSettings).where(eq(aiSystemSettings.id, 'default'));
      const userRows = ownerUid ? await tx.select().from(users).where(eq(users.uid, ownerUid)) : [];
      const projectRows = projectId
        ? await tx.select().from(userProjects).where(eq(userProjects.projectId, projectId))
        : [];
      const depRows = projectId
        ? await tx
            .select({ showWatermark: publishedDeployments.showWatermark })
            .from(publishedDeployments)
            .where(eq(publishedDeployments.projectId, projectId))
        : [];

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
        templatesEnabled: Boolean(u?.templatesEnabled),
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
      templatesEnabled: false,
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

const VALID_FILE_LANGUAGES = new Set<GeneratedFile['language']>([
  'typescript',
  'tsx',
  'css',
  'html',
  'json',
  'markdown',
  'javascript',
]);

function sanitizeProjectFilesForDb(raw: unknown): Record<string, GeneratedFile> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 120);
  const out: Record<string, GeneratedFile> = {};
  const now = new Date().toISOString();
  for (const [key, val] of entries) {
    if (!key || key.length > 220 || !val || typeof val !== 'object') continue;
    const f = val as Record<string, unknown>;
    if (typeof f.content !== 'string') continue;
    const safePath = typeof f.path === 'string' && f.path.trim() ? f.path.trim().slice(0, 220) : key;
    const lang =
      typeof f.language === 'string' &&
      VALID_FILE_LANGUAGES.has(f.language as GeneratedFile['language'])
        ? (f.language as GeneratedFile['language'])
        : 'tsx';
    out[safePath] = {
      path: safePath,
      content: f.content.slice(0, 400_000),
      language: lang,
      updatedAt: typeof f.updatedAt === 'string' ? f.updatedAt : now,
    };
  }
  return out;
}

function sanitizeAttachmentsForDb(raw: unknown): PromptAttachment[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const cleaned: PromptAttachment[] = [];
  for (const item of raw.slice(0, 10)) {
    if (!item || typeof item !== 'object') continue;
    const a = item as Record<string, unknown>;
    const id = typeof a.id === 'string' ? a.id.slice(0, 120) : '';
    const name = typeof a.name === 'string' ? a.name.slice(0, 200) : 'attachment';
    if (!id) continue;
    const assetUrl =
      typeof a.assetUrl === 'string' && a.assetUrl.length <= 4096 ? a.assetUrl : undefined;
    const rawPreview = typeof a.previewUrl === 'string' ? a.previewUrl : undefined;
    const previewUrl =
      assetUrl ||
      (rawPreview && (!rawPreview.startsWith('data:') || rawPreview.length <= 24_000)
        ? rawPreview
        : undefined);
    cleaned.push({
      id,
      name,
      category:
        a.category === 'image' ||
        a.category === 'screenshot' ||
        a.category === 'document' ||
        a.category === 'code'
          ? a.category
          : 'document',
      mimeType: typeof a.mimeType === 'string' ? a.mimeType.slice(0, 120) : 'application/octet-stream',
      sizeBytes: typeof a.sizeBytes === 'number' && Number.isFinite(a.sizeBytes) ? a.sizeBytes : 0,
      ...(previewUrl ? { previewUrl } : {}),
      ...(assetUrl ? { assetUrl } : {}),
      scanStatus:
        a.scanStatus === 'scanning' || a.scanStatus === 'error' ? a.scanStatus : 'verified',
      ...(typeof a.securityNote === 'string' ? { securityNote: a.securityNote.slice(0, 300) } : {}),
    });
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

function sanitizeMessagesForDb(raw: unknown): ConversationMessage[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const now = new Date().toISOString();
  const out: ConversationMessage[] = [];
  for (const item of raw.slice(-140)) {
    if (!item || typeof item !== 'object') continue;
    const m = item as Record<string, unknown>;
    const id = typeof m.id === 'string' && m.id.trim() ? m.id.trim().slice(0, 120) : '';
    const role = m.role === 'user' || m.role === 'assistant' || m.role === 'system' ? m.role : null;
    if (!id || !role || typeof m.content !== 'string') continue;

    const attachments = sanitizeAttachmentsForDb(m.attachments);
    const plan = Array.isArray(m.plan)
      ? m.plan.filter((s): s is string => typeof s === 'string').slice(0, 30).map((s) => s.slice(0, 500))
      : undefined;
    const modifiedFiles = Array.isArray(m.modifiedFiles)
      ? m.modifiedFiles
          .filter(
            (f): f is { path: string; action: 'create' | 'update' | 'delete' } =>
              Boolean(f && typeof f === 'object' && typeof (f as Record<string, unknown>).path === 'string')
          )
          .slice(0, 100)
          .map((f) => ({
            path: f.path.slice(0, 220),
            action: (f.action === 'create' || f.action === 'delete' ? f.action : 'update') as
              | 'create'
              | 'update'
              | 'delete',
          }))
      : undefined;
    const generatedImages = Array.isArray(m.generatedImages)
      ? m.generatedImages
          .filter((img): img is Record<string, unknown> => Boolean(img && typeof img === 'object'))
          .slice(0, 8)
          .map((img) => ({
            id: typeof img.id === 'string' ? img.id.slice(0, 120) : `img-${Date.now()}`,
            url:
              typeof img.url === 'string' && img.url.length <= 200_000
                ? img.url
                : '',
            prompt: typeof img.prompt === 'string' ? img.prompt.slice(0, 500) : '',
            name: typeof img.name === 'string' ? img.name.slice(0, 120) : 'image.png',
            mimeType: typeof img.mimeType === 'string' ? img.mimeType.slice(0, 80) : 'image/png',
            createdAt: typeof img.createdAt === 'string' ? img.createdAt : now,
          }))
          .filter((img) => Boolean(img.url))
      : undefined;
    const suggestedFollowUps = Array.isArray(m.suggestedFollowUps)
      ? m.suggestedFollowUps
          .filter((s): s is string => typeof s === 'string')
          .slice(0, 6)
          .map((s) => s.slice(0, 240))
      : undefined;
    const toolSteps = Array.isArray(m.toolSteps)
      ? m.toolSteps
          .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
          .slice(0, 20)
          .map((t) => ({
            tool: typeof t.tool === 'string' ? t.tool.slice(0, 80) : 'Tool',
            detail: typeof t.detail === 'string' ? t.detail.slice(0, 240) : '',
            status: (t.status === 'skipped' ? 'skipped' : 'done') as 'done' | 'skipped',
          }))
      : undefined;

    const executionEvents = Array.isArray(m.executionEvents)
      ? m.executionEvents
          .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
          .slice(-40)
          .map((e) => ({
            runId: typeof e.runId === 'string' ? e.runId.slice(0, 120) : 'run',
            stage: (typeof e.stage === 'string' ? e.stage.slice(0, 40) : 'completed') as ConversationMessage['executionEvents'] extends Array<infer U> ? U extends { stage: infer S } ? S : never : never,
            status: (e.status === 'active' || e.status === 'skipped' || e.status === 'error' ? e.status : 'done') as 'active' | 'done' | 'skipped' | 'error',
            message: typeof e.message === 'string' ? e.message.slice(0, 400) : '',
            timestamp: typeof e.timestamp === 'string' ? e.timestamp : now,
            ...(typeof e.detail === 'string' ? { detail: e.detail.slice(0, 400) } : {}),
            ...(typeof e.agent === 'string' ? { agent: e.agent.slice(0, 80) } : {}),
            ...(typeof e.thoughtDurationMs === 'number' && Number.isFinite(e.thoughtDurationMs)
              ? { thoughtDurationMs: Math.max(0, Math.round(e.thoughtDurationMs)) }
              : {}),
          }))
      : undefined;

    const reviewWarnings = Array.isArray(m.reviewWarnings)
      ? m.reviewWarnings
          .filter((s): s is string => typeof s === 'string')
          .slice(0, 20)
          .map((s) => s.slice(0, 400))
      : undefined;

    const selectedAgents = Array.isArray(m.selectedAgents)
      ? m.selectedAgents
          .filter((s): s is string => typeof s === 'string')
          .slice(0, 12)
          .map((s) => s.slice(0, 60))
      : undefined;

    const validExecutionMode =
      m.executionMode === 'chat_only' ||
      m.executionMode === 'fast_build' ||
      m.executionMode === 'assisted' ||
      m.executionMode === 'multi_agent' ||
      m.executionMode === 'parallel_decomposed'
        ? m.executionMode
        : undefined;

    const planSpec =
      m.planSpec && typeof m.planSpec === 'object' && !Array.isArray(m.planSpec)
        ? (m.planSpec as ConversationMessage['planSpec'])
        : undefined;

    const executionMetrics =
      m.executionMetrics && typeof m.executionMetrics === 'object' && !Array.isArray(m.executionMetrics)
        ? (m.executionMetrics as ConversationMessage['executionMetrics'])
        : undefined;

    out.push({
      id,
      role,
      content: m.content.slice(0, 60_000),
      ...(m.mode === 'build' || m.mode === 'chat' || m.mode === 'plan' || m.mode === 'fix' ? { mode: m.mode } : {}),
      ...(attachments ? { attachments } : {}),
      ...(generatedImages && generatedImages.length > 0 ? { generatedImages } : {}),
      ...(plan && plan.length > 0 ? { plan } : {}),
      ...(planSpec ? { planSpec } : {}),
      ...(modifiedFiles && modifiedFiles.length > 0 ? { modifiedFiles } : {}),
      ...(typeof m.versionId === 'string' ? { versionId: m.versionId.slice(0, 120) } : {}),
      ...(typeof m.versionLabel === 'string' ? { versionLabel: m.versionLabel.slice(0, 200) } : {}),
      ...(m.feedback === 'up' || m.feedback === 'down' ? { feedback: m.feedback } : {}),
      ...(suggestedFollowUps && suggestedFollowUps.length > 0 ? { suggestedFollowUps } : {}),
      ...(toolSteps && toolSteps.length > 0 ? { toolSteps } : {}),
      ...(typeof m.thoughtText === 'string' && m.thoughtText.trim()
        ? { thoughtText: m.thoughtText.slice(0, 16_000) }
        : {}),
      ...(typeof m.thoughtDurationMs === 'number' && Number.isFinite(m.thoughtDurationMs)
        ? { thoughtDurationMs: Math.max(0, Math.round(m.thoughtDurationMs)) }
        : {}),
      ...(validExecutionMode ? { executionMode: validExecutionMode } : {}),
      ...(selectedAgents && selectedAgents.length > 0 ? { selectedAgents } : {}),
      ...(executionEvents && executionEvents.length > 0 ? { executionEvents } : {}),
      ...(executionMetrics ? { executionMetrics } : {}),
      ...(reviewWarnings && reviewWarnings.length > 0 ? { reviewWarnings } : {}),
      ...(typeof m.errorDetail === 'string' ? { errorDetail: m.errorDetail.slice(0, 1000) } : {}),
      ...(typeof m.tokensUsed === 'number' ? { tokensUsed: m.tokensUsed } : {}),
      ...(typeof m.creditsCharged === 'number' ? { creditsCharged: m.creditsCharged } : {}),
      createdAt: typeof m.createdAt === 'string' ? m.createdAt : now,
    });
  }
  return out;
}

function mergeMessagesPreserveAll(
  existing: ConversationMessage[] | null | undefined,
  incoming: ConversationMessage[] | undefined
): ConversationMessage[] {
  const byId = new Map<string, ConversationMessage>();
  for (const m of existing ?? []) {
    if (m && m.id) byId.set(m.id, m);
  }
  for (const m of incoming ?? []) {
    if (!m || !m.id) continue;
    const prev = byId.get(m.id);
    if (!prev) {
      byId.set(m.id, m);
    } else {
      byId.set(m.id, {
        ...prev,
        ...m,
        // Never lose longer text or persisted thought/execution data
        content: m.content.length >= prev.content.length ? m.content : prev.content,
        thoughtText: m.thoughtText || prev.thoughtText,
        thoughtDurationMs: m.thoughtDurationMs ?? prev.thoughtDurationMs,
        executionEvents:
          m.executionEvents && m.executionEvents.length > 0
            ? m.executionEvents
            : prev.executionEvents,
        planSpec: m.planSpec ?? prev.planSpec,
      });
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0))
    .slice(-140);
}

function mergeVersionsPreserveAll(
  existing: ProjectVersion[] | null | undefined,
  incoming: ProjectVersion[] | undefined
): ProjectVersion[] {
  const byId = new Map<string, ProjectVersion>();
  for (const v of existing ?? []) {
    if (v && v.id) byId.set(v.id, v);
  }
  for (const v of incoming ?? []) {
    if (v && v.id) byId.set(v.id, v);
  }
  return Array.from(byId.values())
    .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0))
    .slice(0, 12);
}

function sanitizeVersionsForDb(raw: unknown): ProjectVersion[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const now = new Date().toISOString();
  const out: ProjectVersion[] = [];
  for (const item of raw.slice(0, 12)) {
    if (!item || typeof item !== 'object') continue;
    const v = item as Record<string, unknown>;
    const id = typeof v.id === 'string' && v.id.trim() ? v.id.trim().slice(0, 120) : '';
    const files = sanitizeProjectFilesForDb(v.files);
    if (!id || !files) continue;
    out.push({
      id,
      label: typeof v.label === 'string' && v.label.trim() ? v.label.slice(0, 180) : 'Snapshot',
      source: v.source === 'ai' || v.source === 'template' ? v.source : 'manual',
      createdAt: typeof v.createdAt === 'string' ? v.createdAt : now,
      files,
    });
  }
  return out;
}

export interface SyncUserProjectInput {
  id: string;
  name: string;
  description?: string;
  templateId?: string;
  previewImage?: string;
  subdomainSlug?: string;
  publishedAt?: string;
  visibility?: ProjectVisibility;
  linkAccess?: LinkAccessPermission;
  filesCount?: number;
  files?: Record<string, GeneratedFile>;
  messages?: ConversationMessage[];
  versions?: ProjectVersion[];
  lastPrompt?: string;
  starred?: boolean;
  updatedAt?: string;
  createdAt?: string;
}

export async function syncUserProjectsMetadata(params: {
  ownerUid: string;
  ownerEmail?: string;
  projects: SyncUserProjectInput[];
}): Promise<void> {
  const ownerUid = params.ownerUid.trim().slice(0, 120);
  if (!ownerUid || !Array.isArray(params.projects) || params.projects.length === 0) return;
  const ownerEmail = (params.ownerEmail || '').trim().toLowerCase().slice(0, 180);

  await withRlsContext(ownerUid, 'system_auth', async (tx) => {
    for (const proj of params.projects.slice(0, 60)) {
      const projectId = typeof proj.id === 'string' ? proj.id.trim().slice(0, 120) : '';
      if (!projectId) continue;

      const existingRows = await tx
        .select()
        .from(userProjects)
        .where(eq(userProjects.projectId, projectId))
        .limit(1);
      const existing = existingRows[0] ?? null;

      // Never allow another user to overwrite someone else's project record
      if (existing && existing.ownerUid !== ownerUid) {
        continue;
      }

      const name =
        typeof proj.name === 'string' && proj.name.trim()
          ? proj.name.trim().slice(0, 120)
          : existing?.name || 'Untitled App';
      const subdomainSlug =
        typeof proj.subdomainSlug === 'string' && proj.subdomainSlug.trim()
          ? proj.subdomainSlug.trim().slice(0, 100)
          : existing?.subdomainSlug || '';

      const sanitizedFiles = proj.files !== undefined ? sanitizeProjectFilesForDb(proj.files) : undefined;
      const sanitizedMessages = proj.messages !== undefined ? sanitizeMessagesForDb(proj.messages) : undefined;
      const sanitizedVersions = proj.versions !== undefined ? sanitizeVersionsForDb(proj.versions) : undefined;

      // NEVER overwrite non-empty DB messages/files/versions with empty arrays/objects from stale clients
      const existingMessages = sanitizeMessagesForDb(existing?.messagesJson);
      const mergedMessages =
        sanitizedMessages !== undefined || (existingMessages && existingMessages.length > 0)
          ? mergeMessagesPreserveAll(existingMessages, sanitizedMessages)
          : undefined;

      const existingFiles = sanitizeProjectFilesForDb(existing?.filesJson);
      const incomingFilesCount = sanitizedFiles ? Object.keys(sanitizedFiles).length : 0;
      const existingFilesCount = existingFiles ? Object.keys(existingFiles).length : 0;
      const finalFiles =
        incomingFilesCount > 0
          ? sanitizedFiles
          : existingFilesCount > 0
          ? existingFiles
          : sanitizedFiles;

      const existingVersions = sanitizeVersionsForDb(existing?.versionsJson);
      const mergedVersions =
        (sanitizedVersions && sanitizedVersions.length > 0) ||
        (existingVersions && existingVersions.length > 0)
          ? mergeVersionsPreserveAll(existingVersions, sanitizedVersions)
          : sanitizedVersions;

      const filesCount =
        finalFiles !== undefined
          ? Math.max(Object.keys(finalFiles).length, existingFilesCount)
          : typeof proj.filesCount === 'number' && Number.isFinite(proj.filesCount)
          ? Math.max(existing?.filesCount ?? 0, Math.round(proj.filesCount))
          : existing?.filesCount ?? 0;

      const lastUserPrompt = mergedMessages
        ? [...mergedMessages].reverse().find((m) => m.role === 'user')?.content
        : undefined;
      const finalLastPrompt =
        (typeof proj.lastPrompt === 'string' && proj.lastPrompt.trim()
          ? proj.lastPrompt.slice(0, 2000)
          : undefined) ||
        lastUserPrompt ||
        existing?.lastPrompt ||
        undefined;

      const parsedUpdatedAt =
        typeof proj.updatedAt === 'string' && !Number.isNaN(Date.parse(proj.updatedAt))
          ? new Date(proj.updatedAt)
          : new Date();
      const effectiveUpdatedAt =
        existing && existing.updatedAt && existing.updatedAt.getTime() > parsedUpdatedAt.getTime()
          ? existing.updatedAt
          : parsedUpdatedAt;
      const parsedCreatedAt =
        typeof proj.createdAt === 'string' && !Number.isNaN(Date.parse(proj.createdAt))
          ? new Date(proj.createdAt)
          : existing?.createdAt || new Date();
      const parsedPublishedAt =
        typeof proj.publishedAt === 'string' && !Number.isNaN(Date.parse(proj.publishedAt))
          ? new Date(proj.publishedAt)
          : undefined;

      await tx
        .insert(userProjects)
        .values({
          projectId,
          ownerUid,
          ownerEmail,
          name,
          description:
            typeof proj.description === 'string'
              ? proj.description.slice(0, 1000)
              : existing?.description || '',
          subdomainSlug,
          visibility:
            proj.visibility === 'workspace' || proj.visibility === 'public'
              ? proj.visibility
              : existing?.visibility || 'private',
          linkAccess:
            proj.linkAccess === 'none' || proj.linkAccess === 'edit'
              ? proj.linkAccess
              : existing?.linkAccess || 'view',
          filesCount,
          ...(finalFiles !== undefined ? { filesJson: finalFiles } : {}),
          ...(mergedMessages !== undefined ? { messagesJson: mergedMessages } : {}),
          ...(mergedVersions !== undefined ? { versionsJson: mergedVersions } : {}),
          ...(finalLastPrompt ? { lastPrompt: finalLastPrompt } : {}),
          ...(typeof proj.templateId === 'string'
            ? { templateId: proj.templateId.slice(0, 120) }
            : {}),
          ...(typeof proj.previewImage === 'string'
            ? { previewImage: proj.previewImage.slice(0, 1000) }
            : {}),
          ...(typeof proj.starred === 'boolean' ? { starred: proj.starred } : {}),
          ...(parsedPublishedAt ? { publishedAt: parsedPublishedAt } : {}),
          watermarkOverride: 'auto',
          createdAt: parsedCreatedAt,
          updatedAt: effectiveUpdatedAt,
        })
        .onConflictDoUpdate({
          target: userProjects.projectId,
          set: {
            ...(ownerEmail ? { ownerEmail } : {}),
            name,
            ...(typeof proj.description === 'string' && proj.description.trim()
              ? { description: proj.description.slice(0, 1000) }
              : {}),
            subdomainSlug,
            ...(proj.visibility ? { visibility: proj.visibility } : {}),
            ...(proj.linkAccess ? { linkAccess: proj.linkAccess } : {}),
            filesCount,
            ...(finalFiles !== undefined ? { filesJson: finalFiles } : {}),
            ...(mergedMessages !== undefined ? { messagesJson: mergedMessages } : {}),
            ...(mergedVersions !== undefined ? { versionsJson: mergedVersions } : {}),
            ...(finalLastPrompt ? { lastPrompt: finalLastPrompt } : {}),
            ...(typeof proj.templateId === 'string'
              ? { templateId: proj.templateId.slice(0, 120) }
              : {}),
            ...(typeof proj.previewImage === 'string'
              ? { previewImage: proj.previewImage.slice(0, 1000) }
              : {}),
            ...(typeof proj.starred === 'boolean' ? { starred: proj.starred } : {}),
            ...(parsedPublishedAt ? { publishedAt: parsedPublishedAt } : {}),
            updatedAt: effectiveUpdatedAt,
          },
        });
    }
  });
}

export async function listOwnedUserProjects(ownerUid: string): Promise<Project[]> {
  const cleanUid = ownerUid.trim();
  if (!cleanUid) return [];

  return withRlsContext(cleanUid, 'system_auth', async (tx) => {
    const rows = await tx
      .select()
      .from(userProjects)
      .where(eq(userProjects.ownerUid, cleanUid))
      .orderBy(desc(userProjects.updatedAt))
      .limit(60);

    return rows.map((row) => {
      const files = sanitizeProjectFilesForDb(row.filesJson) ?? {};
      const messages = sanitizeMessagesForDb(row.messagesJson) ?? [];
      const versionsRaw = sanitizeVersionsForDb(row.versionsJson) ?? [];
      const versions: ProjectVersion[] =
        versionsRaw.length > 0
          ? versionsRaw
          : Object.keys(files).length > 0
          ? [
              {
                id: `ver-sync-${row.updatedAt.getTime()}`,
                label: row.lastPrompt ? `Snapshot: ${row.lastPrompt.slice(0, 36)}` : 'Synced workspace snapshot',
                source: 'manual',
                createdAt: row.updatedAt.toISOString(),
                files,
              },
            ]
          : [];

      const lastUserPrompt = [...messages].reverse().find((m) => m.role === 'user')?.content;

      return {
        id: row.projectId,
        userId: row.ownerUid,
        name: row.name,
        description: row.description || '',
        templateId: row.templateId || undefined,
        previewImage: row.previewImage || undefined,
        subdomainSlug: row.subdomainSlug || undefined,
        publishedAt: row.publishedAt ? row.publishedAt.toISOString() : undefined,
        visibility:
          row.visibility === 'workspace' || row.visibility === 'public'
            ? row.visibility
            : 'private',
        linkAccess:
          row.linkAccess === 'none' || row.linkAccess === 'edit' ? row.linkAccess : 'view',
        collaborators: [],
        files,
        messages,
        versions,
        starred: Boolean(row.starred),
        lastPrompt: row.lastPrompt || lastUserPrompt || undefined,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  });
}

export async function deleteOwnedUserProject(
  ownerUid: string,
  projectId: string
): Promise<boolean> {
  const cleanUid = ownerUid.trim();
  const cleanProjId = projectId.trim();
  if (!cleanUid || !cleanProjId) return false;

  return withRlsContext(cleanUid, 'system_auth', async (tx) => {
    const deleted = await tx
      .delete(userProjects)
      .where(and(eq(userProjects.projectId, cleanProjId), eq(userProjects.ownerUid, cleanUid)))
      .returning({ projectId: userProjects.projectId });
    return deleted.length > 0;
  });
}

