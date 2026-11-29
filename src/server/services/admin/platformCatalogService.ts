import { asc, eq } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import {
  aiSystemSettings,
  planConfigs,
  platformIntegrations,
  platformTemplates,
  users,
} from '../../../db/schema.ts';
import { STARTER_TEMPLATES } from '../../../shared/templates/starterTemplates.ts';
import { buildCustomTemplateFiles } from '../../../shared/templates/templateResolver.ts';
import type {
  AIConfigSummary,
  IntegrationConfigSummary,
  PlanConfigDTO,
  PlatformTemplateSummary,
  PublicPaymentMethodsDTO,
} from '../../../shared/types/models.ts';
import { decryptSecret, maskApiKey } from './cryptoSecurity.ts';

export const DEFAULT_PLAN_SEEDS: PlanConfigDTO[] = [
  {
    id: 'Free',
    name: 'Free',
    subtitle: 'For exploring AI app creation on *.selvixtech.online',
    monthlyPriceUsd: 0,
    defaultMonthlyCredits: 30,
    highlighted: false,
    features: [
      'Public projects & *.selvixtech.online preview link',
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
      'Instant *.selvixtech.online hosting + cPanel ZIP',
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
      'Private projects & custom *.selvixtech.online subdomain',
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
      'Hidden Edge Cloud deployments & custom domains',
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
        fallbackModel: 'gemini-2.5-flash',
        freeTierModel: 'gemini-2.5-flash',
        proTierModel: 'gemini-4-hydrogen',
        architectModel: 'gemini-2.5-flash',
        coderModel: 'deepseek/deepseek-chat-v3-0324',
        debuggerModel: 'gemini-2.5-flash',
        multiAgentEnabled: true,
        defaultWatermarkEnabled: true,
        apiKeyOverrideEncrypted: null,
        maxTokensPerRequest: 32000,
        dailyFreeCredits: 5,
        maintenanceMode: false,
        updatedBy: 'system',
      })
      .onConflictDoNothing({ target: aiSystemSettings.id });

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
        vercelEnabled: false,
        netlifyEnabled: false,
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
}> {
  await ensurePlatformCatalogSeeded();
  const starterById = new Map(STARTER_TEMPLATES.map((t) => [t.id, t]));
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

    return { templates, plans };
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
      activeModel: row?.activeModel ?? 'gemini-4-hydrogen',
      fallbackModel: row?.fallbackModel ?? 'gemini-2.5-flash',
      freeTierModel: row?.freeTierModel ?? 'gemini-2.5-flash',
      proTierModel: row?.proTierModel ?? 'gemini-4-hydrogen',
      architectModel: row?.architectModel ?? 'gemini-2.5-flash',
      coderModel: row?.coderModel ?? 'deepseek/deepseek-chat-v3-0324',
      debuggerModel: row?.debuggerModel ?? 'gemini-2.5-flash',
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
      activeModel: row?.activeModel ?? 'gemini-4-hydrogen',
      fallbackModel: row?.fallbackModel ?? 'gemini-2.5-flash',
      freeTierModel: row?.freeTierModel ?? 'gemini-2.5-flash',
      proTierModel: row?.proTierModel ?? 'gemini-4-hydrogen',
      architectModel: row?.architectModel ?? 'gemini-2.5-flash',
      coderModel: row?.coderModel ?? 'deepseek/deepseek-chat-v3-0324',
      debuggerModel: row?.debuggerModel ?? 'gemini-2.5-flash',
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
      fallbackModel: 'gemini-2.5-flash',
      freeTierModel: 'gemini-2.5-flash',
      proTierModel: 'gemini-4-hydrogen',
      architectModel: 'gemini-2.5-flash',
      coderModel: 'deepseek/deepseek-chat-v3-0324',
      debuggerModel: 'gemini-2.5-flash',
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
  return withRlsContext(actorUid, actorRole, async (tx) => {
    const rows = await tx
      .select()
      .from(platformIntegrations)
      .where(eq(platformIntegrations.id, 'default'));
    const row = rows[0];

    const azam =
      (row?.azampayKeyEncrypted ? decryptSecret(row.azampayKeyEncrypted) ?? '' : '') ||
      process.env.AZAMPAY_API_KEY?.trim() ||
      '';
    const selcom =
      (row?.selcomKeyEncrypted ? decryptSecret(row.selcomKeyEncrypted) ?? '' : '') ||
      process.env.SELCOM_API_KEY?.trim() ||
      '';
    const flw =
      (row?.flutterwaveKeyEncrypted ? decryptSecret(row.flutterwaveKeyEncrypted) ?? '' : '') ||
      process.env.FLUTTERWAVE_SECRET_KEY?.trim() ||
      '';
    const stripe =
      (row?.stripeKeyEncrypted ? decryptSecret(row.stripeKeyEncrypted) ?? '' : '') ||
      process.env.STRIPE_SECRET_KEY?.trim() ||
      '';
    const paypal =
      (row?.paypalKeyEncrypted ? decryptSecret(row.paypalKeyEncrypted) ?? '' : '') ||
      process.env.PAYPAL_CLIENT_SECRET?.trim() ||
      '';
    const vercel =
      (row?.vercelTokenEncrypted ? decryptSecret(row.vercelTokenEncrypted) ?? '' : '') ||
      process.env.VERCEL_API_TOKEN?.trim() ||
      '';
    const netlify =
      (row?.netlifyTokenEncrypted ? decryptSecret(row.netlifyTokenEncrypted) ?? '' : '') ||
      process.env.NETLIFY_API_TOKEN?.trim() ||
      '';
    const github =
      (row?.githubOauthEncrypted ? decryptSecret(row.githubOauthEncrypted) ?? '' : '') ||
      process.env.GITHUB_OAUTH_SECRET?.trim() ||
      '';
    const supabase =
      (row?.supabaseOauthEncrypted ? decryptSecret(row.supabaseOauthEncrypted) ?? '' : '') ||
      process.env.SUPABASE_OAUTH_SECRET?.trim() ||
      '';

    return {
      azampayEnabled: row?.azampayEnabled ?? true,
      hasAzampayKey: Boolean(azam),
      maskedAzampayKey: maskApiKey(azam),
      selcomEnabled: row?.selcomEnabled ?? true,
      hasSelcomKey: Boolean(selcom),
      maskedSelcomKey: maskApiKey(selcom),
      flutterwaveEnabled: row?.flutterwaveEnabled ?? true,
      hasFlutterwaveKey: Boolean(flw),
      maskedFlutterwaveKey: maskApiKey(flw),
      stripeEnabled: row?.stripeEnabled ?? true,
      hasStripeKey: Boolean(stripe),
      maskedStripeKey: maskApiKey(stripe),
      paypalEnabled: row?.paypalEnabled ?? true,
      hasPaypalKey: Boolean(paypal),
      maskedPaypalKey: maskApiKey(paypal),
      whatsappMerchantPhone: row?.whatsappMerchantPhone ?? '+255755000000',
      vercelEnabled: row?.vercelEnabled ?? false,
      hasVercelToken: Boolean(vercel),
      maskedVercelToken: maskApiKey(vercel),
      netlifyEnabled: row?.netlifyEnabled ?? false,
      hasNetlifyToken: Boolean(netlify),
      maskedNetlifyToken: maskApiKey(netlify),
      hasGithubOauth: Boolean(github),
      maskedGithubOauth: maskApiKey(github),
      hasSupabaseOauth: Boolean(supabase),
      maskedSupabaseOauth: maskApiKey(supabase),
      updatedBy: row?.updatedBy ?? null,
      updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
    };
  });
}

export async function getPublicPaymentMethods(): Promise<PublicPaymentMethodsDTO> {
  await ensurePlatformCatalogSeeded();
  return withRlsContext('public', 'public', async (tx) => {
    const rows = await tx
      .select()
      .from(platformIntegrations)
      .where(eq(platformIntegrations.id, 'default'));
    const row = rows[0];
    const hasVercel = Boolean(
      (row?.vercelTokenEncrypted && decryptSecret(row.vercelTokenEncrypted)) ||
        process.env.VERCEL_API_TOKEN?.trim()
    );
    const hasNetlify = Boolean(
      (row?.netlifyTokenEncrypted && decryptSecret(row.netlifyTokenEncrypted)) ||
        process.env.NETLIFY_API_TOKEN?.trim()
    );

    return {
      azampayEnabled: row?.azampayEnabled ?? true,
      selcomEnabled: row?.selcomEnabled ?? true,
      flutterwaveEnabled: row?.flutterwaveEnabled ?? true,
      stripeEnabled: row?.stripeEnabled ?? true,
      paypalEnabled: row?.paypalEnabled ?? true,
      whatsappMerchantPhone: row?.whatsappMerchantPhone ?? '+255755000000',
      externalCloudAvailable:
        Boolean((row?.vercelEnabled && hasVercel) || (row?.netlifyEnabled && hasNetlify)),
    };
  });
}

export async function getDecryptedDeployTokens(): Promise<{
  vercelEnabled: boolean;
  vercelToken: string;
  netlifyEnabled: boolean;
  netlifyToken: string;
}> {
  await ensurePlatformCatalogSeeded();
  return withRlsContext('system', 'system_auth', async (tx) => {
    const rows = await tx
      .select()
      .from(platformIntegrations)
      .where(eq(platformIntegrations.id, 'default'));
    const row = rows[0];
    return {
      vercelEnabled: row?.vercelEnabled ?? false,
      vercelToken:
        (row?.vercelTokenEncrypted ? decryptSecret(row.vercelTokenEncrypted) ?? '' : '') ||
        process.env.VERCEL_API_TOKEN?.trim() ||
        '',
      netlifyEnabled: row?.netlifyEnabled ?? false,
      netlifyToken:
        (row?.netlifyTokenEncrypted ? decryptSecret(row.netlifyTokenEncrypted) ?? '' : '') ||
        process.env.NETLIFY_API_TOKEN?.trim() ||
        '',
    };
  });
}

export async function shouldShowWatermarkForUser(ownerUid: string): Promise<boolean> {
  try {
    await ensurePlatformCatalogSeeded();
    return await withRlsContext(ownerUid || 'public', 'system_auth', async (tx) => {
      const [settingsRows, userRows] = await Promise.all([
        tx.select().from(aiSystemSettings).where(eq(aiSystemSettings.id, 'default')),
        ownerUid ? tx.select().from(users).where(eq(users.uid, ownerUid)) : Promise.resolve([]),
      ]);

      const globalEnabled = settingsRows[0]?.defaultWatermarkEnabled ?? true;
      const u = userRows[0];
      if (!u) return globalEnabled;

      if (u.watermarkOverride === 'force_on') return true;
      if (u.watermarkOverride === 'force_off') return false;

      if (!globalEnabled) return false;
      const paidNoWatermarkTiers = new Set([
        'Pro',
        'Business',
        'White-Label',
        'Enterprise',
        'Builder Pro',
      ]);
      return !paidNoWatermarkTiers.has(u.planTier);
    });
  } catch {
    return true;
  }
}
