import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  Ban,
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  Check,
  CheckCircle2,
  Code2,
  Coins,
  Copy,
  Cpu,
  CreditCard,
  ExternalLink,
  Eye,
  FileText,
  Gift,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Layers,
  LayoutTemplate,
  Link2,
  Loader2,
  LogOut,
  Mail,
  MessageSquare,
  Minus,
  Plug,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Scale,
  Search,
  Send,
  Server,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Users,
  Bot,
  LifeBuoy,
  Lock,
  Map as MapIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Ticket,
  UserCog,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AIConfigSummary,
  AdminAnalyticsDTO,
  AdminDeploymentRecord,
  AdminDomainManagementDTO,
  AdminEmailCenterDataDTO,
  AdminEmailRecipientSummary,
  AdminProjectRecord,
  AdminSessionInfo,
  AdminUserRecord,
  AnalyticsDateRange,
  AuditLogEntry,
  CustomerStoryDTO,
  CustomerStoryMetricDTO,
  DomainHealthCheckDTO,
  EmailBrandingConfigDTO,
  EmailCampaignRecordDTO,
  GatewayCapabilityConfig,
  GoogleWorkspaceServiceType,
  IntegrationConfigSummary,
  LandingMarqueeBrandDTO,
  LandingMarqueeConfigDTO,
  LandingStackAccentTheme,
  LandingStackBadgeTone,
  LandingStackConfigDTO,
  LandingStackItemDTO,
  LegalDocumentDTO,
  LegalDocumentId,
  LegalDocumentsBundleDTO,
  PaymentGatewayId,
  PaymentRevenueSummaryDTO,
  PaymentTransactionDTO,
  PlanConfigDTO,
  PlatformRole,
  PlatformTemplateSummary,
  ReferralRecordDTO,
  ReferralSettingsDTO,
  SolutionMockupVariant,
  SolutionPageDTO,
  SolutionSecurityItemDTO,
  SolutionShowcaseCardDTO,
  SolutionTrustedCompanyDTO,
  WatermarkOverride,
  WorkspaceIntegrationAuthType,
  WorkspaceIntegrationCatalogItemDTO,
} from '../../shared/types/models.ts';
import { getEnvDomainDefaults } from '../../shared/config/domainConfig.ts';
import { DEFAULT_LANDING_MARQUEE } from '../../shared/config/landingMarqueeDefaults.ts';
import { DEFAULT_LANDING_STACK } from '../../shared/config/landingStackDefaults.ts';
import {
  DEFAULT_LEGAL_DOCUMENTS,
  interpolateLegalDocument,
} from '../../shared/config/legalDefaults.ts';
import { DEFAULT_SOLUTIONS_PAGES } from '../../shared/config/solutionsDefaults.ts';
import {
  DEFAULT_GATEWAY_RULES,
  GATEWAY_METADATA,
  parseSupportedCountriesList,
} from '../../shared/config/paymentConfig.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { BrandMarkSvg } from '../components/BrandMarkSvg.tsx';
import { AdminStackLogosPanel } from '../components/admin/AdminStackLogosPanel.tsx';
import { AdminInAppNotificationsPanel } from '../components/admin/AdminInAppNotificationsPanel.tsx';
import { AdminExecutiveDashboard } from '../components/admin/AdminExecutiveDashboard.tsx';
import { AdminUserIntelligencePanel } from '../components/admin/AdminUserIntelligencePanel.tsx';
import { AdminGlobalMapPanel } from '../components/admin/AdminGlobalMapPanel.tsx';
import { AdminAIOpsCostPanel } from '../components/admin/AdminAIOpsCostPanel.tsx';
import { AdminSecurityCenterPanel } from '../components/admin/AdminSecurityCenterPanel.tsx';
import { AdminSystemHealthBackupPanel } from '../components/admin/AdminSystemHealthBackupPanel.tsx';
import { AdminSupportCenterPanel } from '../components/admin/AdminSupportCenterPanel.tsx';
import { AdminAIAdminAssistantPanel } from '../components/admin/AdminAIAdminAssistantPanel.tsx';
import { AdminCouponsPanel } from '../components/admin/AdminCouponsPanel.tsx';
import { AdminWildcardSslGuidePanel } from '../components/admin/AdminWildcardSslGuidePanel.tsx';
import { AdminMfaSettingsPanel } from '../components/admin/AdminMfaSettingsPanel.tsx';
import { SelvixWatermarkBadge } from '../components/SelvixWatermarkBadge.tsx';
import { setClientWatermarkTargetUrl } from '../services/domainRuntime.ts';
import { parseLegalMarkdown, renderInlineLegalText } from './LegalPage.tsx';
import {
  applyAdminWatermarkBulk,
  bulkDeleteAdminUsers,
  changeAdminPassword,
  checkAdminDomainHealth,
  createAdminTemplate,
  createAdminUser,
  deleteAdminCustomerStoryApi,
  deleteAdminSolutionPageApi,
  deleteAdminTemplate,
  deleteAdminUser,
  deleteAdminWorkspaceIntegrationApi,
  deleteAllAdminTemplates,
  disableTwoFactor,
  fetchAdminAIConfig,
  fetchAdminAnalytics,
  fetchAdminAuditLogs,
  fetchAdminCustomerStories,
  fetchAdminDeployments,
  fetchAdminDomains,
  fetchAdminEmailCenter,
  fetchAdminIntegrations,
  fetchAdminLandingMarquee,
  fetchAdminLandingStack,
  fetchAdminLegalDocuments,
  fetchAdminMe,
  fetchAdminOverview,
  fetchAdminPlans,
  fetchAdminProjects,
  fetchAdminReferrals,
  fetchAdminSolutions,
  fetchAdminTemplates,
  fetchAdminTransactionsWithSummary,
  fetchAdminUsers,
  fetchAdminWorkspaceIntegrations,
  logoutAdmin,
  moderateAdminDeployment,
  resetAdminLegalDocument,
  restoreAdminCustomerStoriesApi,
  restoreAdminLandingMarqueeApi,
  restoreAdminLandingStackApi,
  restoreAdminSolutionsApi,
  restoreAdminWorkspaceIntegrationsApi,
  restoreDefaultAdminTemplates,
  saveAdminCustomerStoryApi,
  saveAdminLandingMarqueeApi,
  saveAdminLandingStackApi,
  saveAdminSolutionPageApi,
  saveAdminWorkspaceIntegrationApi,
  sendAdminManualEmail,
  setupTwoFactor,
  testAdminAIConfig,
  testAdminAIProvider,
  testAdminIntegration,
  updateAdminAIConfig,
  updateAdminDomains,
  updateAdminEmailBranding,
  updateAdminIntegrations,
  updateAdminLegalDocument,
  updateAdminPlan,
  updateAdminProjectWatermark,
  updateAdminReferralSettings,
  updateAdminReferralStatus,
  updateAdminTemplate,
  updateAdminTransactionStatus,
  updateAdminUserCredits,
  updateAdminUserRole,
  updateAdminUserStatus,
  updateAdminUserTemplatesAccess,
  updateAdminUserWatermark,
  updateAdminWatermarkTargetUrl,
  uploadAdminEmailImage,
  verifyTwoFactor,
} from '../services/adminApi.ts';

type AdminTab =
  | 'executive'
  | 'overview'
  | 'analytics'
  | 'global-map'
  | 'treasury'
  | 'coupons'
  | 'users'
  | 'user-intel'
  | 'deployments'
  | 'domains'
  | 'ssl-guide'
  | 'in-app-notifications'
  | 'notifications'
  | 'support-center'
  | 'watermark'
  | 'referrals'
  | 'templates'
  | 'stories'
  | 'marquee'
  | 'stack'
  | 'stack-logos'
  | 'solutions'
  | 'plans'
  | 'api-vault'
  | 'ai'
  | 'ai-ops'
  | 'ai-assistant'
  | 'integrations'
  | 'user-integrations'
  | 'legal'
  | 'system-health'
  | 'security-ops'
  | 'security'
  | 'nextsms';

interface AdminDashboardPageProps {
  token: string;
  initialUser: AdminSessionInfo;
  onUnauthorized: () => void;
  onBackToApp: () => void;
  onCatalogUpdated: () => void;
  onPreviewLegal?: (doc: LegalDocumentId) => void;
  onPreviewSolution?: (slug: string) => void;
}

const ROLE_LABELS: Record<PlatformRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  support: 'Support',
  user: 'User',
};

function compressTemplateImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      reject(new Error('Only PNG, JPG, JPEG, or WEBP images are allowed.'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('Image file must be under 5 MB.'));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxW = 1280;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      } catch (e) {
        reject(e);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode selected image.'));
    };
    img.src = url;
  });
}

function compressBrandLogoImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.type === 'image/svg+xml') {
      if (file.size > 200 * 1024) {
        reject(new Error('SVG logo file must be under 200 KB.'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        if (
          /<script/i.test(text) ||
          /<foreignObject/i.test(text) ||
          /javascript:/i.test(text) ||
          /\son[a-z]+\s*=/i.test(text)
        ) {
          reject(new Error('SVG contains unsupported active script content.'));
          return;
        }
        const bytes = new TextEncoder().encode(text);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 1) {
          binary += String.fromCharCode(bytes[i]);
        }
        resolve(`data:image/svg+xml;base64,${btoa(binary)}`);
      };
      reader.onerror = () => reject(new Error('Could not read SVG logo file.'));
      reader.readAsText(file);
      return;
    }

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      reject(new Error('Only PNG, JPG, WEBP, or SVG logos are allowed.'));
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      reject(new Error('Logo file must be under 3 MB.'));
      return;
    }

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 256;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } catch (e) {
        reject(e);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode selected logo image.'));
    };
    img.src = url;
  });
}

function cloneSolutionDraft(page: SolutionPageDTO): SolutionPageDTO {
  return {
    ...page,
    heroImageUrl: page.heroImageUrl || '',
    heroLeftTopImageUrl: page.heroLeftTopImageUrl || '',
    heroLeftBottomImageUrl: page.heroLeftBottomImageUrl || '',
    heroRightTopImageUrl: page.heroRightTopImageUrl || '',
    heroRightBottomImageUrl: page.heroRightBottomImageUrl || '',
    workflowBuildImageUrl: page.workflowBuildImageUrl || '',
    connectorsImageUrl: page.connectorsImageUrl || '',
    trustedCompanies: (page.trustedCompanies || []).map((c) => ({
      ...c,
      logoUrl: c.logoUrl || '',
      glyph: c.glyph || '',
    })),
    showcaseCards: (page.showcaseCards || []).map((card) => ({
      ...card,
      imageUrl: card.imageUrl || '',
      promptTemplate: card.promptTemplate || '',
      mockupVariant: card.mockupVariant || 'renewal-radar',
    })),
    securityItems: (page.securityItems || []).map((sec) => ({
      ...sec,
      icon: sec.icon || 'lock',
      imageUrl: sec.imageUrl || '',
    })),
  };
}

function createEmptySolutionDraft(sortOrder: number): SolutionPageDTO {
  const base = cloneSolutionDraft(DEFAULT_SOLUTIONS_PAGES[0]);
  return {
    ...base,
    slug: '',
    menuLabel: '',
    menuDescription: '',
    sortOrder,
    isActive: true,
    heroBadge: 'Selvix Solutions',
    heroTitle: '',
    heroSubtitle: '',
    heroImageUrl: '',
    heroLeftTopImageUrl: '',
    heroLeftBottomImageUrl: '',
    heroRightTopImageUrl: '',
    heroRightBottomImageUrl: '',
    workflowBuildImageUrl: '',
    connectorsImageUrl: '',
  };
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  token,
  initialUser,
  onUnauthorized,
  onBackToApp,
  onCatalogUpdated,
  onPreviewLegal,
  onPreviewSolution,
}) => {
  const defaultDomains = useMemo(() => getEnvDomainDefaults(), []);
  const [adminUser, setAdminUser] = useState<AdminSessionInfo>(initialUser);
  const [activeTab, setActiveTab] = useState<AdminTab>('executive');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Overview state
  const [overview, setOverview] = useState<{
    totalUsers: number;
    activeUsers: number;
    totalCreditsPool: number;
    activeTemplates: number;
    totalPlans: number;
    roleCounts: Record<PlatformRole, number>;
    recentAudits: AuditLogEntry[];
    aiConfig: AIConfigSummary;
  } | null>(null);

  // Users state
  const [usersList, setUsersList] = useState<AdminUserRecord[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | PlatformRole>('all');
  const [creditEditorUid, setCreditEditorUid] = useState<string | null>(null);
  const [creditDeltaInput, setCreditDeltaInput] = useState<number>(100);
  const [creditReason, setCreditReason] = useState('Manual admin credit grant');
  const [newUserForm, setNewUserForm] = useState({
    email: '',
    fullName: '',
    role: 'user' as PlatformRole,
    planTier: 'Free',
    creditsBalance: 30,
  });
  const [showCreateUser, setShowCreateUser] = useState(false);

  // Templates state
  const [templatesList, setTemplatesList] = useState<PlatformTemplateSummary[]>([]);
  const [savingTplId, setSavingTplId] = useState<string | null>(null);
  const [deletingTplId, setDeletingTplId] = useState<string | null>(null);
  const [confirmDeleteTplId, setConfirmDeleteTplId] = useState<string | null>(null);
  const [selectedTplIds, setSelectedTplIds] = useState<string[]>([]);
  const [confirmDeleteAllTpls, setConfirmDeleteAllTpls] = useState(false);
  const [bulkDeletingTpls, setBulkDeletingTpls] = useState(false);
  const [restoringDefaultTpls, setRestoringDefaultTpls] = useState(false);
  const [showAddTemplate, setShowAddTemplate] = useState(false);
  const [creatingTemplate, setCreatingTemplate] = useState(false);
  const [newTemplateForm, setNewTemplateForm] = useState({
    name: '',
    category: 'Corporate & B2B',
    tagline: '',
    description: '',
    targetUseCase: '',
    previewImage: '',
    starterPresetId: '',
    appCode: '',
    isActive: true,
  });

  // Plans state
  const [plansList, setPlansList] = useState<PlanConfigDTO[]>([]);
  const [savingPlanId, setSavingPlanId] = useState<string | null>(null);
  const [newFeatureByPlan, setNewFeatureByPlan] = useState<Record<string, string>>({});

  // AI Config state
  const [aiConfig, setAiConfig] = useState<AIConfigSummary | null>(null);
  const [aiForm, setAiForm] = useState({
    activeModel: 'gemini-4-hydrogen',
    fallbackModel: 'gemini-4-hydrogen',
    freeTierModel: 'gemini-4-hydrogen',
    proTierModel: 'gemini-4-hydrogen',
    architectModel: 'gemini-4-hydrogen',
    coderModel: 'gemini-4-hydrogen',
    debuggerModel: 'gemini-4-hydrogen',
    multiAgentEnabled: true,
    defaultWatermarkEnabled: true,
    maxTokensPerRequest: 32000,
    dailyFreeCredits: 5,
    maintenanceMode: false,
    apiKeyOverride: '',
    openrouterApiKey: '',
    deepseekApiKey: '',
    groqApiKey: '',
  });
  const [testingAI, setTestingAI] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<string | null>(null);
  const [testingProviderKey, setTestingProviderKey] = useState<string | null>(null);
  const [providerTestResults, setProviderTestResults] = useState<
    Record<string, { ok: boolean; text: string }>
  >({});

  // Deployments & Subdomains Monitor state
  const [deploymentsList, setDeploymentsList] = useState<AdminDeploymentRecord[]>([]);
  const [adminProjectsList, setAdminProjectsList] = useState<AdminProjectRecord[]>([]);
  const [watermarkSearch, setWatermarkSearch] = useState('');
  const [bulkWatermarkLoading, setBulkWatermarkLoading] = useState(false);
  const [watermarkTargetUrlInput, setWatermarkTargetUrlInput] = useState('');
  const [savingWatermarkUrl, setSavingWatermarkUrl] = useState(false);
  const [inspectingSlug, setInspectingSlug] = useState<string | null>(null);

  // Domain Management state
  const [domainMgmt, setDomainMgmt] = useState<AdminDomainManagementDTO | null>(null);
  const [domainForm, setDomainForm] = useState({
    studioDomain: defaultDomains.studioDomain,
    publishDomain: defaultDomains.publishDomain,
    supportEmail: defaultDomains.supportEmail,
  });
  const [savingDomains, setSavingDomains] = useState(false);
  const [domainChecks, setDomainChecks] = useState<DomainHealthCheckDTO[]>([]);
  const [checkingDomains, setCheckingDomains] = useState(false);
  const [customCheckDomain, setCustomCheckDomain] = useState('');
  const [copiedDnsId, setCopiedDnsId] = useState<string | null>(null);

  // Payment Gateways, Hidden Deploy Engines & Transactions state
  const [integrations, setIntegrations] = useState<IntegrationConfigSummary | null>(null);
  const [intForm, setIntForm] = useState<{
    palmpesaEnabled: boolean;
    palmpesaKey: string;
    palmpesaSigningSecret: string;
    azampayEnabled: boolean;
    azampayKey: string;
    selcomEnabled: boolean;
    selcomKey: string;
    flutterwaveEnabled: boolean;
    flutterwaveKey: string;
    stripeEnabled: boolean;
    stripeKey: string;
    paypalEnabled: boolean;
    paypalKey: string;
    whatsappMerchantPhone: string;
    whatsappEnabled: boolean;
    gatewayRules: Record<PaymentGatewayId, GatewayCapabilityConfig>;
    vpsHostingEnabled: boolean;
    vpsHost: string;
    vpsAgentUrl: string;
    vpsAgentSecret: string;
    vpsDockerImage: string;
    cloudflareToken: string;
    cloudflareZoneId: string;
    hostingBaseDomain: string;
    githubClientId: string;
    githubOauthSecret: string;
    googleClientId: string;
    googleClientSecret: string;
    supabaseOauthSecret: string;
    cpanelHost: string;
    cpanelUsername: string;
    cpanelToken: string;
    resendKey: string;
    supportEmail: string;
    primaryDomain: string;
    wildcardDomain: string;
  }>({
    palmpesaEnabled: false,
    palmpesaKey: '',
    palmpesaSigningSecret: '',
    azampayEnabled: false,
    azampayKey: '',
    selcomEnabled: false,
    selcomKey: '',
    flutterwaveEnabled: false,
    flutterwaveKey: '',
    stripeEnabled: false,
    stripeKey: '',
    paypalEnabled: false,
    paypalKey: '',
    whatsappMerchantPhone: '+255755000000',
    whatsappEnabled: false,
    gatewayRules: {
      palmpesa: { ...DEFAULT_GATEWAY_RULES.palmpesa, supportedCountries: [...DEFAULT_GATEWAY_RULES.palmpesa.supportedCountries] },
      azampay: { ...DEFAULT_GATEWAY_RULES.azampay, supportedCountries: [...DEFAULT_GATEWAY_RULES.azampay.supportedCountries] },
      selcom: { ...DEFAULT_GATEWAY_RULES.selcom, supportedCountries: [...DEFAULT_GATEWAY_RULES.selcom.supportedCountries] },
      flutterwave: { ...DEFAULT_GATEWAY_RULES.flutterwave, supportedCountries: [...DEFAULT_GATEWAY_RULES.flutterwave.supportedCountries] },
      stripe: { ...DEFAULT_GATEWAY_RULES.stripe, supportedCountries: [...DEFAULT_GATEWAY_RULES.stripe.supportedCountries] },
      paypal: { ...DEFAULT_GATEWAY_RULES.paypal, supportedCountries: [...DEFAULT_GATEWAY_RULES.paypal.supportedCountries] },
    },
    vpsHostingEnabled: false,
    vpsHost: '',
    vpsAgentUrl: '',
    vpsAgentSecret: '',
    vpsDockerImage: 'node:22-alpine',
    cloudflareToken: '',
    cloudflareZoneId: '',
    hostingBaseDomain: defaultDomains.publishDomain,
    githubClientId: '',
    githubOauthSecret: '',
    googleClientId: '',
    googleClientSecret: '',
    supabaseOauthSecret: '',
    cpanelHost: '',
    cpanelUsername: '',
    cpanelToken: '',
    resendKey: '',
    supportEmail: defaultDomains.supportEmail,
    primaryDomain: defaultDomains.studioDomain,
    wildcardDomain: defaultDomains.publishDomain,
  });
  const [savingIntegrations, setSavingIntegrations] = useState(false);
  const [savingAllApis, setSavingAllApis] = useState(false);
  const [togglingGatewayKey, setTogglingGatewayKey] = useState<string | null>(null);
  const [transactionsList, setTransactionsList] = useState<PaymentTransactionDTO[]>([]);
  const [revenueSummary, setRevenueSummary] = useState<PaymentRevenueSummaryDTO>({
    today: { tzs: 0, usd: 0, usdEquivalent: 0, count: 0 },
    lastWeek: { tzs: 0, usd: 0, usdEquivalent: 0, count: 0 },
    thisMonth: { tzs: 0, usd: 0, usdEquivalent: 0, count: 0 },
    allTime: { tzs: 0, usd: 0, usdEquivalent: 0, count: 0 },
  });
  const [selectedUserUids, setSelectedUserUids] = useState<string[]>([]);
  const [deleteUsersModal, setDeleteUsersModal] = useState<{
    mode: 'single' | 'bulk';
    uids: string[];
    label: string;
  } | null>(null);
  const [deletingUsers, setDeletingUsers] = useState(false);
  const [selectedTxDetail, setSelectedTxDetail] = useState<PaymentTransactionDTO | null>(null);

  const activeStudioDomain =
    domainMgmt?.config.studioDomain || intForm.primaryDomain || defaultDomains.studioDomain;
  const activePublishDomain =
    domainMgmt?.config.publishDomain ||
    intForm.wildcardDomain ||
    intForm.hostingBaseDomain ||
    defaultDomains.publishDomain;

  // Security & Audit Logs state
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLogsError, setAuditLogsError] = useState('');
  const [refreshingAuditLogs, setRefreshingAuditLogs] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');
  const [twoFaSetup, setTwoFaSetup] = useState<{
    secret: string;
    qrDataUrl: string;
  } | null>(null);
  const [twoFaCode, setTwoFaCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Admin Analytics & Referrals state
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsDateRange>('30d');
  const [adminAnalytics, setAdminAnalytics] = useState<AdminAnalyticsDTO | null>(null);
  const [referralSettings, setReferralSettings] = useState<ReferralSettingsDTO>({
    enabled: true,
    referrerRewardCredits: 100,
    inviteeBonusCredits: 100,
    requireFirstAiUse: true,
  });
  const [referralsList, setReferralsList] = useState<ReferralRecordDTO[]>([]);
  const [savingReferrals, setSavingReferrals] = useState(false);

  // PayBridge Treasury state (Admin-only multi-currency settlement monitor)
  const [treasuryCurrency, setTreasuryCurrency] = useState<'USD' | 'NGN' | 'KES' | 'TZS'>('USD');
  const [treasuryStatus, setTreasuryStatus] = useState<'All' | 'completed' | 'pending' | 'failed'>('All');
  const [treasurySearch, setTreasurySearch] = useState('');

  // Privacy Policy & Terms of Service Editor state
  const [legalDocs, setLegalDocs] = useState<LegalDocumentsBundleDTO>(DEFAULT_LEGAL_DOCUMENTS);
  const [activeLegalDocId, setActiveLegalDocId] = useState<LegalDocumentId>('privacy');
  const [legalForms, setLegalForms] = useState<
    Record<
      LegalDocumentId,
      { title: string; subtitle: string; lastUpdatedLabel: string; contentMarkdown: string }
    >
  >({
    privacy: {
      title: DEFAULT_LEGAL_DOCUMENTS.privacy.title,
      subtitle: DEFAULT_LEGAL_DOCUMENTS.privacy.subtitle,
      lastUpdatedLabel: DEFAULT_LEGAL_DOCUMENTS.privacy.lastUpdatedLabel,
      contentMarkdown: DEFAULT_LEGAL_DOCUMENTS.privacy.contentMarkdown,
    },
    terms: {
      title: DEFAULT_LEGAL_DOCUMENTS.terms.title,
      subtitle: DEFAULT_LEGAL_DOCUMENTS.terms.subtitle,
      lastUpdatedLabel: DEFAULT_LEGAL_DOCUMENTS.terms.lastUpdatedLabel,
      contentMarkdown: DEFAULT_LEGAL_DOCUMENTS.terms.contentMarkdown,
    },
  });
  const [savingLegalDoc, setSavingLegalDoc] = useState(false);
  const [resettingLegalDoc, setResettingLegalDoc] = useState(false);
  const [confirmResetLegal, setConfirmResetLegal] = useState(false);
  const [legalShowLivePreview, setLegalShowLivePreview] = useState(true);

  // Proof in Production Customer Stories Editor state
  const [storiesList, setStoriesList] = useState<CustomerStoryDTO[]>([]);
  const [editingStoryId, setEditingStoryId] = useState<string | null>(null);
  const [storyForm, setStoryForm] = useState<{
    id: string;
    company: string;
    headline: string;
    summary: string;
    beforeText: string;
    outcomeText: string;
    imageUrl: string;
    metrics: CustomerStoryMetricDTO[];
    isFeatured: boolean;
    isActive: boolean;
    sortOrder: number;
  }>({
    id: '',
    company: '',
    headline: '',
    summary: '',
    beforeText: '',
    outcomeText: '',
    imageUrl: '',
    metrics: [{ value: '', label: '' }],
    isFeatured: false,
    isActive: true,
    sortOrder: 0,
  });
  const [savingStory, setSavingStory] = useState(false);
  const [deletingStoryId, setDeletingStoryId] = useState<string | null>(null);
  const [restoringStories, setRestoringStories] = useState(false);

  // Workspace User Integrations Catalog Editor state
  const [workspaceIntList, setWorkspaceIntList] = useState<WorkspaceIntegrationCatalogItemDTO[]>([]);
  const [editingWsIntId, setEditingWsIntId] = useState<string | null>(null);
  const [wsIntForm, setWsIntForm] = useState<{
    id: string;
    name: string;
    category: string;
    authType: WorkspaceIntegrationAuthType;
    googleService: GoogleWorkspaceServiceType | '';
    description: string;
    logoUrl: string;
    brandColor: string;
    apiKeyLabel: string;
    apiKeyPlaceholder: string;
    docsUrl: string;
    termsUrl: string;
    pricingUrl: string;
    providerRulesUrl: string;
    credentialsUrl: string;
    createdByLabel: string;
    createdByUrl: string;
    limitationsText: string;
    usesCredits: boolean;
    supportsEnvironment: boolean;
    isRecommended: boolean;
    isFeatured: boolean;
    isActive: boolean;
    sortOrder: number;
  }>({
    id: '',
    name: '',
    category: 'Developer',
    authType: 'api_key',
    googleService: '',
    description: '',
    logoUrl: '',
    brandColor: '#0B57D0',
    apiKeyLabel: 'API Key',
    apiKeyPlaceholder: 'Paste your API key...',
    docsUrl: '',
    termsUrl: '',
    pricingUrl: '',
    providerRulesUrl: '',
    credentialsUrl: '',
    createdByLabel: '',
    createdByUrl: '',
    limitationsText: '',
    usesCredits: false,
    supportsEnvironment: false,
    isRecommended: true,
    isFeatured: false,
    isActive: true,
    sortOrder: 0,
  });
  const [savingWsInt, setSavingWsInt] = useState(false);
  const [deletingWsIntId, setDeletingWsIntId] = useState<string | null>(null);
  const [restoringWsInt, setRestoringWsInt] = useState(false);

  // Solutions Pages CMS state
  const [solutionsList, setSolutionsList] = useState<SolutionPageDTO[]>([]);
  const [editingSolutionSlug, setEditingSolutionSlug] = useState<string | null>(null);
  const [solutionForm, setSolutionForm] = useState<SolutionPageDTO>(() =>
    cloneSolutionDraft(DEFAULT_SOLUTIONS_PAGES[0])
  );
  const [savingSolution, setSavingSolution] = useState(false);
  const [deletingSolutionSlug, setDeletingSolutionSlug] = useState<string | null>(null);
  const [restoringSolutions, setRestoringSolutions] = useState(false);

  // Landing Scrolling Marquee Logos CMS state
  const [marqueeForm, setMarqueeForm] = useState<LandingMarqueeConfigDTO>(() => ({
    heading: DEFAULT_LANDING_MARQUEE.heading,
    brands: DEFAULT_LANDING_MARQUEE.brands.map((b) => ({ ...b })),
  }));
  const [savingMarquee, setSavingMarquee] = useState(false);
  const [restoringMarquee, setRestoringMarquee] = useState(false);

  // Landing Stack Showcase ("For building and beyond") CMS state
  const [stackForm, setStackForm] = useState<LandingStackConfigDTO>(() => ({
    heading: DEFAULT_LANDING_STACK.heading,
    subheading: DEFAULT_LANDING_STACK.subheading,
    footerTitle: DEFAULT_LANDING_STACK.footerTitle,
    footerSubtitle: DEFAULT_LANDING_STACK.footerSubtitle,
    items: DEFAULT_LANDING_STACK.items.map((item) => ({ ...item })),
  }));
  const [savingStack, setSavingStack] = useState(false);
  const [restoringStack, setRestoringStack] = useState(false);

  // Email Notification Center & Social Links state
  const [emailDeliveryStatus, setEmailDeliveryStatus] = useState<
    AdminEmailCenterDataDTO['deliveryStatus']
  >({ configured: false, provider: 'none', fromAddress: defaultDomains.supportEmail });
  const [emailUsersPool, setEmailUsersPool] = useState<AdminEmailRecipientSummary[]>([]);
  const [emailCampaigns, setEmailCampaigns] = useState<EmailCampaignRecordDTO[]>([]);
  const [emailBrandingForm, setEmailBrandingForm] = useState<EmailBrandingConfigDTO>({
    companyName: 'Selvix Technology',
    companyAddress: `Dar es Salaam, Tanzania · ${defaultDomains.studioUrl}`,
    footerTagline:
      'Our service and product emails provide updates, security alerts, and reminders about your apps and workspace.',
    verifiedBadgeEnabled: true,
    socialLinks: {
      x: '',
      instagram: '',
      facebook: '',
      youtube: '',
      linkedin: '',
      tiktok: '',
      website: defaultDomains.studioUrl,
    },
    updatedBy: null,
    updatedAt: null,
  });
  const [emailComposeForm, setEmailComposeForm] = useState<{
    subject: string;
    heading: string;
    messageBody: string;
    recipientMode: 'all' | 'selected';
    selectedEmails: string[];
    customEmailInput: string;
    imageUrl: string;
    ctaLabel: string;
    ctaUrl: string;
  }>({
    subject: '',
    heading: '',
    messageBody: '',
    recipientMode: 'all',
    selectedEmails: [],
    customEmailInput: '',
    imageUrl: '',
    ctaLabel: '',
    ctaUrl: '',
  });
  const [emailRecipientSearch, setEmailRecipientSearch] = useState('');
  const [uploadingEmailImg, setUploadingEmailImg] = useState(false);
  const [sendingManualEmail, setSendingManualEmail] = useState(false);
  const [savingEmailBranding, setSavingEmailBranding] = useState(false);

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    if (type === 'ok') {
      setTimeout(() => {
        setFeedback((curr) => (curr?.text === text ? null : curr));
      }, 3600);
    }
  };

  const loadAllAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const meRes = await fetchAdminMe(token);
      setAdminUser(meRes.user);

      const [
        ov,
        usr,
        tpls,
        plns,
        aiCfg,
        logs,
        admAnalytics,
        refData,
        deps,
        prjs,
        intCfg,
        domCfg,
        txs,
        legalBundle,
        storiesData,
        wsIntegrationsData,
        solutionsData,
        marqueeData,
        stackData,
        emailCenterData,
      ] = await Promise.all([
        fetchAdminOverview(token).catch(() => null),
        fetchAdminUsers(token).catch(() => [] as AdminUserRecord[]),
        fetchAdminTemplates(token).catch(() => [] as PlatformTemplateSummary[]),
        fetchAdminPlans(token).catch(() => [] as PlanConfigDTO[]),
        fetchAdminAIConfig(token).catch(() => null),
        fetchAdminAuditLogs(token)
          .then((items) => {
            setAuditLogsError('');
            return Array.isArray(items) ? items : [];
          })
          .catch((err) => {
            setAuditLogsError(
              err instanceof Error ? err.message : 'Failed to load audit logs.'
            );
            return [] as AuditLogEntry[];
          }),
        fetchAdminAnalytics(token, analyticsRange).catch(() => null),
        fetchAdminReferrals(token).catch(() => null),
        fetchAdminDeployments(token).catch(() => [] as AdminDeploymentRecord[]),
        fetchAdminProjects(token).catch(() => [] as AdminProjectRecord[]),
        fetchAdminIntegrations(token).catch(() => null),
        fetchAdminDomains(token).catch(() => null),
        fetchAdminTransactionsWithSummary(token).catch(() => ({
          transactions: [] as PaymentTransactionDTO[],
          summary: {
            today: { tzs: 0, usd: 0, usdEquivalent: 0, count: 0 },
            lastWeek: { tzs: 0, usd: 0, usdEquivalent: 0, count: 0 },
            thisMonth: { tzs: 0, usd: 0, usdEquivalent: 0, count: 0 },
            allTime: { tzs: 0, usd: 0, usdEquivalent: 0, count: 0 },
          },
        })),
        fetchAdminLegalDocuments(token).catch(() => DEFAULT_LEGAL_DOCUMENTS),
        fetchAdminCustomerStories(token).catch(() => [] as CustomerStoryDTO[]),
        fetchAdminWorkspaceIntegrations(token).catch(() => [] as WorkspaceIntegrationCatalogItemDTO[]),
        fetchAdminSolutions(token).catch(() => [] as SolutionPageDTO[]),
        fetchAdminLandingMarquee(token).catch(() => DEFAULT_LANDING_MARQUEE),
        fetchAdminLandingStack(token).catch(() => DEFAULT_LANDING_STACK),
        fetchAdminEmailCenter(token).catch(() => null),
      ]);

      if (ov) setOverview(ov);
      setUsersList(usr);
      setTemplatesList(tpls);
      setPlansList(plns);
      if (aiCfg) {
        setAiConfig(aiCfg);
        setWatermarkTargetUrlInput(aiCfg.watermarkTargetUrl || '');
        if (aiCfg.watermarkTargetUrl) {
          setClientWatermarkTargetUrl(aiCfg.watermarkTargetUrl);
        }
        setAiForm({
          activeModel: aiCfg.activeModel || 'gemini-4-hydrogen',
          fallbackModel: aiCfg.fallbackModel || 'gemini-4-hydrogen',
          freeTierModel: aiCfg.freeTierModel || 'gemini-4-hydrogen',
          proTierModel: aiCfg.proTierModel || 'gemini-4-hydrogen',
          architectModel: aiCfg.architectModel || 'gemini-4-hydrogen',
          coderModel: aiCfg.coderModel || 'gemini-4-hydrogen',
          debuggerModel: aiCfg.debuggerModel || 'gemini-4-hydrogen',
          multiAgentEnabled: aiCfg.multiAgentEnabled ?? true,
          defaultWatermarkEnabled: aiCfg.defaultWatermarkEnabled ?? true,
          maxTokensPerRequest: aiCfg.maxTokensPerRequest,
          dailyFreeCredits: aiCfg.dailyFreeCredits,
          maintenanceMode: aiCfg.maintenanceMode,
          apiKeyOverride: '',
          openrouterApiKey: '',
          deepseekApiKey: '',
          groqApiKey: '',
        });
      }
      setAuditLogs(logs);
      if (admAnalytics) setAdminAnalytics(admAnalytics);
      if (refData) {
        setReferralSettings(refData.settings);
        setReferralsList(refData.referrals);
      }
      setDeploymentsList(deps);
      setAdminProjectsList(prjs);
      if (domCfg) {
        setDomainMgmt(domCfg);
        setDomainForm({
          studioDomain: domCfg.config.studioDomain,
          publishDomain: domCfg.config.publishDomain,
          supportEmail: domCfg.config.supportEmail,
        });
      }
      if (intCfg) {
        setIntegrations(intCfg);
        setIntForm((prev) => ({
          ...prev,
          palmpesaEnabled: Boolean(intCfg.palmpesaEnabled),
          azampayEnabled: intCfg.azampayEnabled,
          selcomEnabled: intCfg.selcomEnabled,
          flutterwaveEnabled: intCfg.flutterwaveEnabled,
          stripeEnabled: intCfg.stripeEnabled,
          paypalEnabled: intCfg.paypalEnabled,
          whatsappMerchantPhone: intCfg.whatsappMerchantPhone || '+255755000000',
          whatsappEnabled: Boolean(intCfg.whatsappEnabled),
          gatewayRules: intCfg.gatewayRules
            ? {
                palmpesa: { ...(intCfg.gatewayRules.palmpesa ?? DEFAULT_GATEWAY_RULES.palmpesa), supportedCountries: [...(intCfg.gatewayRules.palmpesa?.supportedCountries ?? ['TZ'])] },
                azampay: { ...intCfg.gatewayRules.azampay, supportedCountries: [...(intCfg.gatewayRules.azampay?.supportedCountries ?? ['TZ'])] },
                selcom: { ...intCfg.gatewayRules.selcom, supportedCountries: [...(intCfg.gatewayRules.selcom?.supportedCountries ?? ['TZ'])] },
                flutterwave: { ...intCfg.gatewayRules.flutterwave, supportedCountries: [...(intCfg.gatewayRules.flutterwave?.supportedCountries ?? ['TZ', 'KE', 'UG'])] },
                stripe: { ...intCfg.gatewayRules.stripe, supportedCountries: [...(intCfg.gatewayRules.stripe?.supportedCountries ?? ['*'])] },
                paypal: { ...intCfg.gatewayRules.paypal, supportedCountries: [...(intCfg.gatewayRules.paypal?.supportedCountries ?? ['*'])] },
              }
            : prev.gatewayRules,
          vpsHostingEnabled: Boolean(intCfg.vpsHostingEnabled),
          vpsHost: intCfg.vpsHost || '',
          vpsAgentUrl: intCfg.vpsAgentUrl || '',
          vpsDockerImage: intCfg.vpsDockerImage || 'node:22-alpine',
          cloudflareZoneId: intCfg.cloudflareZoneId || '',
          hostingBaseDomain:
            domCfg?.config.publishDomain || intCfg.hostingBaseDomain || defaultDomains.publishDomain,
          cpanelHost: intCfg.cpanelHost || '',
          cpanelUsername: intCfg.cpanelUsername || '',
          githubClientId: intCfg.githubClientId || '',
          googleClientId: intCfg.googleClientId || '',
          supportEmail:
            domCfg?.config.supportEmail || intCfg.supportEmail || defaultDomains.supportEmail,
          primaryDomain:
            domCfg?.config.studioDomain || intCfg.primaryDomain || defaultDomains.studioDomain,
          wildcardDomain:
            domCfg?.config.publishDomain ||
            intCfg.hostingBaseDomain ||
            intCfg.wildcardDomain ||
            defaultDomains.publishDomain,
        }));
      }
      setTransactionsList(txs.transactions);
      setRevenueSummary(txs.summary);
      if (legalBundle) {
        setLegalDocs(legalBundle);
        setLegalForms({
          privacy: {
            title: legalBundle.privacy.title,
            subtitle: legalBundle.privacy.subtitle,
            lastUpdatedLabel: legalBundle.privacy.lastUpdatedLabel,
            contentMarkdown: legalBundle.privacy.contentMarkdown,
          },
          terms: {
            title: legalBundle.terms.title,
            subtitle: legalBundle.terms.subtitle,
            lastUpdatedLabel: legalBundle.terms.lastUpdatedLabel,
            contentMarkdown: legalBundle.terms.contentMarkdown,
          },
        });
      }
      setStoriesList(storiesData);
      setWorkspaceIntList(wsIntegrationsData);
      setSolutionsList(solutionsData);
      if (solutionsData.length > 0) {
        setEditingSolutionSlug((prev) => {
          const match = prev ? solutionsData.find((p) => p.slug === prev) : solutionsData[0];
          const chosen = match || solutionsData[0];
          setSolutionForm(cloneSolutionDraft(chosen));
          return chosen.slug;
        });
      }
      if (marqueeData && Array.isArray(marqueeData.brands)) {
        setMarqueeForm({
          heading: marqueeData.heading || DEFAULT_LANDING_MARQUEE.heading,
          brands: marqueeData.brands.map((b, i) => ({
            ...b,
            sortOrder: typeof b.sortOrder === 'number' ? b.sortOrder : i,
          })),
          updatedBy: marqueeData.updatedBy ?? null,
          updatedAt: marqueeData.updatedAt ?? null,
        });
      }
      if (stackData && Array.isArray(stackData.items)) {
        setStackForm({
          heading: stackData.heading || DEFAULT_LANDING_STACK.heading,
          subheading: stackData.subheading || DEFAULT_LANDING_STACK.subheading,
          footerTitle: stackData.footerTitle || DEFAULT_LANDING_STACK.footerTitle,
          footerSubtitle: stackData.footerSubtitle || DEFAULT_LANDING_STACK.footerSubtitle,
          items: stackData.items.map((item, i) => ({
            ...item,
            sortOrder: typeof item.sortOrder === 'number' ? item.sortOrder : i,
          })),
          updatedBy: stackData.updatedBy ?? null,
          updatedAt: stackData.updatedAt ?? null,
        });
      }
      if (emailCenterData) {
        setEmailDeliveryStatus(emailCenterData.deliveryStatus);
        setEmailUsersPool(emailCenterData.users ?? []);
        setEmailCampaigns(emailCenterData.campaigns ?? []);
        if (emailCenterData.branding) {
          setEmailBrandingForm(emailCenterData.branding);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Session expired.';
      if (msg.toLowerCase().includes('unauthorized') || msg.toLowerCase().includes('forbidden')) {
        onUnauthorized();
        return;
      }
      notify('err', msg);
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized, analyticsRange]);

  useEffect(() => {
    loadAllAdminData();
  }, [loadAllAdminData]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return usersList.filter((u) => {
      const matchesRole = roleFilter === 'all' || u.role === roleFilter;
      const matchesQuery =
        !q ||
        u.email.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        u.planTier.toLowerCase().includes(q);
      return matchesRole && matchesQuery;
    });
  }, [usersList, userSearch, roleFilter]);

  const refreshAuditLogsOnly = useCallback(async () => {
    setRefreshingAuditLogs(true);
    setAuditLogsError('');
    try {
      const latestLogs = await fetchAdminAuditLogs(token);
      setAuditLogs(Array.isArray(latestLogs) ? latestLogs : []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load audit logs.';
      setAuditLogsError(msg);
      notify('err', msg);
    } finally {
      setRefreshingAuditLogs(false);
    }
  }, [token]);

  const filteredLogs = useMemo(() => {
    const safeList = Array.isArray(auditLogs) ? auditLogs : [];
    const q = auditSearch.trim().toLowerCase();
    if (!q) return safeList;
    return safeList.filter(
      (l) =>
        String(l.action ?? '').toLowerCase().includes(q) ||
        String(l.actorEmail ?? '').toLowerCase().includes(q) ||
        String(l.targetType ?? '').toLowerCase().includes(q) ||
        String(l.targetId ?? '').toLowerCase().includes(q) ||
        String(l.ipAddress ?? '').toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  const handleAdjustCredits = async (
    uid: string,
    payload: { delta?: number; creditsBalance?: number; planTier?: string; reason?: string }
  ) => {
    try {
      await updateAdminUserCredits(token, uid, payload);
      notify('ok', 'User credits updated and logged.');
      setCreditEditorUid(null);
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to update credits.');
    }
  };

  const handleRoleChange = async (uid: string, role: PlatformRole) => {
    try {
      await updateAdminUserRole(token, uid, role);
      notify('ok', `Role updated to ${ROLE_LABELS[role]}.`);
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to update role.');
    }
  };

  const handleStatusToggle = async (uid: string, current: 'active' | 'suspended') => {
    const next = current === 'active' ? 'suspended' : 'active';
    try {
      await updateAdminUserStatus(token, uid, next);
      notify('ok', `User status changed to ${next}.`);
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const canDeleteTargetUser = (u: AdminUserRecord) => {
    if (!canEditCatalog) return false;
    if (u.uid === adminUser.uid) return false;
    if ((u.role === 'super_admin' || u.role === 'admin') && !isSuperAdmin) return false;
    return true;
  };

  const handleToggleUserSelected = (uid: string) => {
    setSelectedUserUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleConfirmDeleteUsers = async () => {
    if (!deleteUsersModal || deletingUsers) return;
    setDeletingUsers(true);
    try {
      if (deleteUsersModal.mode === 'single') {
        const uid = deleteUsersModal.uids[0];
        await deleteAdminUser(token, uid);
        setSelectedUserUids((prev) => prev.filter((id) => id !== uid));
        notify('ok', 'User deleted successfully.');
      } else {
        const res = await bulkDeleteAdminUsers(token, deleteUsersModal.uids);
        setSelectedUserUids([]);
        notify(
          'ok',
          res.skippedUids.length > 0
            ? `Deleted ${res.deletedCount} user(s); skipped ${res.skippedUids.length} protected account(s).`
            : `Deleted ${res.deletedCount} user(s).`
        );
      }
      setDeleteUsersModal(null);
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to delete user(s).');
    } finally {
      setDeletingUsers(false);
    }
  };

  const handleTemplatesAccessToggle = async (uid: string, currentEnabled: boolean) => {
    const next = !currentEnabled;
    try {
      await updateAdminUserTemplatesAccess(token, uid, next);
      setUsersList((prev) =>
        prev.map((u) => (u.uid === uid ? { ...u, templatesEnabled: next } : u))
      );
      notify('ok', `Templates access ${next ? 'enabled' : 'disabled'} for user.`);
      onCatalogUpdated();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to update user template access.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createAdminUser(token, newUserForm);
      setShowCreateUser(false);
      setNewUserForm({
        email: '',
        fullName: '',
        role: 'user',
        planTier: 'Free',
        creditsBalance: 30,
      });
      notify('ok', 'User created in PostgreSQL.');
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to create user.');
    }
  };

  const handleSaveTemplate = async (tpl: PlatformTemplateSummary) => {
    setSavingTplId(tpl.id);
    try {
      await updateAdminTemplate(token, tpl.id, tpl);
      notify('ok', `Template "${tpl.name}" updated live.`);
      onCatalogUpdated();
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to update template.');
    } finally {
      setSavingTplId(null);
    }
  };

  const handleTemplateImageUpload = async (tplId: string, file: File) => {
    try {
      const dataUrl = await compressTemplateImage(file);
      setTemplatesList((prev) =>
        prev.map((t) => (t.id === tplId ? { ...t, previewImage: dataUrl } : t))
      );
      await updateAdminTemplate(token, tplId, { previewImage: dataUrl });
      notify('ok', 'Template preview image uploaded & saved.');
      onCatalogUpdated();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Image upload failed.');
    }
  };

  const handleNewTemplateImageUpload = async (file: File) => {
    try {
      const dataUrl = await compressTemplateImage(file);
      setNewTemplateForm((prev) => ({ ...prev, previewImage: dataUrl }));
      notify('ok', 'Preview image ready for new template.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Image upload failed.');
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTemplateForm.name.trim()) {
      notify('err', 'Template name is required.');
      return;
    }
    setCreatingTemplate(true);
    try {
      const created = await createAdminTemplate(token, {
        name: newTemplateForm.name.trim(),
        category: newTemplateForm.category.trim() || 'Custom',
        tagline: newTemplateForm.tagline.trim(),
        description: newTemplateForm.description.trim(),
        targetUseCase: newTemplateForm.targetUseCase.trim(),
        previewImage: newTemplateForm.previewImage.trim(),
        starterPresetId: newTemplateForm.starterPresetId || undefined,
        appCode: newTemplateForm.appCode.trim() || undefined,
        isActive: newTemplateForm.isActive,
      });
      setShowAddTemplate(false);
      setNewTemplateForm({
        name: '',
        category: 'Corporate & B2B',
        tagline: '',
        description: '',
        targetUseCase: '',
        previewImage: '',
        starterPresetId: '',
        appCode: '',
        isActive: true,
      });
      notify('ok', `Template "${created.name}" added and published.`);
      onCatalogUpdated();
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to create template.');
    } finally {
      setCreatingTemplate(false);
    }
  };

  const handleDeleteTemplate = async (tpl: PlatformTemplateSummary) => {
    setDeletingTplId(tpl.id);
    try {
      await deleteAdminTemplate(token, tpl.id);
      setConfirmDeleteTplId(null);
      setSelectedTplIds((prev) => prev.filter((id) => id !== tpl.id));
      notify('ok', `Template "${tpl.name}" deleted.`);
      onCatalogUpdated();
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to delete template.');
    } finally {
      setDeletingTplId(null);
    }
  };

  const handleDeleteSelectedTemplates = async () => {
    if (selectedTplIds.length === 0) return;
    setBulkDeletingTpls(true);
    try {
      const res = await deleteAllAdminTemplates(token, selectedTplIds);
      setSelectedTplIds([]);
      notify('ok', `Removed ${res.deletedCount} selected template(s).`);
      onCatalogUpdated();
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to delete selected templates.');
    } finally {
      setBulkDeletingTpls(false);
    }
  };

  const handleDeleteAllTemplates = async () => {
    setBulkDeletingTpls(true);
    try {
      const res = await deleteAllAdminTemplates(token);
      setConfirmDeleteAllTpls(false);
      setSelectedTplIds([]);
      notify('ok', `All ${res.deletedCount} template(s) deleted.`);
      onCatalogUpdated();
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to delete all templates.');
    } finally {
      setBulkDeletingTpls(false);
    }
  };

  const handleRestoreDefaultTemplates = async () => {
    setRestoringDefaultTpls(true);
    try {
      const res = await restoreDefaultAdminTemplates(token);
      notify(
        'ok',
        res.restoredCount > 0
          ? `Restored ${res.restoredCount} starter template(s).`
          : 'All starter templates are already present.'
      );
      onCatalogUpdated();
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to restore default templates.');
    } finally {
      setRestoringDefaultTpls(false);
    }
  };

  const handleSavePlan = async (plan: PlanConfigDTO) => {
    setSavingPlanId(plan.id);
    try {
      await updateAdminPlan(token, plan.id, plan);
      notify('ok', `Plan "${plan.name}" updated live.`);
      onCatalogUpdated();
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to update plan.');
    } finally {
      setSavingPlanId(null);
    }
  };

  const handleSaveAIConfig = async (clearOverride = false) => {
    try {
      const updated = await updateAdminAIConfig(token, {
        activeModel: aiForm.activeModel,
        fallbackModel: aiForm.fallbackModel,
        freeTierModel: aiForm.freeTierModel,
        proTierModel: aiForm.proTierModel,
        architectModel: aiForm.architectModel,
        coderModel: aiForm.coderModel,
        debuggerModel: aiForm.debuggerModel,
        multiAgentEnabled: aiForm.multiAgentEnabled,
        defaultWatermarkEnabled: aiForm.defaultWatermarkEnabled,
        maxTokensPerRequest: aiForm.maxTokensPerRequest,
        dailyFreeCredits: aiForm.dailyFreeCredits,
        maintenanceMode: aiForm.maintenanceMode,
        apiKeyOverride: aiForm.apiKeyOverride.trim() || undefined,
        clearApiKeyOverride: clearOverride,
        openrouterApiKey: aiForm.openrouterApiKey.trim() || undefined,
        deepseekApiKey: aiForm.deepseekApiKey.trim() || undefined,
        groqApiKey: aiForm.groqApiKey.trim() || undefined,
      });
      setAiConfig(updated);
      setAiForm((prev) => ({
        ...prev,
        apiKeyOverride: '',
        openrouterApiKey: '',
        deepseekApiKey: '',
        groqApiKey: '',
      }));
      notify('ok', 'Multi-Agent AI & provider keys saved securely.');
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save AI settings.');
    }
  };

  const handleWatermarkChange = async (uid: string, watermarkOverride: WatermarkOverride) => {
    try {
      await updateAdminUserWatermark(token, uid, watermarkOverride);
      notify('ok', `Watermark override set to "${watermarkOverride}".`);
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to update watermark override.');
    }
  };

  const handleModerateDeployment = async (
    slug: string,
    patch: { status?: 'active' | 'suspended'; isFeatured?: boolean; showWatermark?: boolean }
  ) => {
    try {
      await moderateAdminDeployment(token, slug, patch);
      notify('ok', `Subdomain ${slug}.${activePublishDomain} updated.`);
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to update deployment.');
    }
  };

  const handleProjectWatermarkChange = async (
    projectId: string,
    watermarkOverride: WatermarkOverride
  ) => {
    try {
      await updateAdminProjectWatermark(token, projectId, watermarkOverride);
      notify('ok', `Project watermark set to "${watermarkOverride}".`);
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to update project watermark.');
    }
  };

  const handleBulkWatermark = async (
    mode: 'disable_all' | 'enable_plan_policy' | 'force_on_all'
  ) => {
    setBulkWatermarkLoading(true);
    try {
      await applyAdminWatermarkBulk(token, mode);
      notify(
        'ok',
        mode === 'disable_all'
          ? 'Watermark disabled across ALL users, ALL projects, and ALL live sites.'
          : mode === 'force_on_all'
          ? 'Watermark forced ON across all users and projects.'
          : 'Auto plan policy enabled ($25+ Pro removes watermark automatically).'
      );
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to update global watermark policy.');
    } finally {
      setBulkWatermarkLoading(false);
    }
  };

  const handleSaveWatermarkTargetUrl = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingWatermarkUrl(true);
    try {
      const res = await updateAdminWatermarkTargetUrl(token, watermarkTargetUrlInput.trim());
      setAiConfig(res.config);
      setWatermarkTargetUrlInput(res.config.watermarkTargetUrl || '');
      setClientWatermarkTargetUrl(res.watermarkTargetUrl);
      notify(
        'ok',
        res.config.watermarkTargetUrl
          ? `Link ya watermark imehifadhiwa: ${res.config.watermarkTargetUrl}`
          : 'Link ya watermark imerudishwa kwenye tovuti kuu ya studio.'
      );
    } catch (err) {
      notify(
        'err',
        err instanceof Error ? err.message : 'Failed to save watermark redirect link.'
      );
    } finally {
      setSavingWatermarkUrl(false);
    }
  };

  const syncGatewayFlagsFromSummary = (intCfg: IntegrationConfigSummary) => {
    setIntForm((prev) => ({
      ...prev,
      palmpesaEnabled: Boolean(intCfg.palmpesaEnabled),
      azampayEnabled: Boolean(intCfg.azampayEnabled),
      selcomEnabled: Boolean(intCfg.selcomEnabled),
      flutterwaveEnabled: Boolean(intCfg.flutterwaveEnabled),
      stripeEnabled: Boolean(intCfg.stripeEnabled),
      paypalEnabled: Boolean(intCfg.paypalEnabled),
      whatsappEnabled: Boolean(intCfg.whatsappEnabled),
      whatsappMerchantPhone: intCfg.whatsappMerchantPhone || prev.whatsappMerchantPhone,
      gatewayRules: intCfg.gatewayRules
        ? {
            palmpesa: {
              ...(intCfg.gatewayRules.palmpesa ?? DEFAULT_GATEWAY_RULES.palmpesa),
              supportedCountries: [
                ...(intCfg.gatewayRules.palmpesa?.supportedCountries ?? ['TZ']),
              ],
            },
            azampay: {
              ...(intCfg.gatewayRules.azampay ?? DEFAULT_GATEWAY_RULES.azampay),
              supportedCountries: [
                ...(intCfg.gatewayRules.azampay?.supportedCountries ?? ['TZ']),
              ],
            },
            selcom: {
              ...(intCfg.gatewayRules.selcom ?? DEFAULT_GATEWAY_RULES.selcom),
              supportedCountries: [
                ...(intCfg.gatewayRules.selcom?.supportedCountries ?? ['TZ']),
              ],
            },
            flutterwave: {
              ...(intCfg.gatewayRules.flutterwave ?? DEFAULT_GATEWAY_RULES.flutterwave),
              supportedCountries: [
                ...(intCfg.gatewayRules.flutterwave?.supportedCountries ?? ['TZ', 'KE', 'UG']),
              ],
            },
            stripe: {
              ...(intCfg.gatewayRules.stripe ?? DEFAULT_GATEWAY_RULES.stripe),
              supportedCountries: [
                ...(intCfg.gatewayRules.stripe?.supportedCountries ?? ['*']),
              ],
            },
            paypal: {
              ...(intCfg.gatewayRules.paypal ?? DEFAULT_GATEWAY_RULES.paypal),
              supportedCountries: [
                ...(intCfg.gatewayRules.paypal?.supportedCountries ?? ['*']),
              ],
            },
          }
        : prev.gatewayRules,
    }));
  };

  const updateGatewayRule = (
    gatewayId: PaymentGatewayId,
    patch: Partial<GatewayCapabilityConfig>
  ) => {
    setIntForm((prev) => ({
      ...prev,
      gatewayRules: {
        ...prev.gatewayRules,
        [gatewayId]: {
          ...prev.gatewayRules[gatewayId],
          ...patch,
        },
      },
    }));
  };

  const handleToggleGatewayEnabled = async (
    gatewayId: PaymentGatewayId,
    nextEnabled: boolean
  ) => {
    if (!isSuperAdmin) {
      notify('err', 'Only Super Admin can change payment gateway settings.');
      return;
    }
    const enabledField =
      gatewayId === 'palmpesa'
        ? 'palmpesaEnabled'
        : gatewayId === 'azampay'
        ? 'azampayEnabled'
        : gatewayId === 'selcom'
        ? 'selcomEnabled'
        : gatewayId === 'flutterwave'
        ? 'flutterwaveEnabled'
        : gatewayId === 'stripe'
        ? 'stripeEnabled'
        : 'paypalEnabled';
    const prevEnabled = intForm[enabledField];
    const prevRule = intForm.gatewayRules[gatewayId];
    const nextRule = { ...prevRule, enabled: nextEnabled };
    const label = GATEWAY_METADATA[gatewayId]?.label || gatewayId;

    setIntForm((prev) => ({
      ...prev,
      [enabledField]: nextEnabled,
      gatewayRules: {
        ...prev.gatewayRules,
        [gatewayId]: nextRule,
      },
    }));
    setTogglingGatewayKey(`${gatewayId}:enabled`);
    try {
      const updated = await updateAdminIntegrations(token, {
        [enabledField]: nextEnabled,
        gatewayRules: { [gatewayId]: nextRule },
      });
      setIntegrations(updated);
      syncGatewayFlagsFromSummary(updated);
      notify(
        'ok',
        nextEnabled
          ? `${label} turned ON and saved.`
          : `${label} turned OFF and saved.`
      );
      onCatalogUpdated();
    } catch (err) {
      setIntForm((prev) => ({
        ...prev,
        [enabledField]: prevEnabled,
        gatewayRules: {
          ...prev.gatewayRules,
          [gatewayId]: prevRule,
        },
      }));
      notify(
        'err',
        err instanceof Error ? err.message : `Failed to update ${label}.`
      );
    } finally {
      setTogglingGatewayKey(null);
    }
  };

  const handleToggleGatewayCapability = async (
    gatewayId: PaymentGatewayId,
    field: 'supportsMobileMoney' | 'supportsCard',
    nextVal: boolean
  ) => {
    if (!isSuperAdmin) {
      notify('err', 'Only Super Admin can change payment gateway settings.');
      return;
    }
    const prevRule = intForm.gatewayRules[gatewayId];
    const nextRule = { ...prevRule, [field]: nextVal };
    const label = GATEWAY_METADATA[gatewayId]?.label || gatewayId;
    const fieldLabel = field === 'supportsMobileMoney' ? 'Mobile Money' : 'Card';

    updateGatewayRule(gatewayId, { [field]: nextVal });
    setTogglingGatewayKey(`${gatewayId}:${field}`);
    try {
      const updated = await updateAdminIntegrations(token, {
        gatewayRules: { [gatewayId]: nextRule },
      });
      setIntegrations(updated);
      syncGatewayFlagsFromSummary(updated);
      notify('ok', `${label} · ${fieldLabel} ${nextVal ? 'enabled' : 'disabled'}.`);
      onCatalogUpdated();
    } catch (err) {
      updateGatewayRule(gatewayId, { [field]: prevRule[field] });
      notify(
        'err',
        err instanceof Error ? err.message : `Failed to update ${label} ${fieldLabel}.`
      );
    } finally {
      setTogglingGatewayKey(null);
    }
  };

  const handleToggleWhatsappEnabled = async (nextEnabled: boolean) => {
    if (!isSuperAdmin) {
      notify('err', 'Only Super Admin can change payment gateway settings.');
      return;
    }
    const prevEnabled = intForm.whatsappEnabled;
    setIntForm((prev) => ({ ...prev, whatsappEnabled: nextEnabled }));
    setTogglingGatewayKey('whatsapp:enabled');
    try {
      const updated = await updateAdminIntegrations(token, {
        whatsappEnabled: nextEnabled,
      });
      setIntegrations(updated);
      syncGatewayFlagsFromSummary(updated);
      notify(
        'ok',
        nextEnabled
          ? 'WhatsApp Manual Checkout turned ON.'
          : 'WhatsApp Manual Checkout turned OFF.'
      );
      onCatalogUpdated();
    } catch (err) {
      setIntForm((prev) => ({ ...prev, whatsappEnabled: prevEnabled }));
      notify(
        'err',
        err instanceof Error ? err.message : 'Failed to update WhatsApp checkout setting.'
      );
    } finally {
      setTogglingGatewayKey(null);
    }
  };

  const buildIntegrationsPayload = (): Record<string, unknown> => {
    const payload: Record<string, unknown> = {
      palmpesaEnabled: intForm.palmpesaEnabled,
      azampayEnabled: intForm.azampayEnabled,
      selcomEnabled: intForm.selcomEnabled,
      flutterwaveEnabled: intForm.flutterwaveEnabled,
      stripeEnabled: intForm.stripeEnabled,
      paypalEnabled: intForm.paypalEnabled,
      whatsappMerchantPhone: intForm.whatsappMerchantPhone.trim(),
      whatsappEnabled: intForm.whatsappEnabled,
      gatewayRules: {
        palmpesa: { ...intForm.gatewayRules.palmpesa, enabled: intForm.palmpesaEnabled },
        azampay: { ...intForm.gatewayRules.azampay, enabled: intForm.azampayEnabled },
        selcom: { ...intForm.gatewayRules.selcom, enabled: intForm.selcomEnabled },
        flutterwave: { ...intForm.gatewayRules.flutterwave, enabled: intForm.flutterwaveEnabled },
        stripe: { ...intForm.gatewayRules.stripe, enabled: intForm.stripeEnabled },
        paypal: { ...intForm.gatewayRules.paypal, enabled: intForm.paypalEnabled },
      },
      vpsHostingEnabled: intForm.vpsHostingEnabled,
      vpsHost: intForm.vpsHost.trim(),
      vpsAgentUrl: intForm.vpsAgentUrl.trim(),
      vpsDockerImage: intForm.vpsDockerImage.trim() || 'node:22-alpine',
      cloudflareZoneId: intForm.cloudflareZoneId.trim(),
      hostingBaseDomain:
        intForm.wildcardDomain.trim() || intForm.hostingBaseDomain.trim() || activePublishDomain,
      cpanelHost: intForm.cpanelHost.trim(),
      cpanelUsername: intForm.cpanelUsername.trim(),
      supportEmail: intForm.supportEmail.trim(),
      primaryDomain: intForm.primaryDomain.trim(),
      wildcardDomain:
        intForm.wildcardDomain.trim() || intForm.hostingBaseDomain.trim() || activePublishDomain,
    };
    if (intForm.palmpesaKey.trim()) payload.palmpesaKey = intForm.palmpesaKey.trim();
    if (intForm.palmpesaSigningSecret.trim()) {
      payload.palmpesaSigningSecret = intForm.palmpesaSigningSecret.trim();
    }
    if (intForm.azampayKey.trim()) payload.azampayKey = intForm.azampayKey.trim();
    if (intForm.selcomKey.trim()) payload.selcomKey = intForm.selcomKey.trim();
    if (intForm.flutterwaveKey.trim()) payload.flutterwaveKey = intForm.flutterwaveKey.trim();
    if (intForm.stripeKey.trim()) payload.stripeKey = intForm.stripeKey.trim();
    if (intForm.paypalKey.trim()) payload.paypalKey = intForm.paypalKey.trim();
    if (intForm.vpsAgentSecret.trim()) payload.vpsAgentSecret = intForm.vpsAgentSecret.trim();
    if (intForm.cloudflareToken.trim()) payload.cloudflareToken = intForm.cloudflareToken.trim();
    if (intForm.githubClientId.trim()) payload.githubClientId = intForm.githubClientId.trim();
    if (intForm.githubOauthSecret.trim()) {
      if (intForm.githubOauthSecret.includes(':')) {
        payload.githubOauth = intForm.githubOauthSecret.trim();
      } else {
        payload.githubClientSecret = intForm.githubOauthSecret.trim();
      }
    }
    if (intForm.googleClientId.trim()) payload.googleClientId = intForm.googleClientId.trim();
    if (intForm.googleClientSecret.trim()) {
      payload.googleClientSecret = intForm.googleClientSecret.trim();
    }
    if (intForm.supabaseOauthSecret.trim()) payload.supabaseOauth = intForm.supabaseOauthSecret.trim();
    if (intForm.cpanelToken.trim()) payload.cpanelToken = intForm.cpanelToken.trim();
    if (intForm.resendKey.trim()) payload.resendKey = intForm.resendKey.trim();
    return payload;
  };

  const resetSecretInputs = () => {
    setAiForm((prev) => ({
      ...prev,
      apiKeyOverride: '',
      openrouterApiKey: '',
      deepseekApiKey: '',
      groqApiKey: '',
    }));
    setIntForm((prev) => ({
      ...prev,
      palmpesaKey: '',
      palmpesaSigningSecret: '',
      azampayKey: '',
      selcomKey: '',
      flutterwaveKey: '',
      stripeKey: '',
      paypalKey: '',
      vpsAgentSecret: '',
      cloudflareToken: '',
      githubOauthSecret: '',
      googleClientSecret: '',
      supabaseOauthSecret: '',
      cpanelToken: '',
      resendKey: '',
    }));
  };

  const handleSaveIntegrations = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingIntegrations(true);
    try {
      const updated = await updateAdminIntegrations(token, buildIntegrationsPayload());
      setIntegrations(updated);
      syncGatewayFlagsFromSummary(updated);
      resetSecretInputs();
      notify('ok', 'Payment gateways, hosting tokens & platform settings saved.');
      onCatalogUpdated();
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save integrations.');
    } finally {
      setSavingIntegrations(false);
    }
  };

  const handleSaveAllApis = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAllApis(true);
    try {
      const [updatedAi, updatedInt] = await Promise.all([
        updateAdminAIConfig(token, {
          activeModel: aiForm.activeModel,
          fallbackModel: aiForm.fallbackModel,
          freeTierModel: aiForm.freeTierModel,
          proTierModel: aiForm.proTierModel,
          architectModel: aiForm.architectModel,
          coderModel: aiForm.coderModel,
          debuggerModel: aiForm.debuggerModel,
          multiAgentEnabled: aiForm.multiAgentEnabled,
          defaultWatermarkEnabled: aiForm.defaultWatermarkEnabled,
          maxTokensPerRequest: aiForm.maxTokensPerRequest,
          dailyFreeCredits: aiForm.dailyFreeCredits,
          maintenanceMode: aiForm.maintenanceMode,
          apiKeyOverride: aiForm.apiKeyOverride.trim() || undefined,
          openrouterApiKey: aiForm.openrouterApiKey.trim() || undefined,
          deepseekApiKey: aiForm.deepseekApiKey.trim() || undefined,
          groqApiKey: aiForm.groqApiKey.trim() || undefined,
        }),
        updateAdminIntegrations(token, buildIntegrationsPayload()),
      ]);
      setAiConfig(updatedAi);
      setIntegrations(updatedInt);
      syncGatewayFlagsFromSummary(updatedInt);
      resetSecretInputs();
      notify('ok', 'All AI, Payment, Hosting, OAuth & Platform APIs saved securely.');
      onCatalogUpdated();
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save API settings.');
    } finally {
      setSavingAllApis(false);
    }
  };

  const handleSaveDomainSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDomains(true);
    try {
      const updated = await updateAdminDomains(token, {
        studioDomain: domainForm.studioDomain.trim(),
        publishDomain: domainForm.publishDomain.trim(),
        supportEmail: domainForm.supportEmail.trim(),
      });
      setDomainMgmt(updated);
      setDomainForm({
        studioDomain: updated.config.studioDomain,
        publishDomain: updated.config.publishDomain,
        supportEmail: updated.config.supportEmail,
      });
      notify('ok', 'Selvix AI Builder & Published Projects domains updated live across platform.');
      onCatalogUpdated();
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save domain settings.');
    } finally {
      setSavingDomains(false);
    }
  };

  const handleCheckDomainHealth = async (targetCustom?: string) => {
    setCheckingDomains(true);
    try {
      const custom = (targetCustom ?? customCheckDomain).trim();
      const res = await checkAdminDomainHealth(token, custom || undefined);
      setDomainChecks(res.checks);
      notify(
        'ok',
        custom
          ? `Checked DNS & SSL status for ${res.checks.map((c) => c.domain).join(', ')}.`
          : 'Completed DNS connection & SSL certificate status checks.'
      );
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Domain inspection failed.');
    } finally {
      setCheckingDomains(false);
    }
  };

  const handleCopyDnsValue = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedDnsId(id);
      setTimeout(() => {
        setCopiedDnsId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      notify('err', 'Could not copy DNS value to clipboard.');
    }
  };

  const handleClearAISecret = async (
    flag: 'clearApiKeyOverride' | 'clearOpenrouterKey' | 'clearDeepseekKey' | 'clearGroqKey',
    label: string
  ) => {
    try {
      const updated = await updateAdminAIConfig(token, { [flag]: true });
      setAiConfig(updated);
      notify('ok', `${label} override cleared from database.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : `Failed to clear ${label}.`);
    }
  };

  const handleClearIntegrationSecret = async (clearFlag: string, label: string) => {
    try {
      const updated = await updateAdminIntegrations(token, { [clearFlag]: true });
      setIntegrations(updated);
      notify('ok', `${label} cleared from database.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : `Failed to clear ${label}.`);
    }
  };

  const handleTestAIProvider = async (provider: 'gemini' | 'openrouter' | 'deepseek' | 'groq') => {
    setTestingProviderKey(`ai:${provider}`);
    try {
      const res = await testAdminAIProvider(token, provider);
      setProviderTestResults((prev) => ({
        ...prev,
        [`ai:${provider}`]: {
          ok: true,
          text: `${res.detail || 'Connected'} (${res.latencyMs ?? 0}ms)`,
        },
      }));
    } catch (err) {
      setProviderTestResults((prev) => ({
        ...prev,
        [`ai:${provider}`]: {
          ok: false,
          text: err instanceof Error ? err.message : 'Connection failed.',
        },
      }));
    } finally {
      setTestingProviderKey(null);
    }
  };

  const handleTestIntegrationProvider = async (
    provider: 'selvix_vps' | 'cloudflare' | 'stripe' | 'flutterwave' | 'resend'
  ) => {
    setTestingProviderKey(`int:${provider}`);
    try {
      const res = await testAdminIntegration(token, provider);
      setProviderTestResults((prev) => ({
        ...prev,
        [`int:${provider}`]: {
          ok: true,
          text: `${res.detail || 'Connected'} (${res.latencyMs ?? 0}ms)`,
        },
      }));
    } catch (err) {
      setProviderTestResults((prev) => ({
        ...prev,
        [`int:${provider}`]: {
          ok: false,
          text: err instanceof Error ? err.message : 'Connection failed.',
        },
      }));
    } finally {
      setTestingProviderKey(null);
    }
  };

  const handleTransactionStatus = async (id: number, status: 'completed' | 'failed') => {
    try {
      await updateAdminTransactionStatus(token, id, status);
      notify('ok', `Transaction #${id} marked ${status}.`);
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to update transaction.');
    }
  };

  const handleTestAI = async () => {
    setTestingAI(true);
    setAiTestResult(null);
    try {
      const res = await testAdminAIConfig(token);
      setAiTestResult(
        `Connected (${res.model}) in ${res.latencyMs}ms · Reply: "${res.reply}"`
      );
    } catch (err) {
      setAiTestResult(
        `Error: ${err instanceof Error ? err.message : 'Connection failed.'}`
      );
    } finally {
      setTestingAI(false);
    }
  };

  const handleSignOut = async () => {
    await logoutAdmin(token);
    onUnauthorized();
  };

  const handleSaveReferralSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingReferrals(true);
    try {
      const updated = await updateAdminReferralSettings(token, referralSettings);
      setReferralSettings(updated);
      notify('ok', 'Referral offer settings updated live across SELVIX AI.');
      onCatalogUpdated();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save referral settings.');
    } finally {
      setSavingReferrals(false);
    }
  };

  const handleReferralStatusChange = async (
    id: number,
    status: 'blocked' | 'pending' | 'rewarded'
  ) => {
    try {
      const updated = await updateAdminReferralStatus(token, id, status);
      setReferralsList((prev) => prev.map((r) => (r.id === id ? updated : r)));
      notify('ok', `Referral #${id} status updated to ${status}.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to update referral.');
    }
  };

  const handleSaveLegalDoc = async () => {
    const form = legalForms[activeLegalDocId];
    if (!form.title.trim() || !form.contentMarkdown.trim()) {
      notify('err', 'Title and document content cannot be empty.');
      return;
    }
    setSavingLegalDoc(true);
    try {
      const saved: LegalDocumentDTO = await updateAdminLegalDocument(token, activeLegalDocId, {
        title: form.title.trim(),
        subtitle: form.subtitle.trim(),
        lastUpdatedLabel: form.lastUpdatedLabel.trim() || 'December 2026',
        contentMarkdown: form.contentMarkdown,
      });
      setLegalDocs((prev) => ({ ...prev, [activeLegalDocId]: saved }));
      setLegalForms((prev) => ({
        ...prev,
        [activeLegalDocId]: {
          title: saved.title,
          subtitle: saved.subtitle,
          lastUpdatedLabel: saved.lastUpdatedLabel,
          contentMarkdown: saved.contentMarkdown,
        },
      }));
      onCatalogUpdated();
      notify(
        'ok',
        `${activeLegalDocId === 'privacy' ? 'Privacy Policy' : 'Terms of Service'} saved and published live.`
      );
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save legal document.');
    } finally {
      setSavingLegalDoc(false);
    }
  };

  const handleResetLegalDoc = async () => {
    setResettingLegalDoc(true);
    try {
      const restored = await resetAdminLegalDocument(token, activeLegalDocId);
      setLegalDocs((prev) => ({ ...prev, [activeLegalDocId]: restored }));
      setLegalForms((prev) => ({
        ...prev,
        [activeLegalDocId]: {
          title: restored.title,
          subtitle: restored.subtitle,
          lastUpdatedLabel: restored.lastUpdatedLabel,
          contentMarkdown: restored.contentMarkdown,
        },
      }));
      setConfirmResetLegal(false);
      onCatalogUpdated();
      notify(
        'ok',
        `${activeLegalDocId === 'privacy' ? 'Privacy Policy' : 'Terms of Service'} restored to default template.`
      );
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to reset legal document.');
    } finally {
      setResettingLegalDoc(false);
    }
  };

  const resetStoryEditor = () => {
    setEditingStoryId(null);
    setStoryForm({
      id: '',
      company: '',
      headline: '',
      summary: '',
      beforeText: '',
      outcomeText: '',
      imageUrl: '',
      metrics: [{ value: '', label: '' }],
      isFeatured: false,
      isActive: true,
      sortOrder: storiesList.length,
    });
  };

  const startEditStory = (story: CustomerStoryDTO) => {
    setEditingStoryId(story.id);
    setStoryForm({
      id: story.id,
      company: story.company,
      headline: story.headline,
      summary: story.summary,
      beforeText: story.beforeText,
      outcomeText: story.outcomeText,
      imageUrl: story.imageUrl,
      metrics: story.metrics.length > 0 ? [...story.metrics] : [{ value: '', label: '' }],
      isFeatured: story.isFeatured,
      isActive: story.isActive,
      sortOrder: story.sortOrder,
    });
  };

  const handleStoryImageUpload = async (file: File) => {
    try {
      const dataUrl = await compressTemplateImage(file);
      setStoryForm((prev) => ({ ...prev, imageUrl: dataUrl }));
      notify('ok', 'Story image uploaded cleanly.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Story image upload failed.');
    }
  };

  const handleSaveStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storyForm.company.trim() || !storyForm.summary.trim()) {
      notify('err', 'Company name and story summary are required.');
      return;
    }
    setSavingStory(true);
    try {
      const cleanedMetrics = storyForm.metrics
        .map((m) => ({ value: m.value.trim(), label: m.label.trim() }))
        .filter((m) => m.value && m.label);
      const saved = await saveAdminCustomerStoryApi(token, {
        id: editingStoryId || storyForm.id.trim() || undefined,
        company: storyForm.company.trim(),
        headline: storyForm.headline.trim(),
        summary: storyForm.summary.trim(),
        beforeText: storyForm.beforeText.trim(),
        outcomeText: storyForm.outcomeText.trim(),
        imageUrl: storyForm.imageUrl.trim(),
        metrics: cleanedMetrics,
        isFeatured: storyForm.isFeatured,
        isActive: storyForm.isActive,
        sortOrder: Number(storyForm.sortOrder) || 0,
      });
      const updatedList = await fetchAdminCustomerStories(token);
      setStoriesList(updatedList);
      startEditStory(saved);
      onCatalogUpdated();
      notify('ok', `Customer story "${saved.company}" published live.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save customer story.');
    } finally {
      setSavingStory(false);
    }
  };

  const handleDeleteStory = async (story: CustomerStoryDTO) => {
    setDeletingStoryId(story.id);
    try {
      await deleteAdminCustomerStoryApi(token, story.id);
      const updatedList = await fetchAdminCustomerStories(token);
      setStoriesList(updatedList);
      if (editingStoryId === story.id) {
        resetStoryEditor();
      }
      onCatalogUpdated();
      notify('ok', `Story "${story.company}" deleted.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to delete story.');
    } finally {
      setDeletingStoryId(null);
    }
  };

  const handleRestoreDefaultStories = async () => {
    setRestoringStories(true);
    try {
      const restored = await restoreAdminCustomerStoriesApi(token);
      setStoriesList(restored);
      onCatalogUpdated();
      notify('ok', 'Default Proof in Production stories restored.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to restore default stories.');
    } finally {
      setRestoringStories(false);
    }
  };

  const resetWsIntEditor = () => {
    setEditingWsIntId(null);
    setWsIntForm({
      id: '',
      name: '',
      category: 'Developer',
      authType: 'api_key',
      googleService: '',
      description: '',
      logoUrl: '',
      brandColor: '#0B57D0',
      apiKeyLabel: 'API Key',
      apiKeyPlaceholder: 'Paste your API key...',
      docsUrl: '',
      termsUrl: '',
      pricingUrl: '',
      providerRulesUrl: '',
      credentialsUrl: '',
      createdByLabel: '',
      createdByUrl: '',
      limitationsText: '',
      usesCredits: false,
      supportsEnvironment: false,
      isRecommended: true,
      isFeatured: false,
      isActive: true,
      sortOrder: workspaceIntList.length,
    });
  };

  const startEditWsInt = (item: WorkspaceIntegrationCatalogItemDTO) => {
    setEditingWsIntId(item.id);
    setWsIntForm({
      id: item.id,
      name: item.name,
      category: item.category,
      authType: item.authType,
      googleService: item.googleService ?? '',
      description: item.description,
      logoUrl: item.logoUrl,
      brandColor: item.brandColor || '#0B57D0',
      apiKeyLabel: item.apiKeyLabel || 'API Key',
      apiKeyPlaceholder: item.apiKeyPlaceholder || 'Paste your API key...',
      docsUrl: item.docsUrl || '',
      termsUrl: item.termsUrl || '',
      pricingUrl: item.pricingUrl || '',
      providerRulesUrl: item.providerRulesUrl || '',
      credentialsUrl: item.credentialsUrl || '',
      createdByLabel: item.createdByLabel || '',
      createdByUrl: item.createdByUrl || '',
      limitationsText: item.limitationsText || '',
      usesCredits: Boolean(item.usesCredits),
      supportsEnvironment: Boolean(item.supportsEnvironment),
      isRecommended: item.isRecommended,
      isFeatured: item.isFeatured,
      isActive: item.isActive,
      sortOrder: item.sortOrder,
    });
  };

  const handleWsIntLogoUpload = async (file: File) => {
    try {
      const dataUrl = await compressBrandLogoImage(file);
      setWsIntForm((prev) => ({ ...prev, logoUrl: dataUrl }));
      notify('ok', 'Connector logo uploaded cleanly.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Connector logo upload failed.');
    }
  };

  const handleSaveWsInt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsIntForm.name.trim()) {
      notify('err', 'Integration name is required.');
      return;
    }
    setSavingWsInt(true);
    try {
      const saved = await saveAdminWorkspaceIntegrationApi(token, {
        id: editingWsIntId || wsIntForm.id.trim() || undefined,
        name: wsIntForm.name.trim(),
        category: wsIntForm.category.trim() || 'Developer',
        authType: wsIntForm.authType,
        googleService:
          wsIntForm.authType === 'google_oauth' && wsIntForm.googleService
            ? wsIntForm.googleService
            : null,
        description: wsIntForm.description.trim(),
        logoUrl: wsIntForm.logoUrl.trim(),
        brandColor: wsIntForm.brandColor.trim() || '#0B57D0',
        apiKeyLabel: wsIntForm.apiKeyLabel.trim() || 'API Key',
        apiKeyPlaceholder: wsIntForm.apiKeyPlaceholder.trim() || 'Paste your API key...',
        docsUrl: wsIntForm.docsUrl.trim(),
        termsUrl: wsIntForm.termsUrl.trim(),
        pricingUrl: wsIntForm.pricingUrl.trim(),
        providerRulesUrl: wsIntForm.providerRulesUrl.trim(),
        credentialsUrl: wsIntForm.credentialsUrl.trim(),
        createdByLabel: wsIntForm.createdByLabel.trim(),
        createdByUrl: wsIntForm.createdByUrl.trim(),
        limitationsText: wsIntForm.limitationsText.trim(),
        usesCredits: wsIntForm.usesCredits,
        supportsEnvironment: wsIntForm.supportsEnvironment,
        isRecommended: wsIntForm.isRecommended,
        isFeatured: wsIntForm.isFeatured,
        isActive: wsIntForm.isActive,
        sortOrder: Number(wsIntForm.sortOrder) || 0,
      });
      const updated = await fetchAdminWorkspaceIntegrations(token);
      setWorkspaceIntList(updated);
      startEditWsInt(saved);
      notify('ok', `Integration "${saved.name}" saved to user catalog.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save integration.');
    } finally {
      setSavingWsInt(false);
    }
  };

  const handleDeleteWsInt = async (item: WorkspaceIntegrationCatalogItemDTO) => {
    setDeletingWsIntId(item.id);
    try {
      await deleteAdminWorkspaceIntegrationApi(token, item.id);
      const updated = await fetchAdminWorkspaceIntegrations(token);
      setWorkspaceIntList(updated);
      if (editingWsIntId === item.id) {
        resetWsIntEditor();
      }
      notify('ok', `Integration "${item.name}" removed.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to remove integration.');
    } finally {
      setDeletingWsIntId(null);
    }
  };

  const handleRestoreWsInts = async () => {
    setRestoringWsInt(true);
    try {
      const restored = await restoreAdminWorkspaceIntegrationsApi(token);
      setWorkspaceIntList(restored);
      notify('ok', 'Default user integrations restored.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to restore default integrations.');
    } finally {
      setRestoringWsInt(false);
    }
  };

  const resetSolutionEditor = () => {
    setEditingSolutionSlug(null);
    setSolutionForm(createEmptySolutionDraft(solutionsList.length));
  };

  const startEditSolution = (page: SolutionPageDTO) => {
    setEditingSolutionSlug(page.slug);
    setSolutionForm(cloneSolutionDraft(page));
  };

  const handleSolutionImageUpload = async (
    file: File,
    onDone: (dataUrl: string) => void,
    logoMode = false
  ) => {
    try {
      const dataUrl = logoMode
        ? await compressBrandLogoImage(file)
        : await compressTemplateImage(file);
      onDone(dataUrl);
      notify('ok', 'Solution image uploaded cleanly. Remember to save page changes.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Solution image upload failed.');
    }
  };

  const handleSaveSolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!solutionForm.menuLabel.trim() || !solutionForm.heroTitle.trim()) {
      notify('err', 'Menu label and Hero title are required.');
      return;
    }
    setSavingSolution(true);
    try {
      const payload: SolutionPageDTO = {
        ...solutionForm,
        slug:
          solutionForm.slug.trim() ||
          solutionForm.menuLabel
            .toLowerCase()
            .replace(/[^a-z0-9-]+/g, '-')
            .replace(/^-+|-+$/g, '') ||
          `solution-${Date.now().toString(36)}`,
        menuLabel: solutionForm.menuLabel.trim(),
        menuDescription: solutionForm.menuDescription.trim(),
        heroBadge: solutionForm.heroBadge.trim(),
        heroTitle: solutionForm.heroTitle.trim(),
        heroSubtitle: solutionForm.heroSubtitle.trim(),
        primaryCtaText: solutionForm.primaryCtaText.trim() || 'Get started',
        secondaryCtaText: solutionForm.secondaryCtaText.trim() || 'Book a demo',
        trustedHeading: solutionForm.trustedHeading.trim(),
        trustedCompanies: solutionForm.trustedCompanies
          .map((c, idx) => ({
            id: c.id || `c-${idx + 1}`,
            name: c.name.trim(),
            glyph: (c.glyph || '').trim(),
            logoUrl: (c.logoUrl || '').trim(),
          }))
          .filter((c) => c.name || c.logoUrl),
        showcaseCards: solutionForm.showcaseCards
          .map((card, idx) => ({
            id: card.id || `card-${idx + 1}`,
            title: card.title.trim(),
            description: card.description.trim(),
            imageUrl: (card.imageUrl || '').trim(),
            promptTemplate: (card.promptTemplate || '').trim(),
            mockupVariant: card.mockupVariant || 'renewal-radar',
          }))
          .filter((card) => card.title),
        securityItems: solutionForm.securityItems
          .map((sec, idx) => ({
            id: sec.id || `sec-${idx + 1}`,
            icon: sec.icon || 'lock',
            title: sec.title.trim(),
            description: sec.description.trim(),
            imageUrl: (sec.imageUrl || '').trim(),
          }))
          .filter((sec) => sec.title),
      };
      const saved = await saveAdminSolutionPageApi(
        token,
        payload,
        editingSolutionSlug || undefined
      );
      const updated = await fetchAdminSolutions(token);
      setSolutionsList(updated);
      startEditSolution(saved);
      onCatalogUpdated();
      notify('ok', `Solution page "${saved.menuLabel}" saved and published.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save solution page.');
    } finally {
      setSavingSolution(false);
    }
  };

  const handleDeleteSolution = async (page: SolutionPageDTO) => {
    setDeletingSolutionSlug(page.slug);
    try {
      await deleteAdminSolutionPageApi(token, page.slug);
      const updated = await fetchAdminSolutions(token);
      setSolutionsList(updated);
      if (editingSolutionSlug === page.slug) {
        if (updated.length > 0) {
          startEditSolution(updated[0]);
        } else {
          resetSolutionEditor();
        }
      }
      onCatalogUpdated();
      notify('ok', `Solution page "${page.menuLabel}" deleted.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to delete solution page.');
    } finally {
      setDeletingSolutionSlug(null);
    }
  };

  const handleRestoreDefaultSolutions = async () => {
    setRestoringSolutions(true);
    try {
      const restored = await restoreAdminSolutionsApi(token);
      setSolutionsList(restored);
      if (restored.length > 0) {
        startEditSolution(restored[0]);
      }
      onCatalogUpdated();
      notify('ok', 'Default Solutions pages restored.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to restore default Solutions pages.');
    } finally {
      setRestoringSolutions(false);
    }
  };

  const handleMarqueeLogoUpload = async (index: number, file: File) => {
    try {
      const dataUrl = await compressBrandLogoImage(file);
      setMarqueeForm((prev) => ({
        ...prev,
        brands: prev.brands.map((item, i) => (i === index ? { ...item, logoUrl: dataUrl } : item)),
      }));
      notify('ok', 'Company logo uploaded. Click "Save & Publish Marquee" to apply live.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Logo upload failed.');
    }
  };

  const handleAddMarqueeCompany = () => {
    const newId = `company-${Date.now().toString(36)}`;
    setMarqueeForm((prev) => ({
      ...prev,
      brands: [
        ...prev.brands,
        {
          id: newId,
          name: 'New Company',
          glyph: newId,
          logoUrl: '',
          isActive: true,
          sortOrder: prev.brands.length,
        },
      ],
    }));
  };

  const handleMoveMarqueeCompany = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= marqueeForm.brands.length) return;
    setMarqueeForm((prev) => {
      const next = [...prev.brands];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return {
        ...prev,
        brands: next.map((b, idx) => ({ ...b, sortOrder: idx })),
      };
    });
  };

  const handleSaveMarquee = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedBrands: LandingMarqueeBrandDTO[] = marqueeForm.brands
      .map((b, idx) => ({
        ...b,
        name: b.name.trim(),
        glyph: (b.glyph || b.id || '').trim(),
        logoUrl: (b.logoUrl || '').trim(),
        sortOrder: idx,
      }))
      .filter((b) => b.name || b.logoUrl);

    if (cleanedBrands.length === 0) {
      notify('err', 'Please include at least one company in the scrolling marquee.');
      return;
    }

    setSavingMarquee(true);
    try {
      const saved = await saveAdminLandingMarqueeApi(token, {
        heading: marqueeForm.heading.trim() || DEFAULT_LANDING_MARQUEE.heading,
        brands: cleanedBrands,
      });
      setMarqueeForm({
        heading: saved.heading,
        brands: saved.brands,
        updatedBy: saved.updatedBy ?? null,
        updatedAt: saved.updatedAt ?? null,
      });
      onCatalogUpdated();
      notify('ok', `Scrolling marquee updated live with ${saved.brands.length} companies.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save scrolling marquee.');
    } finally {
      setSavingMarquee(false);
    }
  };

  const handleRestoreMarquee = async () => {
    setRestoringMarquee(true);
    try {
      const restored = await restoreAdminLandingMarqueeApi(token);
      setMarqueeForm({
        heading: restored.heading,
        brands: restored.brands,
        updatedBy: restored.updatedBy ?? null,
        updatedAt: restored.updatedAt ?? null,
      });
      onCatalogUpdated();
      notify('ok', 'Default scrolling marquee companies restored.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to restore default marquee.');
    } finally {
      setRestoringMarquee(false);
    }
  };

  const handleStackLogoUpload = async (index: number, file: File) => {
    try {
      const dataUrl = await compressBrandLogoImage(file);
      setStackForm((prev) => ({
        ...prev,
        items: prev.items.map((item, i) => (i === index ? { ...item, logoUrl: dataUrl } : item)),
      }));
      notify('ok', 'Logo uploaded cleanly. Click "Save & Publish Stack Cards" to go live.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Logo upload failed.');
    }
  };

  const handleAddStackCard = () => {
    const idx = stackForm.items.length;
    const accents: LandingStackAccentTheme[] = [
      'sky',
      'violet',
      'indigo',
      'mint',
      'lavender',
      'azure',
      'rose',
      'cyan',
      'cobalt',
    ];
    const newId = `stack-${Date.now().toString(36)}`;
    setStackForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: newId,
          name: 'New Integration',
          subtitle: 'Platform Module',
          badgeText: 'Ready to Use',
          badgeTone: 'ready',
          iconKey: 'gemini',
          logoUrl: '',
          accentTheme: accents[idx % accents.length],
          targetAction: 'capabilities',
          isActive: true,
          sortOrder: idx,
        },
      ],
    }));
  };

  const handleMoveStackCard = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= stackForm.items.length) return;
    setStackForm((prev) => {
      const next = [...prev.items];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return {
        ...prev,
        items: next.map((item, i) => ({ ...item, sortOrder: i })),
      };
    });
  };

  const handleSaveStack = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedItems: LandingStackItemDTO[] = stackForm.items
      .map((item, idx) => ({
        ...item,
        name: item.name.trim(),
        subtitle: item.subtitle.trim(),
        badgeText:
          item.badgeText.trim() ||
          (item.badgeTone === 'available' ? 'Available' : 'Ready to Use'),
        iconKey: (item.iconKey || item.id || 'gemini').trim(),
        logoUrl: (item.logoUrl || '').trim(),
        sortOrder: idx,
      }))
      .filter((item) => item.name || item.logoUrl);

    if (cleanedItems.length === 0) {
      notify('err', 'Please include at least one integration card.');
      return;
    }

    setSavingStack(true);
    try {
      const saved = await saveAdminLandingStackApi(token, {
        heading: stackForm.heading.trim() || DEFAULT_LANDING_STACK.heading,
        subheading: stackForm.subheading.trim() || DEFAULT_LANDING_STACK.subheading,
        footerTitle: stackForm.footerTitle.trim() || DEFAULT_LANDING_STACK.footerTitle,
        footerSubtitle: stackForm.footerSubtitle.trim() || DEFAULT_LANDING_STACK.footerSubtitle,
        items: cleanedItems,
      });
      setStackForm({
        heading: saved.heading,
        subheading: saved.subheading,
        footerTitle: saved.footerTitle,
        footerSubtitle: saved.footerSubtitle,
        items: saved.items,
        updatedBy: saved.updatedBy ?? null,
        updatedAt: saved.updatedAt ?? null,
      });
      onCatalogUpdated();
      notify('ok', `Stack showcase updated live with ${saved.items.length} cards.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save stack showcase.');
    } finally {
      setSavingStack(false);
    }
  };

  const handleRestoreStack = async () => {
    setRestoringStack(true);
    try {
      const restored = await restoreAdminLandingStackApi(token);
      setStackForm({
        heading: restored.heading,
        subheading: restored.subheading,
        footerTitle: restored.footerTitle,
        footerSubtitle: restored.footerSubtitle,
        items: restored.items,
        updatedBy: restored.updatedBy ?? null,
        updatedAt: restored.updatedAt ?? null,
      });
      onCatalogUpdated();
      notify('ok', 'Default stack showcase cards restored.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to restore default stack cards.');
    } finally {
      setRestoringStack(false);
    }
  };

  const handleUploadEmailBannerImage = async (file: File) => {
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'].includes(file.type)) {
      notify('err', 'Tumia picha ya PNG, JPG, WEBP, au GIF pekee.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      notify('err', 'Ukubwa wa picha usizidi 4 MB.');
      return;
    }
    setUploadingEmailImg(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        if (file.type === 'image/gif') {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Imeshindwa kusoma faili ya picha.'));
          reader.readAsDataURL(file);
          return;
        }
        compressTemplateImage(file).then(resolve).catch(reject);
      });
      const res = await uploadAdminEmailImage(token, {
        dataUrl,
        mimeType: file.type === 'image/gif' ? 'image/gif' : 'image/jpeg',
      });
      setEmailComposeForm((p) => ({ ...p, imageUrl: res.url }));
      notify('ok', 'Picha imeambatanishwa na kupakiwa kwa mafanikio.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Imeshindwa kupakia picha.');
    } finally {
      setUploadingEmailImg(false);
    }
  };

  const handleToggleRecipientEmail = (email: string) => {
    const clean = email.trim().toLowerCase();
    setEmailComposeForm((p) => {
      const exists = p.selectedEmails.includes(clean);
      return {
        ...p,
        selectedEmails: exists
          ? p.selectedEmails.filter((item) => item !== clean)
          : [...p.selectedEmails, clean],
      };
    });
  };

  const handleAddCustomRecipientEmail = () => {
    const raw = emailComposeForm.customEmailInput.trim().toLowerCase();
    if (!raw || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
      notify('err', 'Weka anwani sahihi ya barua pepe.');
      return;
    }
    setEmailComposeForm((p) => ({
      ...p,
      selectedEmails: p.selectedEmails.includes(raw) ? p.selectedEmails : [...p.selectedEmails, raw],
      customEmailInput: '',
    }));
  };

  const handleSaveEmailBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEmailBranding(true);
    try {
      const saved = await updateAdminEmailBranding(token, emailBrandingForm);
      setEmailBrandingForm(saved);
      notify('ok', 'Social Media links na muonekano wa Email za Selvix zimehifadhiwa.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Imeshindwa kuhifadhi mipangilio ya Social Media.');
    } finally {
      setSavingEmailBranding(false);
    }
  };

  const handleSendManualNotificationEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailComposeForm.subject.trim() || !emailComposeForm.messageBody.trim()) {
      notify('err', 'Jaza Subject na Ujumbe wa email kwanza.');
      return;
    }
    if (
      emailComposeForm.recipientMode === 'selected' &&
      emailComposeForm.selectedEmails.length === 0
    ) {
      notify('err', 'Chagua angalau mtumiaji mmoja au weka email ya mpokeaji.');
      return;
    }
    setSendingManualEmail(true);
    try {
      const res = await sendAdminManualEmail(token, {
        subject: emailComposeForm.subject.trim(),
        heading: emailComposeForm.heading.trim() || emailComposeForm.subject.trim(),
        messageBody: emailComposeForm.messageBody.trim(),
        recipientMode: emailComposeForm.recipientMode,
        recipientEmails: emailComposeForm.selectedEmails,
        imageUrl: emailComposeForm.imageUrl.trim() || undefined,
        ctaLabel: emailComposeForm.ctaLabel.trim() || undefined,
        ctaUrl: emailComposeForm.ctaUrl.trim() || undefined,
      });
      setEmailCampaigns(res.campaigns);
      if (res.record.failedCount > 0 && res.errors.length > 0) {
        notify(
          res.record.sentCount > 0 ? 'ok' : 'err',
          `Imetumwa: ${res.record.sentCount}/${res.record.totalRecipients}. Hitilafu: ${res.errors[0]}`
        );
      } else {
        notify(
          'ok',
          `Email imetumwa kikamilifu kwa wapokeaji ${res.record.sentCount}/${res.record.totalRecipients}.`
        );
      }
      if (res.record.sentCount > 0) {
        setEmailComposeForm((p) => ({
          ...p,
          subject: '',
          heading: '',
          messageBody: '',
          imageUrl: '',
          ctaLabel: '',
          ctaUrl: '',
        }));
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Imeshindwa kutuma email.');
    } finally {
      setSendingManualEmail(false);
    }
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'executive', label: 'Executive Center', icon: Activity },
    { id: 'overview', label: 'Platform Overview', icon: BarChart3 },
    { id: 'user-intel', label: 'User Intelligence', icon: UserCog },
    { id: 'global-map', label: 'Global User Map', icon: MapIcon },
    { id: 'ai-ops', label: 'AI Ops & Costs', icon: Cpu },
    { id: 'ai-assistant', label: 'AI Admin Assistant', icon: Bot },
    { id: 'support-center', label: 'Support Center', icon: LifeBuoy },
    { id: 'security-ops', label: 'Security & RBAC', icon: ShieldAlert },
    { id: 'system-health', label: 'Server & Backups', icon: Server },
    { id: 'ssl-guide', label: 'Wildcard SSL (DNS-01)', icon: Lock },
    { id: 'coupons', label: 'Coupons & Codes', icon: Ticket },
    { id: 'analytics', label: 'Platform Analytics', icon: BarChart3 },
    { id: 'treasury', label: 'Selvix Treasury', icon: Coins },
    { id: 'users', label: 'Users & Credits', icon: Users },
    { id: 'deployments', label: 'Projects & Live Sites', icon: Rocket },
    { id: 'domains', label: 'Domain Management', icon: Globe },
    { id: 'in-app-notifications', label: 'In-App Notifications', icon: Bell },
    { id: 'notifications', label: 'Email & Social', icon: Mail },
    { id: 'watermark', label: 'Watermark Control', icon: BadgeCheck },
    { id: 'referrals', label: 'Referrals & Offers', icon: Gift },
    { id: 'templates', label: 'Templates & Images', icon: LayoutTemplate },
    { id: 'stories', label: 'Proof & Stories', icon: BookOpen },
    { id: 'marquee', label: 'Marquee Logos', icon: Sparkles },
    { id: 'stack', label: 'Stack Cards & Logos', icon: Boxes },
    { id: 'stack-logos', label: 'All Stacks Logos', icon: Code2 },
    { id: 'solutions', label: 'Solutions Pages', icon: Layers },
    { id: 'plans', label: 'Plans & Features', icon: CreditCard },
    { id: 'api-vault', label: 'All APIs & Vault', icon: KeyRound },
    { id: 'ai', label: 'Multi-Agent AI & Keys', icon: Cpu },
    { id: 'integrations', label: 'Gateways & Cloud', icon: Plug },
    { id: 'user-integrations', label: 'User Integrations', icon: Boxes },
    { id: 'legal', label: 'Privacy & Terms', icon: Scale },
    { id: 'security', label: 'Security & Audit Logs', icon: ShieldCheck },
    { id: 'nextsms', label: 'NextSMS & WhatsApp OTP', icon: MessageSquare },
  ];

  const isSuperAdmin = adminUser.role === 'super_admin';
  const canEditCatalog = adminUser.role === 'super_admin' || adminUser.role === 'admin';

  const roleAllowedNavItems = navItems.filter((item) => {
    if (isSuperAdmin) return true;
    if (adminUser.role === 'support') {
      return ['support-center', 'ai-assistant'].includes(item.id);
    }
    // admin: hide strictly Super Admin-only secret/security controls
    return !['api-vault', 'nextsms', 'security-ops'].includes(item.id);
  });

  const filteredNavItems = navSearch.trim()
    ? roleAllowedNavItems.filter((item) => item.label.toLowerCase().includes(navSearch.trim().toLowerCase()))
    : roleAllowedNavItems;
  const activeNavLabel = navItems.find((i) => i.id === activeTab)?.label ?? 'Dashboard';

  return (
    <div className="min-h-screen w-full flex flex-col bg-slate-50 dark:bg-[#070E21] text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract — Enterprise Deep Navy */}
      <header className="h-14 px-4 sm:px-6 border-b border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            className="hidden lg:inline-flex p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            title="Toggle sidebar"
            aria-label="Toggle sidebar"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
          <BrandLogo size={26} className="shrink-0" />
          <div className="flex items-center gap-2 min-w-0 text-xs sm:text-sm">
            <span className="font-display font-bold tracking-tight whitespace-nowrap text-slate-900 dark:text-white">
              SELVIX <span className="text-[#F59E0B]">SUPER ADMIN</span>
            </span>
            <span className="text-slate-300 dark:text-slate-600">/</span>
            <span className="text-[#1D4ED8] dark:text-[#22D3EE] font-semibold truncate">
              {activeNavLabel}
            </span>
            <span className="hidden md:inline text-slate-300 dark:text-slate-600">·</span>
            <span className="hidden md:inline text-slate-500 dark:text-slate-400 truncate text-xs">
              {ROLE_LABELS[adminUser.role]}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadAllAdminData}
            className="p-2 rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            title="Refresh admin data"
            aria-label="Refresh admin data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onBackToApp}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Builder App</span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Admin Sidebar Navigation */}
        <aside className={`${sidebarCollapsed ? 'lg:w-16' : 'lg:w-64'} border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-[#1D4ED8]/25 bg-white dark:bg-[#0B132B] p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-y-auto shrink-0 transition-all`}>
          {!sidebarCollapsed && (
            <div className="hidden lg:block relative mb-2">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder="Search admin modules..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070E21] text-[11px] text-slate-800 dark:text-slate-100"
              />
            </div>
          )}
          {filteredNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center ${sidebarCollapsed ? 'lg:justify-center' : 'gap-2.5'} px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1D4ED8] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#F59E0B]' : ''}`} />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-6">
          {feedback && (
            <div
              className={`rounded-xl border px-4 py-3 flex items-center gap-2.5 text-xs font-medium ${
                feedback.type === 'ok'
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                  : 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {loading && !overview ? (
            <div className="py-20 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#0B57D0]" />
              <span>Loading Selvix Admin Console...</span>
            </div>
          ) : (
            <>
              {/* 0. ENTERPRISE SUPER ADMIN MODULES */}
              {activeTab === 'executive' && (
                <AdminExecutiveDashboard
                  token={token}
                  onNavigateTab={(t) => setActiveTab(t as AdminTab)}
                  onNotify={notify}
                />
              )}
              {activeTab === 'user-intel' && (
                <AdminUserIntelligencePanel
                  token={token}
                  canEdit={canEditCatalog}
                  onNotify={notify}
                />
              )}
              {activeTab === 'global-map' && (
                <AdminGlobalMapPanel token={token} onNotify={notify} />
              )}
              {activeTab === 'ai-ops' && (
                <AdminAIOpsCostPanel
                  token={token}
                  canEdit={canEditCatalog}
                  onNotify={notify}
                />
              )}
              {activeTab === 'ai-assistant' && (
                <AdminAIAdminAssistantPanel
                  token={token}
                  onOpenAiSettings={() => setActiveTab('ai')}
                />
              )}
              {activeTab === 'support-center' && (
                <AdminSupportCenterPanel
                  token={token}
                  canEdit={true}
                  onNotify={notify}
                />
              )}
              {activeTab === 'security-ops' && (
                <AdminSecurityCenterPanel
                  token={token}
                  isSuperAdmin={isSuperAdmin}
                  onNotify={notify}
                  onOpenAuditLogs={() => setActiveTab('security')}
                />
              )}
              {activeTab === 'system-health' && (
                <AdminSystemHealthBackupPanel
                  token={token}
                  isSuperAdmin={isSuperAdmin}
                  canEdit={canEditCatalog}
                  onNotify={notify}
                />
              )}
              {activeTab === 'coupons' && (
                <AdminCouponsPanel
                  token={token}
                  canEdit={canEditCatalog}
                  onNotify={notify}
                />
              )}
              {activeTab === 'ssl-guide' && (
                <AdminWildcardSslGuidePanel token={token} onNotify={notify} />
              )}

              {/* 1. OVERVIEW TAB */}
              {activeTab === 'overview' && !overview && (
                <div className="max-w-3xl rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 flex items-center justify-between gap-4">
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    {loading ? 'Loading Platform Overview...' : 'Platform Overview data could not be loaded yet.'}
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadAllAdminData()}
                    className="px-3 py-1.5 rounded-lg bg-[#0B57D0] text-white text-xs font-semibold shrink-0"
                  >
                    Retry
                  </button>
                </div>
              )}
              {activeTab === 'overview' && overview && (
                <div className="max-w-6xl space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                      Platform Overview
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      PostgreSQL Row Level Security active · Live RBAC session verified
                    </p>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-1">
                      <div className="text-xs text-slate-500 dark:text-slate-400">Total Users</div>
                      <div className="text-2xl font-bold tabular-nums">{overview.totalUsers}</div>
                      <div className="text-[11px] text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {overview.activeUsers} active accounts
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-1">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        User Credits Pool
                      </div>
                      <div className="text-2xl font-bold tabular-nums text-orange-600 dark:text-orange-400">
                        {overview.totalCreditsPool.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Across all user balances
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-1">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Starter Templates
                      </div>
                      <div className="text-2xl font-bold tabular-nums">
                        {overview.activeTemplates}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {overview.totalPlans} active plan tiers
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-1">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Active Gemini Model
                      </div>
                      <div className="text-base font-mono font-bold truncate text-[#0B57D0] dark:text-[#60A5FA]">
                        {overview.aiConfig.activeModel}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        Key: {overview.aiConfig.maskedKey}
                      </div>
                    </div>
                  </div>

                  {/* Recent Audit Logs */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Recent Immutable Audit Events
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('security')}
                        className="text-xs font-semibold text-[#0B57D0] dark:text-[#60A5FA]"
                      >
                        View All →
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-[#070B14] text-slate-500 border-b border-slate-200 dark:border-white/10">
                          <tr>
                            <th className="py-2.5 px-4 font-semibold">Time</th>
                            <th className="py-2.5 px-4 font-semibold">Actor</th>
                            <th className="py-2.5 px-4 font-semibold">Action</th>
                            <th className="py-2.5 px-4 font-semibold">Target</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                          {overview.recentAudits.map((log) => (
                            <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                              <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                                {new Date(log.createdAt).toLocaleString()}
                              </td>
                              <td className="py-2.5 px-4">
                                <span className="font-medium text-slate-900 dark:text-white">
                                  {log.actorEmail}
                                </span>{' '}
                                <span className="text-[11px] text-slate-400">({log.actorRole})</span>
                              </td>
                              <td className="py-2.5 px-4 font-mono text-[11px] text-orange-600 dark:text-orange-400">
                                {log.action}
                              </td>
                              <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 truncate max-w-[220px]">
                                {log.targetType}: {log.targetId}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* 1B. ADMIN PLATFORM ANALYTICS TAB */}
              {activeTab === 'analytics' && !adminAnalytics && (
                <div className="max-w-3xl rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 flex items-center justify-between gap-4">
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    {loading ? 'Loading Platform Analytics...' : 'Platform Analytics data could not be loaded yet.'}
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadAllAdminData()}
                    className="px-3 py-1.5 rounded-lg bg-[#0B57D0] text-white text-xs font-semibold shrink-0"
                  >
                    Retry
                  </button>
                </div>
              )}
              {activeTab === 'analytics' && adminAnalytics && (
                <div className="max-w-6xl space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                        Admin Platform Analytics
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Server-verified PostgreSQL telemetry across registrations, AI tokens, deployments, and MRR.
                      </p>
                    </div>
                    <select
                      value={analyticsRange}
                      onChange={(e) => setAnalyticsRange(e.target.value as AnalyticsDateRange)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs font-semibold"
                    >
                      <option value="7d">Last 7 Days</option>
                      <option value="30d">Last 30 Days</option>
                      <option value="90d">Last 90 Days</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-4 space-y-1">
                      <div className="text-[11px] text-slate-500">Total / Active Users</div>
                      <div className="text-xl font-bold tabular-nums">
                        {adminAnalytics.totalUsers} /{' '}
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {adminAnalytics.activeUsers}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        +{adminAnalytics.newRegistrations} new registrations
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-4 space-y-1">
                      <div className="text-[11px] text-slate-500">Published Projects</div>
                      <div className="text-xl font-bold tabular-nums text-[#155EEF]">
                        {adminAnalytics.publishedProjects}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {adminAnalytics.projectsCreated} live bundles deployed
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-4 space-y-1">
                      <div className="text-[11px] text-slate-500">AI Generations &amp; API</div>
                      <div className="text-xl font-bold tabular-nums text-orange-600 dark:text-orange-400">
                        {adminAnalytics.aiGenerations.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        ~{adminAnalytics.apiUsageTokens.toLocaleString()} tokens consumed
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-4 space-y-1">
                      <div className="text-[11px] text-slate-500">Monthly Recurring Revenue</div>
                      <div className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        ${adminAnalytics.mrrUsd.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {adminAnalytics.totalReferralCreditsIssued.toLocaleString()} referral credits issued
                      </div>
                    </div>
                  </div>

                  <div className="grid lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-3">
                      <h2 className="text-sm font-bold">Platform Growth &amp; Tracked Visits</h2>
                      <div className="h-60 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={adminAnalytics.growthSeries}>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                            <YAxis tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Area
                              type="monotone"
                              dataKey="visits"
                              name="Tracked Visits"
                              stroke="#155EEF"
                              fill="#155EEF"
                              fillOpacity={0.18}
                            />
                            <Area
                              type="monotone"
                              dataKey="users"
                              name="Total Users"
                              stroke="#FF9500"
                              fill="#FF9500"
                              fillOpacity={0.12}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-3">
                      <h2 className="text-sm font-bold">Subscription Revenue by Plan</h2>
                      <div className="h-60 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={adminAnalytics.planBreakdown}>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                            <XAxis dataKey="plan" tick={{ fontSize: 11 }} />
                            <YAxis tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Bar dataKey="mrrUsd" name="MRR ($)" fill="#155EEF" radius={[6, 6, 0, 0]} />
                            <Bar dataKey="users" name="Subscribers" fill="#FF9500" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/10 text-sm font-bold">
                      Recent Published Deployments
                    </div>
                    {adminAnalytics.recentDeployments.length === 0 ? (
                      <div className="p-6 text-xs text-slate-500 text-center">
                        No applications published to /app/:slug yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 dark:bg-[#070B14] border-b border-slate-200 dark:border-white/10 text-slate-500">
                            <tr>
                              <th className="py-2.5 px-4 font-semibold">Slug</th>
                              <th className="py-2.5 px-4 font-semibold">Title</th>
                              <th className="py-2.5 px-4 font-semibold">Owner UID</th>
                              <th className="py-2.5 px-4 font-semibold text-right">Visits</th>
                              <th className="py-2.5 px-4 font-semibold text-right">Published</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {adminAnalytics.recentDeployments.map((d) => (
                              <tr key={d.slug}>
                                <td className="py-2.5 px-4 font-mono text-[#155EEF]">
                                  <a href={`/app/${d.slug}`} target="_blank" rel="noopener noreferrer" className="hover:underline">
                                    /app/{d.slug}
                                  </a>
                                </td>
                                <td className="py-2.5 px-4 font-semibold">{d.title}</td>
                                <td className="py-2.5 px-4 font-mono text-slate-500">{d.ownerUid}</td>
                                <td className="py-2.5 px-4 text-right font-bold tabular-nums">
                                  {d.visitsCount.toLocaleString()}
                                </td>
                                <td className="py-2.5 px-4 text-right text-slate-500 tabular-nums">
                                  {new Date(d.publishedAt).toLocaleDateString()}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 1C. PAYBRIDGE TREASURY (ADMIN-ONLY MULTI-CURRENCY SETTLEMENTS) */}
              {activeTab === 'treasury' && (() => {
                const RATES: Record<'USD' | 'NGN' | 'KES' | 'TZS', { symbol: string; mult: number }> = {
                  USD: { symbol: '$', mult: 1 },
                  NGN: { symbol: '₦', mult: 1580 },
                  KES: { symbol: 'KSh ', mult: 129 },
                  TZS: { symbol: 'TZS ', mult: 2650 },
                };
                const rate = RATES[treasuryCurrency];
                const formatTreasury = (usdAmount: number) =>
                  `${rate.symbol}${Math.round(usdAmount * rate.mult).toLocaleString()}`;

                const liveCompletedUsd = transactionsList
                  .filter((t) => t.status === 'completed')
                  .reduce(
                    (sum, t) =>
                      sum + (t.currency === 'TZS' ? t.amount / 2650 : t.amount),
                    0
                  );
                const displayVolumeUsd = liveCompletedUsd;
                const enabledGatewaysCount = integrations
                  ? Object.values(integrations.gatewayRules || {}).filter((g) => g.enabled).length
                  : 0;
                const completedCount = transactionsList.filter((t) => t.status === 'completed').length;
                const filteredTreasuryTx = transactionsList.filter((tx) => {
                  const okStatus = treasuryStatus === 'All' || tx.status === treasuryStatus;
                  const q = treasurySearch.trim().toLowerCase();
                  const okSearch =
                    !q ||
                    tx.reference.toLowerCase().includes(q) ||
                    tx.userEmail.toLowerCase().includes(q) ||
                    tx.provider.toLowerCase().includes(q) ||
                    tx.planTier.toLowerCase().includes(q);
                  return okStatus && okSearch;
                });

                return (
                  <div className="max-w-6xl space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                          <Activity className="w-5 h-5 text-orange-500" />
                          <span>Selvix Treasury</span>
                        </h1>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          Admin-only settlement monitor across USD, NGN, KES, and TZS mobile-money corridors.
                        </p>
                      </div>

                      <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-1">
                        {(['USD', 'NGN', 'KES', 'TZS'] as const).map((cur) => (
                          <button
                            key={cur}
                            type="button"
                            onClick={() => setTreasuryCurrency(cur)}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                              treasuryCurrency === cur
                                ? 'bg-[#0B57D0] text-white'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {cur}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {[
                        { label: 'Today (Malipo ya Leo)', bucket: revenueSummary.today },
                        { label: 'Last 7 Days (Wiki Iliyopita)', bucket: revenueSummary.lastWeek },
                        { label: 'This Month (Mwezi Huu)', bucket: revenueSummary.thisMonth },
                        { label: 'All-Time Total (Jumla Yote)', bucket: revenueSummary.allTime },
                      ].map((card) => (
                        <div
                          key={card.label}
                          className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-1"
                        >
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {card.label}
                          </div>
                          <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                            {treasuryCurrency === 'TZS'
                              ? `TZS ${card.bucket.tzs.toLocaleString()}`
                              : formatTreasury(card.bucket.usdEquivalent)}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 tabular-nums">
                            {card.bucket.count} completed · TZS {card.bucket.tzs.toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="grid sm:grid-cols-3 gap-4">
                      <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-1">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Verified Settlement Volume
                        </div>
                        <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatTreasury(displayVolumeUsd)}
                        </div>
                        <div className="text-xs text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 font-medium pt-1">
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          <span>{completedCount} verified payouts</span>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-1">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Enabled Gateways
                        </div>
                        <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                          {enabledGatewaysCount}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                          Configured payment rails
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-1">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Total Checkout Records
                        </div>
                        <div className="text-2xl font-bold tabular-nums text-orange-600 dark:text-orange-400">
                          {transactionsList.length}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                          Live database transactions
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                      <div className="p-4 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                        <div className="relative w-full sm:w-64">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            value={treasurySearch}
                            onChange={(e) => setTreasurySearch(e.target.value)}
                            placeholder="Search reference, email, gateway..."
                            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070B14] text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-[#070B14] p-1">
                          {(['All', 'completed', 'pending', 'failed'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => setTreasuryStatus(st)}
                              className={`px-3 py-1 text-xs font-semibold rounded-md capitalize transition-colors cursor-pointer ${
                                treasuryStatus === st
                                  ? 'bg-white dark:bg-[#0B57D0] text-slate-900 dark:text-white shadow-2xs'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </div>

                      {filteredTreasuryTx.length === 0 ? (
                        <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                          No live settlement transactions match your filter yet. Checkout payments from AzamPay, Selcom, Flutterwave, Stripe, or PayPal appear here automatically.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 dark:bg-[#070B14] border-b border-slate-200 dark:border-white/10 text-slate-500">
                              <tr>
                                <th className="py-2.5 px-4 font-semibold">Reference</th>
                                <th className="py-2.5 px-4 font-semibold">Customer</th>
                                <th className="py-2.5 px-4 font-semibold">Gateway / Rail</th>
                                <th className="py-2.5 px-4 font-semibold">Plan</th>
                                <th className="py-2.5 px-4 font-semibold">Status</th>
                                <th className="py-2.5 px-4 font-semibold text-right">
                                  Converted ({treasuryCurrency})
                                </th>
                                <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                              {filteredTreasuryTx.map((tx) => {
                                const usdVal = tx.currency === 'TZS' ? tx.amount / 2650 : tx.amount;
                                return (
                                  <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500">
                                      {tx.reference}
                                    </td>
                                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                                      {tx.userEmail}
                                    </td>
                                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                                      {tx.provider} {tx.phoneNumber ? `(${tx.phoneNumber})` : ''}
                                    </td>
                                    <td className="py-2.5 px-4">{tx.planTier}</td>
                                    <td className="py-2.5 px-4 font-semibold capitalize">
                                      <span
                                        className={
                                          tx.status === 'completed'
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : tx.status === 'pending'
                                            ? 'text-amber-600 dark:text-amber-400'
                                            : 'text-red-600 dark:text-red-400'
                                        }
                                      >
                                        {tx.status}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                                      {formatTreasury(usdVal)}
                                    </td>
                                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                      {tx.status === 'pending' && (
                                        <div className="inline-flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => handleTransactionStatus(tx.id, 'completed')}
                                            className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
                                          >
                                            Settle
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleTransactionStatus(tx.id, 'failed')}
                                            className="px-2 py-1 rounded bg-red-600 text-white text-[11px] font-semibold"
                                          >
                                            Flag
                                          </button>
                                        </div>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* 2B. REFERRALS & FREE CREDIT OFFERS TAB */}
              {activeTab === 'referrals' && (
                <div className="max-w-6xl space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                      Referral Program &amp; Free Credit Offers
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Control the referral credit offer (default 100 free credits when invited users register and start using AI), toggle it ON/OFF, or block suspicious claims.
                    </p>
                  </div>

                  <form
                    onSubmit={handleSaveReferralSettings}
                    className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-sm font-bold">
                        <Gift className="w-4 h-4 text-[#FF9500]" />
                        <span>Free Credit Offer Configuration</span>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={referralSettings.enabled}
                          disabled={!canEditCatalog}
                          onChange={(e) =>
                            setReferralSettings((s) => ({ ...s, enabled: e.target.checked }))
                          }
                          className="accent-[#155EEF]"
                        />
                        <span>
                          {referralSettings.enabled ? 'Offer Enabled (Live)' : 'Offer Paused'}
                        </span>
                      </label>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Referrer Reward Credits
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          disabled={!canEditCatalog}
                          value={referralSettings.referrerRewardCredits}
                          onChange={(e) =>
                            setReferralSettings((s) => ({
                              ...s,
                              referrerRewardCredits: Number(e.target.value),
                            }))
                          }
                          className="w-full px-3 py-2 text-xs font-mono font-bold rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          New Friend Welcome Bonus
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          disabled={!canEditCatalog}
                          value={referralSettings.inviteeBonusCredits}
                          onChange={(e) =>
                            setReferralSettings((s) => ({
                              ...s,
                              inviteeBonusCredits: Number(e.target.value),
                            }))
                          }
                          className="w-full px-3 py-2 text-xs font-mono font-bold rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        />
                      </div>

                      <div className="flex items-end pb-2">
                        <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={!canEditCatalog}
                            checked={referralSettings.requireFirstAiUse}
                            onChange={(e) =>
                              setReferralSettings((s) => ({
                                ...s,
                                requireFirstAiUse: e.target.checked,
                              }))
                            }
                            className="accent-orange-500"
                          />
                          <span>Require friend&apos;s first AI use before rewarding</span>
                        </label>
                      </div>
                    </div>

                    {canEditCatalog && (
                      <button
                        type="submit"
                        disabled={savingReferrals}
                        className="px-4 py-2 rounded-xl bg-[#155EEF] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold"
                      >
                        {savingReferrals ? 'Saving Offer Settings...' : 'Save Offer Settings'}
                      </button>
                    )}
                  </form>

                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/10 text-sm font-bold">
                      Referral Claims &amp; Anti-Fraud Ledger ({referralsList.length})
                    </div>
                    {referralsList.length === 0 ? (
                      <div className="p-6 text-xs text-slate-500 text-center">
                        No referral claims recorded yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 dark:bg-[#070B14] border-b border-slate-200 dark:border-white/10 text-slate-500">
                            <tr>
                              <th className="py-2.5 px-4 font-semibold">Code</th>
                              <th className="py-2.5 px-4 font-semibold">Referrer UID</th>
                              <th className="py-2.5 px-4 font-semibold">Invited Friend</th>
                              <th className="py-2.5 px-4 font-semibold">Status</th>
                              <th className="py-2.5 px-4 font-semibold text-right">Reward</th>
                              <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {referralsList.map((r) => (
                              <tr key={r.id}>
                                <td className="py-2.5 px-4 font-mono font-bold text-[#155EEF]">
                                  {r.referralCode}
                                </td>
                                <td className="py-2.5 px-4 font-mono text-slate-500">
                                  {r.referrerUid}
                                </td>
                                <td className="py-2.5 px-4">
                                  <div>{r.referredEmail}</div>
                                  {r.fraudFlag && (
                                    <div className="text-[10px] font-mono text-red-500">
                                      {r.fraudFlag}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-4">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                                      r.status === 'rewarded'
                                        ? 'bg-emerald-500/15 text-emerald-600'
                                        : r.status === 'blocked'
                                        ? 'bg-red-500/15 text-red-600'
                                        : 'bg-amber-500/15 text-amber-600'
                                    }`}
                                  >
                                    {r.status}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums">
                                  +{r.rewardCredits}
                                </td>
                                <td className="py-2.5 px-4 text-right">
                                  {canEditCatalog && (
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleReferralStatusChange(
                                            r.id,
                                            r.status === 'blocked' ? 'pending' : 'blocked'
                                          )
                                        }
                                        className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-white/15 text-[11px] font-semibold hover:border-orange-500"
                                      >
                                        {r.status === 'blocked' ? 'Unblock' : 'Block'}
                                      </button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 2. USERS, CREDITS & RBAC TAB */}
              {activeTab === 'users' && (
                <div className="max-w-6xl space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                        Users, Emails, Roles &amp; AI Credits
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        View every user email, manage RBAC roles in selvix_user_roles, and add or subtract AI credits.
                      </p>
                    </div>

                    {canEditCatalog && (
                      <button
                        type="button"
                        onClick={() => setShowCreateUser((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold whitespace-nowrap self-start"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add User</span>
                      </button>
                    )}
                  </div>

                  {showCreateUser && canEditCatalog && (
                    <form
                      onSubmit={handleCreateUser}
                      className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 grid sm:grid-cols-5 gap-3 items-end"
                    >
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Email
                        </label>
                        <input
                          type="email"
                          required
                          value={newUserForm.email}
                          onChange={(e) =>
                            setNewUserForm((f) => ({ ...f, email: e.target.value }))
                          }
                          placeholder="user@company.com"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Full Name
                        </label>
                        <input
                          type="text"
                          required
                          value={newUserForm.fullName}
                          onChange={(e) =>
                            setNewUserForm((f) => ({ ...f, fullName: e.target.value }))
                          }
                          placeholder="Amina Bello"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          RBAC Role
                        </label>
                        <select
                          value={newUserForm.role}
                          onChange={(e) =>
                            setNewUserForm((f) => ({
                              ...f,
                              role: e.target.value as PlatformRole,
                            }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        >
                          <option value="user">User</option>
                          <option value="support">Support</option>
                          {isSuperAdmin && <option value="admin">Admin</option>}
                          {isSuperAdmin && <option value="super_admin">Super Admin</option>}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Initial Credits
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={newUserForm.creditsBalance}
                          onChange={(e) =>
                            setNewUserForm((f) => ({
                              ...f,
                              creditsBalance: Number(e.target.value),
                            }))
                          }
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] tabular-nums"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold"
                      >
                        Create Account
                      </button>
                    </form>
                  )}

                  {/* Filters */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[240px] max-w-md">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search by email, name, or plan..."
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                      />
                    </div>

                    <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-[#0D1322] p-1 rounded-xl border border-slate-200 dark:border-white/10">
                      {(['all', 'super_admin', 'admin', 'support', 'user'] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setRoleFilter(r)}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                            roleFilter === r
                              ? 'bg-white dark:bg-[#0B57D0] text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {r === 'all' ? 'All' : ROLE_LABELS[r]}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Bulk Action Bar */}
                  {canEditCatalog && filteredUsers.some((u) => canDeleteTargetUser(u)) && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] px-4 py-2.5 text-xs">
                      <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
                        <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                          <input
                            type="checkbox"
                            checked={
                              filteredUsers.filter(canDeleteTargetUser).length > 0 &&
                              filteredUsers
                                .filter(canDeleteTargetUser)
                                .every((u) => selectedUserUids.includes(u.uid))
                            }
                            onChange={(e) => {
                              const deletable = filteredUsers
                                .filter(canDeleteTargetUser)
                                .map((u) => u.uid);
                              setSelectedUserUids(e.target.checked ? deletable : []);
                            }}
                            className="rounded border-slate-300"
                          />
                          <span>Select all visible ({filteredUsers.filter(canDeleteTargetUser).length})</span>
                        </label>
                        {selectedUserUids.length > 0 && (
                          <span className="font-semibold text-orange-600 dark:text-orange-400">
                            {selectedUserUids.length} selected
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {selectedUserUids.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedUserUids([])}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 font-semibold"
                          >
                            Clear
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={selectedUserUids.length === 0}
                          onClick={() =>
                            setDeleteUsersModal({
                              mode: 'bulk',
                              uids: selectedUserUids,
                              label: `${selectedUserUids.length} selected user account(s)`,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-semibold"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Selected</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Users Table */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-[#070B14] border-b border-slate-200 dark:border-white/10 text-slate-500">
                          <tr>
                            <th className="py-3 pl-4 pr-2 w-8">
                              <span className="sr-only">Select</span>
                            </th>
                            <th className="py-3 px-4 font-semibold">User &amp; Email</th>
                            <th className="py-3 px-4 font-semibold">Role</th>
                            <th className="py-3 px-4 font-semibold">Plan</th>
                            <th className="py-3 px-4 font-semibold">Templates</th>
                            <th className="py-3 px-4 font-semibold">Watermark</th>
                            <th className="py-3 px-4 font-semibold text-right">AI Credits</th>
                            <th className="py-3 px-4 font-semibold">Credit Controls</th>
                            <th className="py-3 px-4 font-semibold text-right">Status &amp; Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                          {filteredUsers.map((u) => (
                            <React.Fragment key={u.uid}>
                              <tr className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02]">
                                <td className="py-3 pl-4 pr-2">
                                  <input
                                    type="checkbox"
                                    aria-label={`Select ${u.email}`}
                                    disabled={!canDeleteTargetUser(u)}
                                    checked={selectedUserUids.includes(u.uid)}
                                    onChange={() => handleToggleUserSelected(u.uid)}
                                    className="rounded border-slate-300 disabled:opacity-30"
                                  />
                                </td>
                                <td className="py-3 px-4">
                                  <div className="font-semibold text-slate-900 dark:text-white">
                                    {u.fullName}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {u.email}
                                  </div>
                                </td>

                                <td className="py-3 px-4">
                                  <select
                                    value={u.role}
                                    disabled={!canEditCatalog}
                                    onChange={(e) =>
                                      handleRoleChange(u.uid, e.target.value as PlatformRole)
                                    }
                                    className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] disabled:opacity-60"
                                  >
                                    <option value="user">User</option>
                                    <option value="support">Support</option>
                                    <option value="admin" disabled={!isSuperAdmin}>
                                      Admin
                                    </option>
                                    <option value="super_admin" disabled={!isSuperAdmin}>
                                      Super Admin
                                    </option>
                                  </select>
                                </td>

                                <td className="py-3 px-4">
                                  <select
                                    value={u.planTier}
                                    onChange={(e) =>
                                      handleAdjustCredits(u.uid, {
                                        planTier: e.target.value,
                                        reason: 'Plan updated by admin',
                                      })
                                    }
                                    className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                                  >
                                    {plansList.map((p) => (
                                      <option key={p.id} value={p.id}>
                                        {p.name}
                                      </option>
                                    ))}
                                  </select>
                                </td>

                                <td className="py-3 px-4">
                                  <button
                                    type="button"
                                    disabled={!canEditCatalog}
                                    onClick={() =>
                                      handleTemplatesAccessToggle(u.uid, Boolean(u.templatesEnabled))
                                    }
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                                      u.templatesEnabled
                                        ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300'
                                        : 'border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-[#060B16] text-slate-600 dark:text-slate-400'
                                    }`}
                                  >
                                    {u.templatesEnabled ? 'Enabled' : 'Disabled'}
                                  </button>
                                </td>

                                <td className="py-3 px-4">
                                  <select
                                    value={u.watermarkOverride || 'auto'}
                                    disabled={!canEditCatalog}
                                    onChange={(e) =>
                                      handleWatermarkChange(
                                        u.uid,
                                        e.target.value as WatermarkOverride
                                      )
                                    }
                                    className="px-2 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                                  >
                                    <option value="auto">Auto (Plan)</option>
                                    <option value="force_on">Force On</option>
                                    <option value="force_off">Force Off</option>
                                  </select>
                                </td>

                                <td className="py-3 px-4 text-right font-mono font-bold text-sm text-orange-600 dark:text-orange-400 tabular-nums">
                                  {u.creditsBalance.toLocaleString()}
                                </td>

                                <td className="py-3 px-4">
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleAdjustCredits(u.uid, {
                                          delta: 50,
                                          reason: 'Quick +50 credit boost',
                                        })
                                      }
                                      className="px-2 py-1 rounded-md border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 font-mono text-[11px] font-semibold"
                                      title="Add 50 credits"
                                    >
                                      +50
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleAdjustCredits(u.uid, {
                                          delta: -50,
                                          reason: 'Quick -50 credit deduction',
                                        })
                                      }
                                      className="px-2 py-1 rounded-md border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 font-mono text-[11px] font-semibold"
                                      title="Subtract 50 credits"
                                    >
                                      -50
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCreditEditorUid((curr) =>
                                          curr === u.uid ? null : u.uid
                                        )
                                      }
                                      className="px-2 py-1 rounded-md border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:border-[#0B57D0] text-[11px] font-semibold"
                                    >
                                      Custom
                                    </button>
                                  </div>
                                </td>

                                <td className="py-3 px-4 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={!canEditCatalog}
                                      onClick={() => handleStatusToggle(u.uid, u.status)}
                                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                                        u.status === 'active'
                                          ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300'
                                          : 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-300'
                                      }`}
                                    >
                                      {u.status === 'active' ? 'Active' : 'Suspended'}
                                    </button>
                                    {canDeleteTargetUser(u) && (
                                      <button
                                        type="button"
                                        title={`Delete ${u.email}`}
                                        onClick={() =>
                                          setDeleteUsersModal({
                                            mode: 'single',
                                            uids: [u.uid],
                                            label: u.email,
                                          })
                                        }
                                        className="p-1.5 rounded-md border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>

                              {creditEditorUid === u.uid && (
                                <tr className="bg-slate-50/90 dark:bg-[#070B14]">
                                  <td colSpan={9} className="px-4 py-3">
                                    <div className="flex flex-wrap items-center gap-3">
                                      <Coins className="w-4 h-4 text-orange-500 shrink-0" />
                                      <span className="text-xs font-semibold">
                                        Adjust credits for {u.email}:
                                      </span>
                                      <input
                                        type="number"
                                        value={creditDeltaInput}
                                        onChange={(e) =>
                                          setCreditDeltaInput(Number(e.target.value))
                                        }
                                        className="w-28 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                                      />
                                      <input
                                        type="text"
                                        value={creditReason}
                                        onChange={(e) => setCreditReason(e.target.value)}
                                        placeholder="Reason for audit log..."
                                        className="flex-1 min-w-[180px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleAdjustCredits(u.uid, {
                                            delta: Math.abs(creditDeltaInput),
                                            reason: creditReason,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                                      >
                                        <Plus className="w-3 h-3" />
                                        Add
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleAdjustCredits(u.uid, {
                                            delta: -Math.abs(creditDeltaInput),
                                            reason: creditReason,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
                                      >
                                        <Minus className="w-3 h-3" />
                                        Subtract
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleAdjustCredits(u.uid, {
                                            creditsBalance: Math.max(0, creditDeltaInput),
                                            reason: creditReason,
                                          })
                                        }
                                        className="px-3 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold"
                                      >
                                        Set Exact
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* 2C. SUBDOMAINS & LIVE PROJECTS MONITOR TAB */}
              {activeTab === 'deployments' && (
                <div className="max-w-6xl space-y-5">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                      Subdomains &amp; Live Sites (*.{activePublishDomain})
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Inspect generated source code, toggle Selvix watermark per site, feature top apps, or suspend violating subdomains (HTTP 403).
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                    {deploymentsList.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">
                        No applications published yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 dark:bg-[#070B14] border-b border-slate-200 dark:border-white/10 text-slate-500">
                            <tr>
                              <th className="py-3 px-4 font-semibold">Project &amp; Subdomain</th>
                              <th className="py-3 px-4 font-semibold">Owner</th>
                              <th className="py-3 px-4 font-semibold">Engine</th>
                              <th className="py-3 px-4 font-semibold text-right">Visits</th>
                              <th className="py-3 px-4 font-semibold">Watermark</th>
                              <th className="py-3 px-4 font-semibold">Status</th>
                              <th className="py-3 px-4 font-semibold text-right">Controls</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {deploymentsList.map((dep) => {
                              const isInspecting = inspectingSlug === dep.slug;
                              return (
                                <React.Fragment key={dep.slug}>
                                  <tr className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                                    <td className="py-3 px-4">
                                      <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                        <span>{dep.title}</span>
                                        {dep.isFeatured && (
                                          <span className="px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-600 text-[10px] font-bold">
                                            Featured
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[11px] font-mono text-[#0B57D0] dark:text-[#60A5FA] flex items-center gap-2">
                                        <span>{dep.subdomainAlias}</span>
                                        <a
                                          href={`/app/${dep.slug}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="underline text-slate-500 hover:text-orange-500"
                                        >
                                          Open /app/{dep.slug}
                                        </a>
                                      </div>
                                    </td>
                                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                                      {dep.ownerEmail || dep.ownerUid}
                                    </td>
                                    <td className="py-3 px-4 font-mono text-[11px] uppercase text-slate-500">
                                      {dep.deployEngine}
                                    </td>
                                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                                      {dep.visitsCount.toLocaleString()}
                                    </td>
                                    <td className="py-3 px-4">
                                      <button
                                        type="button"
                                        disabled={!canEditCatalog}
                                        onClick={() =>
                                          handleModerateDeployment(dep.slug, {
                                            showWatermark: !dep.showWatermark,
                                          })
                                        }
                                        className={`px-2 py-1 rounded text-[11px] font-semibold border ${
                                          dep.showWatermark
                                            ? 'border-orange-300 bg-orange-50 dark:bg-orange-950/20 text-orange-700 dark:text-orange-300'
                                            : 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300'
                                        }`}
                                      >
                                        {dep.showWatermark ? 'Badge On' : 'Clean'}
                                      </button>
                                    </td>
                                    <td className="py-3 px-4">
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                                          dep.status === 'active'
                                            ? 'bg-emerald-500/15 text-emerald-600'
                                            : 'bg-red-500/15 text-red-600'
                                        }`}
                                      >
                                        {dep.status}
                                      </span>
                                    </td>
                                    <td className="py-3 px-4 text-right">
                                      <div className="inline-flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setInspectingSlug(isInspecting ? null : dep.slug)
                                          }
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-white/15 text-[11px] font-semibold hover:border-[#0B57D0]"
                                        >
                                          <Eye className="w-3 h-3" />
                                          <span>{isInspecting ? 'Hide Code' : 'Inspect'}</span>
                                        </button>

                                        {canEditCatalog && (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleModerateDeployment(dep.slug, {
                                                  isFeatured: !dep.isFeatured,
                                                })
                                              }
                                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-white/15 text-[11px] font-semibold hover:border-orange-500"
                                            >
                                              <Sparkles className="w-3 h-3 text-orange-500" />
                                              <span>{dep.isFeatured ? 'Unfeature' : 'Feature'}</span>
                                            </button>

                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleModerateDeployment(dep.slug, {
                                                  status:
                                                    dep.status === 'active'
                                                      ? 'suspended'
                                                      : 'active',
                                                })
                                              }
                                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                                                dep.status === 'active'
                                                  ? 'bg-red-600 hover:bg-red-500 text-white'
                                                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                              }`}
                                            >
                                              {dep.status === 'active' ? (
                                                <>
                                                  <Ban className="w-3 h-3" />
                                                  <span>Suspend</span>
                                                </>
                                              ) : (
                                                <>
                                                  <Check className="w-3 h-3" />
                                                  <span>Activate</span>
                                                </>
                                              )}
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </td>
                                  </tr>

                                  {isInspecting && (
                                    <tr className="bg-slate-50 dark:bg-[#060B16]">
                                      <td colSpan={7} className="p-4 space-y-2">
                                        <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                                          Source Files ({dep.sourceFiles?.length ?? 0})
                                        </div>
                                        {dep.sourceFiles && dep.sourceFiles.length > 0 ? (
                                          <div className="grid md:grid-cols-2 gap-3 max-h-80 overflow-y-auto">
                                            {dep.sourceFiles.map((sf) => (
                                              <div
                                                key={sf.path}
                                                className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden"
                                              >
                                                <div className="px-3 py-1.5 border-b border-slate-200 dark:border-white/10 text-[11px] font-mono font-bold text-orange-600 dark:text-orange-400">
                                                  {sf.path}
                                                </div>
                                                <pre className="p-3 text-[11px] font-mono text-slate-700 dark:text-slate-300 overflow-x-auto max-h-44">
                                                  {sf.content.slice(0, 1800)}
                                                </pre>
                                              </div>
                                            ))}
                                          </div>
                                        ) : (
                                          <div className="text-xs text-slate-500">
                                            No raw source snapshot stored for this deployment.
                                          </div>
                                        )}
                                      </td>
                                    </tr>
                                  )}
                                </React.Fragment>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* All User Projects (Workspace Drafts + Published) with Per-Project Watermark Control */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                          All User Projects ({adminProjectsList.length})
                        </h2>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Every user project (draft &amp; live) — toggle watermark OFF or leave ON per project.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('watermark')}
                        className="text-xs font-semibold text-[#155EEF] dark:text-[#60A5FA] hover:underline"
                      >
                        Open Global Watermark Control &rarr;
                      </button>
                    </div>
                    {adminProjectsList.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No workspace projects synced yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 dark:bg-[#070B14] border-b border-slate-200 dark:border-white/10 text-slate-500">
                            <tr>
                              <th className="py-3 px-4 font-semibold">Project</th>
                              <th className="py-3 px-4 font-semibold">Owner &amp; Plan</th>
                              <th className="py-3 px-4 font-semibold">State</th>
                              <th className="py-3 px-4 font-semibold">Watermark Mode</th>
                              <th className="py-3 px-4 font-semibold text-right">Quick Toggle</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {adminProjectsList.map((proj) => (
                              <tr key={proj.projectId} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                                <td className="py-3 px-4">
                                  <div className="font-bold text-slate-900 dark:text-white">{proj.name}</div>
                                  <div className="text-[11px] font-mono text-slate-500">
                                    {proj.subdomainSlug ? `${proj.subdomainSlug}.${activePublishDomain}` : proj.projectId}
                                  </div>
                                </td>
                                <td className="py-3 px-4">
                                  <div className="text-slate-700 dark:text-slate-200">{proj.ownerEmail}</div>
                                  <div className="text-[10px] font-semibold text-slate-500">{proj.ownerPlanTier}</div>
                                </td>
                                <td className="py-3 px-4">
                                  {proj.deploymentSlug ? (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 text-[10px] font-semibold">
                                      Live (/app/{proj.deploymentSlug})
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300 text-[10px] font-semibold">
                                      Workspace ({proj.filesCount} files)
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4">
                                  <select
                                    value={proj.watermarkOverride}
                                    disabled={!canEditCatalog}
                                    onChange={(e) =>
                                      handleProjectWatermarkChange(
                                        proj.projectId,
                                        e.target.value as WatermarkOverride
                                      )
                                    }
                                    className="px-2 py-1 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                                  >
                                    <option value="auto">Auto (Plan $25+)</option>
                                    <option value="force_on">Force On</option>
                                    <option value="force_off">Zima (Force Off)</option>
                                  </select>
                                </td>
                                <td className="py-3 px-4 text-right">
                                  <button
                                    type="button"
                                    disabled={!canEditCatalog}
                                    onClick={() =>
                                      handleProjectWatermarkChange(
                                        proj.projectId,
                                        proj.effectiveWatermark ? 'force_off' : 'auto'
                                      )
                                    }
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                                      proj.effectiveWatermark
                                        ? 'border-orange-300 bg-orange-50 dark:bg-orange-950/20 text-orange-700 dark:text-orange-300 hover:bg-orange-100'
                                        : 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                                    }`}
                                  >
                                    {proj.effectiveWatermark ? 'Badge ON · Zima' : 'Clean · Washa'}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 2D. WATERMARK CONTROL TAB (GLOBAL ALL USERS + PER ACCOUNT + PER PROJECT) */}
              {activeTab === 'watermark' && (
                <div className="max-w-6xl space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                        Selvix AI Watermark Control
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Dhibiti badge nyeusi ya <span className="font-semibold text-slate-900 dark:text-white">Built with Selvix AI</span> — hutokea baada ya mtumiaji kutengeneza website/web app, na haifutiki hadi alipie Pro ($25/mo)+ au uzime wewe hapa kwa mtu mmoja, project moja, au watu wote.
                      </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#111827] px-4 py-3 flex items-center gap-4">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Live Badge Preview:
                      </span>
                      <SelvixWatermarkBadge
                        previewOnly
                        studioUrl={watermarkTargetUrlInput.trim() || aiConfig?.watermarkTargetUrl || undefined}
                      />
                    </div>
                  </div>

                  {/* Watermark Redirect Link Card */}
                  <form
                    onSubmit={handleSaveWatermarkTargetUrl}
                    className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-white/10 text-white flex items-center justify-center shrink-0">
                          <Link2 className="w-4 h-4" />
                        </div>
                        <div>
                          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                            Watermark Redirect Link (Tovuti ya Kuelekeza Mtumiaji)
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Weka link ya tovuti ambayo mtu atapelekwa akibonyeza badge ya <span className="font-semibold text-slate-700 dark:text-slate-200">Built with Selvix AI</span>. Ukiacha wazi, itatumia link kuu ya studio.
                          </p>
                        </div>
                      </div>

                      {(watermarkTargetUrlInput.trim() || aiConfig?.watermarkTargetUrl) && (
                        <a
                          href={
                            /^https?:\/\//i.test(
                              (watermarkTargetUrlInput.trim() || aiConfig?.watermarkTargetUrl || '')
                            )
                              ? watermarkTargetUrlInput.trim() || aiConfig?.watermarkTargetUrl || '#'
                              : `https://${watermarkTargetUrlInput.trim() || aiConfig?.watermarkTargetUrl}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Fungua Link</span>
                        </a>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <input
                        type="text"
                        value={watermarkTargetUrlInput}
                        onChange={(e) => setWatermarkTargetUrlInput(e.target.value)}
                        placeholder={`https://${defaultDomains.studioDomain}`}
                        disabled={!canEditCatalog || savingWatermarkUrl}
                        className="flex-1 min-w-0 px-3.5 py-2.5 text-xs sm:text-sm font-mono rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070C18] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white/30"
                      />

                      {canEditCatalog && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="submit"
                            disabled={savingWatermarkUrl}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                          >
                            {savingWatermarkUrl ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            <span>{savingWatermarkUrl ? 'Inahifadhi...' : 'Hifadhi Link'}</span>
                          </button>

                          {watermarkTargetUrlInput.trim() && (
                            <button
                              type="button"
                              disabled={savingWatermarkUrl}
                              onClick={() => setWatermarkTargetUrlInput('')}
                              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                            >
                              Weka Default
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>Link inayotumika sasa:</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {aiConfig?.watermarkTargetUrl || `https://${defaultDomains.studioDomain} (default)`}
                      </span>
                    </div>
                  </form>

                  {/* Global Control Card (Watu Wote / All Users) */}
                  <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                          Global Watermark Policy (Watu Wote / All Users &amp; Projects)
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Current global default:{' '}
                          <span
                            className={`font-bold ${
                              aiConfig?.defaultWatermarkEnabled !== false
                                ? 'text-orange-600 dark:text-orange-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {aiConfig?.defaultWatermarkEnabled !== false
                              ? 'ACTIVE (Required for < $25 Pro plans)'
                              : 'DISABLED FOR ALL USERS'}
                          </span>
                        </p>
                      </div>

                      {canEditCatalog && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={bulkWatermarkLoading}
                            onClick={() => handleBulkWatermark('disable_all')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                          >
                            {bulkWatermarkLoading ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            <span>Zima kwa Watu Wote (Turn Off All)</span>
                          </button>

                          <button
                            type="button"
                            disabled={bulkWatermarkLoading}
                            onClick={() => handleBulkWatermark('enable_plan_policy')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                          >
                            <BadgeCheck className="w-3.5 h-3.5" />
                            <span>Auto Policy ($25+ Pro Removes)</span>
                          </button>

                          <button
                            type="button"
                            disabled={bulkWatermarkLoading}
                            onClick={() => handleBulkWatermark('force_on_all')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-orange-300 dark:border-orange-800 text-orange-700 dark:text-orange-300 hover:bg-orange-50 dark:hover:bg-orange-950/30 disabled:opacity-60 text-xs font-semibold transition-colors"
                          >
                            <span>Force On Watu Wote</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Search across Accounts & Projects */}
                  <div className="relative max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={watermarkSearch}
                      onChange={(e) => setWatermarkSearch(e.target.value)}
                      placeholder="Search user email, project name, or subdomain..."
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                    />
                  </div>

                  {/* Per-Account Table */}
                  <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Per-Account Watermark Control (Mtu Mmoja Mmoja · {usersList.length} Accounts)
                      </h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-[#070B14] border-b border-slate-200 dark:border-white/10 text-slate-500">
                          <tr>
                            <th className="py-3 px-4 font-semibold">User</th>
                            <th className="py-3 px-4 font-semibold">Plan</th>
                            <th className="py-3 px-4 font-semibold">Override Mode</th>
                            <th className="py-3 px-4 font-semibold text-right">Quick Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                          {usersList
                            .filter((u) => {
                              const q = watermarkSearch.trim().toLowerCase();
                              if (!q) return true;
                              return (
                                u.email.toLowerCase().includes(q) ||
                                u.fullName.toLowerCase().includes(q)
                              );
                            })
                            .map((u) => {
                              const isPaid = ['Pro', 'Business', 'White-Label', 'Enterprise', 'Builder Pro'].includes(
                                u.planTier
                              );
                              const effectiveOn =
                                u.watermarkOverride === 'force_off'
                                  ? false
                                  : u.watermarkOverride === 'force_on'
                                  ? true
                                  : aiConfig?.defaultWatermarkEnabled !== false && !isPaid;
                              return (
                                <tr key={u.uid} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                                  <td className="py-3 px-4">
                                    <div className="font-bold text-slate-900 dark:text-white">{u.fullName}</div>
                                    <div className="text-[11px] text-slate-500">{u.email}</div>
                                  </td>
                                  <td className="py-3 px-4">
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                        isPaid
                                          ? 'bg-emerald-500/15 text-emerald-600'
                                          : 'bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-300'
                                      }`}
                                    >
                                      {u.planTier}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4">
                                    <select
                                      value={u.watermarkOverride || 'auto'}
                                      disabled={!canEditCatalog}
                                      onChange={(e) =>
                                        handleWatermarkChange(u.uid, e.target.value as WatermarkOverride)
                                      }
                                      className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                                    >
                                      <option value="auto">Auto (Plan $25+)</option>
                                      <option value="force_on">Force On</option>
                                      <option value="force_off">Zima (Force Off)</option>
                                    </select>
                                  </td>
                                  <td className="py-3 px-4 text-right">
                                    <button
                                      type="button"
                                      disabled={!canEditCatalog}
                                      onClick={() =>
                                        handleWatermarkChange(
                                          u.uid,
                                          effectiveOn ? 'force_off' : 'auto'
                                        )
                                      }
                                      className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                        effectiveOn
                                          ? 'border-orange-300 bg-orange-50 dark:bg-orange-950/20 text-orange-700 dark:text-orange-300'
                                          : 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300'
                                      }`}
                                    >
                                      {effectiveOn ? 'Badge ON · Zima Kwa Huyu' : 'Clean · Washa Auto'}
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Per-Project Table */}
                  <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Per-Project Watermark Control (Projects Zao Zote · {adminProjectsList.length} Projects)
                      </h2>
                    </div>
                    {adminProjectsList.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No projects found yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 dark:bg-[#070B14] border-b border-slate-200 dark:border-white/10 text-slate-500">
                            <tr>
                              <th className="py-3 px-4 font-semibold">Project &amp; Slug</th>
                              <th className="py-3 px-4 font-semibold">Owner &amp; Plan</th>
                              <th className="py-3 px-4 font-semibold">Mode</th>
                              <th className="py-3 px-4 font-semibold text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {adminProjectsList
                              .filter((p) => {
                                const q = watermarkSearch.trim().toLowerCase();
                                if (!q) return true;
                                return (
                                  p.name.toLowerCase().includes(q) ||
                                  p.ownerEmail.toLowerCase().includes(q) ||
                                  p.subdomainSlug.toLowerCase().includes(q)
                                );
                              })
                              .map((proj) => (
                                <tr key={proj.projectId} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                                  <td className="py-3 px-4">
                                    <div className="font-bold text-slate-900 dark:text-white">{proj.name}</div>
                                    <div className="text-[11px] font-mono text-slate-500">
                                      {proj.subdomainSlug ? `${proj.subdomainSlug}.${activePublishDomain}` : proj.projectId}
                                    </div>
                                  </td>
                                  <td className="py-3 px-4">
                                    <div className="text-slate-700 dark:text-slate-200">{proj.ownerEmail}</div>
                                    <div className="text-[10px] text-slate-500">{proj.ownerPlanTier}</div>
                                  </td>
                                  <td className="py-3 px-4">
                                    <select
                                      value={proj.watermarkOverride}
                                      disabled={!canEditCatalog}
                                      onChange={(e) =>
                                        handleProjectWatermarkChange(
                                          proj.projectId,
                                          e.target.value as WatermarkOverride
                                        )
                                      }
                                      className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                                    >
                                      <option value="auto">Auto (Plan $25+)</option>
                                      <option value="force_on">Force On</option>
                                      <option value="force_off">Zima (Force Off)</option>
                                    </select>
                                  </td>
                                  <td className="py-3 px-4 text-right">
                                    <button
                                      type="button"
                                      disabled={!canEditCatalog}
                                      onClick={() =>
                                        handleProjectWatermarkChange(
                                          proj.projectId,
                                          proj.effectiveWatermark ? 'force_off' : 'auto'
                                        )
                                      }
                                      className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                        proj.effectiveWatermark
                                          ? 'border-orange-300 bg-orange-50 dark:bg-orange-950/20 text-orange-700 dark:text-orange-300'
                                          : 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300'
                                      }`}
                                    >
                                      {proj.effectiveWatermark ? 'Badge ON · Zima Project' : 'Clean · Washa Auto'}
                                    </button>
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 3. TEMPLATES & PREVIEW IMAGES TAB */}
              {activeTab === 'templates' && (
                <div className="max-w-6xl space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                        Starter Templates &amp; Preview Images
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Add custom templates, upload preview images, reduce/delete individual ones, or clear all — syncs live to Home &amp; Templates ({templatesList.length} total).
                      </p>
                    </div>

                    {canEditCatalog && (
                      <div className="flex flex-wrap items-center gap-2">
                        {templatesList.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (selectedTplIds.length === templatesList.length) {
                                setSelectedTplIds([]);
                              } else {
                                setSelectedTplIds(templatesList.map((t) => t.id));
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                          >
                            {selectedTplIds.length === templatesList.length
                              ? 'Unselect All'
                              : 'Select All'}
                          </button>
                        )}

                        {selectedTplIds.length > 0 && (
                          <button
                            type="button"
                            disabled={bulkDeletingTpls}
                            onClick={handleDeleteSelectedTemplates}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>
                              {bulkDeletingTpls
                                ? 'Deleting...'
                                : `Delete Selected (${selectedTplIds.length})`}
                            </span>
                          </button>
                        )}

                        {templatesList.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAllTpls(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete All</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={restoringDefaultTpls}
                          onClick={handleRestoreDefaultTemplates}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B57D0] disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${restoringDefaultTpls ? 'animate-spin' : ''}`}
                          />
                          <span>Restore Defaults</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setShowAddTemplate((v) => !v)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{showAddTemplate ? 'Close Form' : 'Add Template'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Delete All Inline Confirmation Banner */}
                  {confirmDeleteAllTpls && (
                    <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-red-800 dark:text-red-200 font-medium">
                        Delete all {templatesList.length} template(s) from Selvix AI Builder? You can add new ones or restore starter defaults anytime.
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAllTpls(false)}
                          className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 text-xs font-semibold text-red-800 dark:text-red-200"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={bulkDeletingTpls}
                          onClick={handleDeleteAllTemplates}
                          className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold disabled:opacity-50"
                        >
                          {bulkDeletingTpls ? 'Deleting All...' : 'Confirm Delete All'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Add New Template Card */}
                  {showAddTemplate && canEditCatalog && (
                    <form
                      onSubmit={handleCreateTemplate}
                      className="rounded-xl border border-[#0B57D0]/40 bg-white dark:bg-[#0D1322] p-5 space-y-4 shadow-xs"
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/10 pb-3">
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          Add New Starter Template
                        </div>
                        <span className="text-[11px] text-slate-500">
                          Immediately available to users when Visible is checked
                        </span>
                      </div>

                      <div className="grid md:grid-cols-12 gap-5">
                        <div className="md:col-span-5 space-y-3">
                          <div className="aspect-video w-full rounded-xl bg-slate-100 dark:bg-[#060B16] relative overflow-hidden border border-slate-200 dark:border-white/10">
                            {newTemplateForm.previewImage ? (
                              <img
                                src={newTemplateForm.previewImage}
                                alt="New template preview"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-1.5">
                                <ImageIcon className="w-8 h-8" />
                                <span className="text-[11px]">Upload or paste preview image</span>
                              </div>
                            )}

                            <label className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950/80 hover:bg-orange-600 text-white text-xs font-semibold cursor-pointer transition-colors">
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload Image</span>
                              <input
                                type="file"
                                accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) handleNewTemplateImageUpload(file);
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Image URL (Optional)
                            </label>
                            <input
                              type="text"
                              value={newTemplateForm.previewImage}
                              onChange={(e) =>
                                setNewTemplateForm((f) => ({ ...f, previewImage: e.target.value }))
                              }
                              placeholder="https://... or upload image above"
                              className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                            />
                          </div>
                        </div>

                        <div className="md:col-span-7 space-y-3">
                          <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                Template Name *
                              </label>
                              <input
                                type="text"
                                required
                                value={newTemplateForm.name}
                                onChange={(e) =>
                                  setNewTemplateForm((f) => ({ ...f, name: e.target.value }))
                                }
                                placeholder="e.g. Clinic & Pharmacy Portal"
                                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                Category *
                              </label>
                              <input
                                type="text"
                                required
                                value={newTemplateForm.category}
                                onChange={(e) =>
                                  setNewTemplateForm((f) => ({ ...f, category: e.target.value }))
                                }
                                placeholder="e.g. Healthcare, Retail, SaaS"
                                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                              />
                            </div>
                          </div>

                          <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                Tagline
                              </label>
                              <input
                                type="text"
                                value={newTemplateForm.tagline}
                                onChange={(e) =>
                                  setNewTemplateForm((f) => ({ ...f, tagline: e.target.value }))
                                }
                                placeholder="Short punchy headline"
                                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                Base Starter Code
                              </label>
                              <select
                                value={newTemplateForm.starterPresetId}
                                onChange={(e) =>
                                  setNewTemplateForm((f) => ({
                                    ...f,
                                    starterPresetId: e.target.value,
                                  }))
                                }
                                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                              >
                                <option value="">Auto-Generate Clean React App</option>
                                <option value="business-website">Clone: Business Website</option>
                                <option value="ecommerce-website">Clone: E-commerce Store</option>
                                <option value="school-management">Clone: School Portal</option>
                                <option value="portfolio-website">Clone: Portfolio Site</option>
                                <option value="saas-dashboard">Clone: SaaS Dashboard</option>
                              </select>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Description
                            </label>
                            <textarea
                              rows={2}
                              value={newTemplateForm.description}
                              onChange={(e) =>
                                setNewTemplateForm((f) => ({ ...f, description: e.target.value }))
                              }
                              placeholder="What does this template build for the user?"
                              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Best For (Target Use Case)
                            </label>
                            <input
                              type="text"
                              value={newTemplateForm.targetUseCase}
                              onChange={(e) =>
                                setNewTemplateForm((f) => ({
                                  ...f,
                                  targetUseCase: e.target.value,
                                }))
                              }
                              placeholder="e.g. Clinics, pharmacies, and health startups"
                              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                            />
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/10">
                            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                              <input
                                type="checkbox"
                                checked={newTemplateForm.isActive}
                                onChange={(e) =>
                                  setNewTemplateForm((f) => ({
                                    ...f,
                                    isActive: e.target.checked,
                                  }))
                                }
                                className="accent-[#0B57D0]"
                              />
                              <span>Visible on Builder immediately</span>
                            </label>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setShowAddTemplate(false)}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={creatingTemplate}
                                className="px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold disabled:opacity-50"
                              >
                                {creatingTemplate ? 'Creating...' : 'Create Template'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </form>
                  )}

                  {templatesList.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 bg-white dark:bg-[#0D1322] p-12 text-center space-y-3">
                      <LayoutTemplate className="w-9 h-9 mx-auto text-slate-400" />
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        No templates in catalog
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                        All templates have been removed. Add your own custom templates or restore the default starter pack.
                      </p>
                      {canEditCatalog && (
                        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => setShowAddTemplate(true)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add New Template</span>
                          </button>
                          <button
                            type="button"
                            disabled={restoringDefaultTpls}
                            onClick={handleRestoreDefaultTemplates}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold hover:border-orange-500 disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${restoringDefaultTpls ? 'animate-spin' : ''}`}
                            />
                            <span>Restore Starter Templates</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="grid md:grid-cols-2 gap-5">
                      {templatesList.map((tpl) => {
                        const isSelected = selectedTplIds.includes(tpl.id);
                        const isConfirmingDelete = confirmDeleteTplId === tpl.id;
                        return (
                          <div
                            key={tpl.id}
                            className={`rounded-xl border bg-white dark:bg-[#0D1322] overflow-hidden flex flex-col transition-colors ${
                              isSelected
                                ? 'border-[#0B57D0] ring-1 ring-[#0B57D0]/40'
                                : 'border-slate-200 dark:border-white/10'
                            }`}
                          >
                            <div className="aspect-video w-full bg-slate-100 dark:bg-[#060B16] relative overflow-hidden border-b border-slate-200 dark:border-white/10">
                              {tpl.previewImage ? (
                                <img
                                  src={tpl.previewImage}
                                  alt={tpl.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-slate-400">
                                  <ImageIcon className="w-8 h-8" />
                                </div>
                              )}

                              {canEditCatalog && (
                                <label className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/75 text-white text-[11px] font-semibold cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setSelectedTplIds((prev) => [...prev, tpl.id]);
                                      } else {
                                        setSelectedTplIds((prev) =>
                                          prev.filter((id) => id !== tpl.id)
                                        );
                                      }
                                    }}
                                    className="accent-orange-500"
                                  />
                                  <span>Select</span>
                                </label>
                              )}

                              {canEditCatalog && (
                                <label className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950/80 hover:bg-orange-600 text-white text-xs font-semibold cursor-pointer transition-colors">
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>Upload Image</span>
                                  <input
                                    type="file"
                                    accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                                    className="hidden"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) handleTemplateImageUpload(tpl.id, file);
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                              )}
                            </div>

                            <div className="p-5 space-y-3 flex-1">
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                    Template Name
                                  </label>
                                  <input
                                    type="text"
                                    value={tpl.name}
                                    disabled={!canEditCatalog}
                                    onChange={(e) =>
                                      setTemplatesList((prev) =>
                                        prev.map((x) =>
                                          x.id === tpl.id ? { ...x, name: e.target.value } : x
                                        )
                                      )
                                    }
                                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                    Category
                                  </label>
                                  <input
                                    type="text"
                                    value={tpl.category}
                                    disabled={!canEditCatalog}
                                    onChange={(e) =>
                                      setTemplatesList((prev) =>
                                        prev.map((x) =>
                                          x.id === tpl.id ? { ...x, category: e.target.value } : x
                                        )
                                      )
                                    }
                                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                                  />
                                </div>
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                  Image URL or Uploaded Asset Path
                                </label>
                                <input
                                  type="text"
                                  value={tpl.previewImage}
                                  disabled={!canEditCatalog}
                                  onChange={(e) =>
                                    setTemplatesList((prev) =>
                                      prev.map((x) =>
                                        x.id === tpl.id
                                          ? { ...x, previewImage: e.target.value }
                                          : x
                                      )
                                    )
                                  }
                                  className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                  Tagline
                                </label>
                                <input
                                  type="text"
                                  value={tpl.tagline}
                                  disabled={!canEditCatalog}
                                  onChange={(e) =>
                                    setTemplatesList((prev) =>
                                      prev.map((x) =>
                                        x.id === tpl.id ? { ...x, tagline: e.target.value } : x
                                      )
                                    )
                                  }
                                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                  Description
                                </label>
                                <textarea
                                  rows={2}
                                  value={tpl.description}
                                  disabled={!canEditCatalog}
                                  onChange={(e) =>
                                    setTemplatesList((prev) =>
                                      prev.map((x) =>
                                        x.id === tpl.id
                                          ? { ...x, description: e.target.value }
                                          : x
                                      )
                                    )
                                  }
                                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                                />
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
                                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={tpl.isActive}
                                    disabled={!canEditCatalog}
                                    onChange={(e) =>
                                      setTemplatesList((prev) =>
                                        prev.map((x) =>
                                          x.id === tpl.id
                                            ? { ...x, isActive: e.target.checked }
                                            : x
                                        )
                                      )
                                    }
                                    className="accent-[#0B57D0]"
                                  />
                                  <span>Visible on Builder</span>
                                </label>

                                {canEditCatalog && (
                                  <div className="flex items-center gap-2">
                                    {isConfirmingDelete ? (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteTplId(null)}
                                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold"
                                        >
                                          Cancel
                                        </button>
                                        <button
                                          type="button"
                                          disabled={deletingTplId === tpl.id}
                                          onClick={() => handleDeleteTemplate(tpl)}
                                          className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold disabled:opacity-50"
                                        >
                                          {deletingTplId === tpl.id ? 'Deleting...' : 'Yes, Delete'}
                                        </button>
                                      </>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteTplId(tpl.id)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold"
                                          title="Delete template"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                          <span>Delete</span>
                                        </button>

                                        <button
                                          type="button"
                                          disabled={savingTplId === tpl.id}
                                          onClick={() => handleSaveTemplate(tpl)}
                                          className="px-4 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-50"
                                        >
                                          {savingTplId === tpl.id ? 'Saving...' : 'Save Template'}
                                        </button>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 4. PLANS & FEATURES TAB */}
              {activeTab === 'plans' && (
                <div className="max-w-6xl space-y-5">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                      Subscription Plans, Credit Tiers &amp; Features
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Customize pricing, monthly credits, and feature bullets — changes sync live to Plans &amp; Pricing.
                    </p>
                  </div>

                  <div className="grid md:grid-cols-2 gap-5">
                    {plansList.map((plan) => (
                      <div
                        key={plan.id}
                        className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-4"
                      >
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Plan Title
                            </label>
                            <input
                              type="text"
                              value={plan.name}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setPlansList((prev) =>
                                  prev.map((p) =>
                                    p.id === plan.id ? { ...p, name: e.target.value } : p
                                  )
                                )
                              }
                              className="w-full px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Base Price ($ USD/mo)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={plan.monthlyPriceUsd}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setPlansList((prev) =>
                                  prev.map((p) =>
                                    p.id === plan.id
                                      ? { ...p, monthlyPriceUsd: Number(e.target.value) }
                                      : p
                                  )
                                )
                              }
                              className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Subtitle
                            </label>
                            <input
                              type="text"
                              value={plan.subtitle}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setPlansList((prev) =>
                                  prev.map((p) =>
                                    p.id === plan.id ? { ...p, subtitle: e.target.value } : p
                                  )
                                )
                              }
                              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Default Monthly Credits
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={plan.defaultMonthlyCredits}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setPlansList((prev) =>
                                  prev.map((p) =>
                                    p.id === plan.id
                                      ? {
                                          ...p,
                                          defaultMonthlyCredits: Number(e.target.value),
                                        }
                                      : p
                                  )
                                )
                              }
                              className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                            />
                          </div>
                        </div>

                        {/* Editable Features List */}
                        <div className="space-y-2">
                          <div className="text-[11px] font-semibold text-slate-500">
                            Included Features
                          </div>
                          <div className="space-y-1.5">
                            {plan.features.map((feat, idx) => (
                              <div key={idx} className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={feat}
                                  disabled={!canEditCatalog}
                                  onChange={(e) =>
                                    setPlansList((prev) =>
                                      prev.map((p) =>
                                        p.id === plan.id
                                          ? {
                                              ...p,
                                              features: p.features.map((f, i) =>
                                                i === idx ? e.target.value : f
                                              ),
                                            }
                                          : p
                                      )
                                    )
                                  }
                                  className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                                />
                                {canEditCatalog && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPlansList((prev) =>
                                        prev.map((p) =>
                                          p.id === plan.id
                                            ? {
                                                ...p,
                                                features: p.features.filter((_, i) => i !== idx),
                                              }
                                            : p
                                        )
                                      )
                                    }
                                    className="p-1.5 text-slate-400 hover:text-red-500"
                                    title="Remove feature"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>

                          {canEditCatalog && (
                            <div className="flex items-center gap-2 pt-1">
                              <input
                                type="text"
                                value={newFeatureByPlan[plan.id] ?? ''}
                                onChange={(e) =>
                                  setNewFeatureByPlan((prev) => ({
                                    ...prev,
                                    [plan.id]: e.target.value,
                                  }))
                                }
                                placeholder="Add new plan feature..."
                                className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const text = (newFeatureByPlan[plan.id] ?? '').trim();
                                  if (!text) return;
                                  setPlansList((prev) =>
                                    prev.map((p) =>
                                      p.id === plan.id
                                        ? { ...p, features: [...p.features, text] }
                                        : p
                                    )
                                  );
                                  setNewFeatureByPlan((prev) => ({ ...prev, [plan.id]: '' }));
                                }}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold hover:border-orange-500"
                              >
                                Add
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Credit Tiers Editor */}
                        {plan.tiers.length > 0 && (
                          <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-white/10">
                            <div className="text-[11px] font-semibold text-slate-500">
                              Credit Volume Tiers (Credits / Monthly USD)
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                              {plan.tiers.map((tier, tIdx) => (
                                <div
                                  key={tIdx}
                                  className="flex items-center gap-1 p-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16]"
                                >
                                  <input
                                    type="number"
                                    value={tier.credits}
                                    disabled={!canEditCatalog}
                                    onChange={(e) =>
                                      setPlansList((prev) =>
                                        prev.map((p) =>
                                          p.id === plan.id
                                            ? {
                                                ...p,
                                                tiers: p.tiers.map((t, i) =>
                                                  i === tIdx
                                                    ? { ...t, credits: Number(e.target.value) }
                                                    : t
                                                ),
                                              }
                                            : p
                                        )
                                      )
                                    }
                                    className="w-16 px-1.5 py-1 text-[11px] font-mono bg-white dark:bg-[#0D1322] rounded border border-slate-200 dark:border-white/10"
                                  />
                                  <span className="text-[10px] text-slate-400">/$</span>
                                  <input
                                    type="number"
                                    value={tier.monthlyUsd}
                                    disabled={!canEditCatalog}
                                    onChange={(e) =>
                                      setPlansList((prev) =>
                                        prev.map((p) =>
                                          p.id === plan.id
                                            ? {
                                                ...p,
                                                tiers: p.tiers.map((t, i) =>
                                                  i === tIdx
                                                    ? { ...t, monthlyUsd: Number(e.target.value) }
                                                    : t
                                                ),
                                              }
                                            : p
                                        )
                                      )
                                    }
                                    className="w-14 px-1.5 py-1 text-[11px] font-mono bg-white dark:bg-[#0D1322] rounded border border-slate-200 dark:border-white/10"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/10">
                          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                            <input
                              type="checkbox"
                              checked={plan.highlighted}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setPlansList((prev) =>
                                  prev.map((p) =>
                                    p.id === plan.id
                                      ? { ...p, highlighted: e.target.checked }
                                      : p
                                  )
                                )
                              }
                              className="accent-orange-500"
                            />
                            <span>Highlight Popular</span>
                          </label>

                          {canEditCatalog && (
                            <button
                              type="button"
                              disabled={savingPlanId === plan.id}
                              onClick={() => handleSavePlan(plan)}
                              className="px-4 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-50"
                            >
                              {savingPlanId === plan.id ? 'Saving...' : 'Save Plan Changes'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4B. ALL APIS & VAULT (UNIFIED PLATFORM API KEYS & SETTINGS) */}
              {activeTab === 'api-vault' && !aiConfig && (
                <div className="max-w-3xl rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 flex items-center justify-between gap-4">
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    {loading ? 'Loading API Vault configuration...' : 'API Vault configuration could not be loaded yet.'}
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadAllAdminData()}
                    className="px-3 py-1.5 rounded-lg bg-[#0B57D0] text-white text-xs font-semibold shrink-0"
                  >
                    Retry
                  </button>
                </div>
              )}
              {activeTab === 'api-vault' && aiConfig && (
                <form onSubmit={handleSaveAllApis} className="max-w-6xl space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                        All Platform APIs, Tokens &amp; Infrastructure Vault
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Configure, test, and manage every AI, Payment, Cloud Hosting, cPanel, OAuth, Email, and Domain setting in one place. All keys are AES-256-GCM encrypted in PostgreSQL (and override .env when set).
                      </p>
                    </div>
                    {isSuperAdmin && (
                      <button
                        type="submit"
                        disabled={savingAllApis}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#155EEF] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold shrink-0"
                      >
                        {savingAllApis ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <KeyRound className="w-3.5 h-3.5" />
                        )}
                        <span>{savingAllApis ? 'Encrypting & Saving...' : 'Save All APIs & Settings'}</span>
                      </button>
                    )}
                  </div>

                  {/* Section 1: AI Engine APIs */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                          1. Multi-Agent AI Engine APIs
                        </h2>
                        <p className="text-[11px] text-slate-500">
                          Google AI Studio (Gemini), OpenRouter (DeepSeek V3 / Qwen Coder / R1), DeepSeek Direct, and Groq.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('ai')}
                        className="text-xs font-semibold text-[#155EEF] hover:underline"
                      >
                        Model Routing Settings →
                      </button>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                      {[
                        {
                          id: 'gemini' as const,
                          label: 'Google AI Studio / Gemini API Key',
                          envVar: 'GEMINI_API_KEY',
                          configured: aiConfig.keySource !== 'unconfigured',
                          canClear: aiConfig.hasOverrideKey,
                          masked: aiConfig.maskedKey,
                          sourceText:
                            aiConfig.keySource === 'database_override'
                              ? 'Saved in Admin DB'
                              : aiConfig.keySource === 'environment_secret'
                              ? 'Loaded from .env'
                              : 'Not set',
                          value: aiForm.apiKeyOverride,
                          onChange: (val: string) => setAiForm((f) => ({ ...f, apiKeyOverride: val })),
                          onClear: () => handleClearAISecret('clearApiKeyOverride', 'Gemini Override Key'),
                          placeholder: 'AIza...',
                        },
                        {
                          id: 'openrouter' as const,
                          label: 'OpenRouter API Key (DeepSeek V3 / Qwen)',
                          envVar: 'OPENROUTER_API_KEY',
                          configured: aiConfig.hasOpenrouterKey,
                          canClear: aiConfig.hasOpenrouterKey,
                          masked: aiConfig.maskedOpenrouterKey,
                          sourceText: aiConfig.hasOpenrouterKey ? 'Configured' : 'Not set',
                          value: aiForm.openrouterApiKey,
                          onChange: (val: string) => setAiForm((f) => ({ ...f, openrouterApiKey: val })),
                          onClear: () => handleClearAISecret('clearOpenrouterKey', 'OpenRouter API Key'),
                          placeholder: 'sk-or-v1-...',
                        },
                        {
                          id: 'deepseek' as const,
                          label: 'DeepSeek Direct API Key',
                          envVar: 'DEEPSEEK_API_KEY',
                          configured: aiConfig.hasDeepseekKey,
                          canClear: aiConfig.hasDeepseekKey,
                          masked: aiConfig.maskedDeepseekKey,
                          sourceText: aiConfig.hasDeepseekKey ? 'Configured' : 'Not set',
                          value: aiForm.deepseekApiKey,
                          onChange: (val: string) => setAiForm((f) => ({ ...f, deepseekApiKey: val })),
                          onClear: () => handleClearAISecret('clearDeepseekKey', 'DeepSeek Direct API Key'),
                          placeholder: 'sk-...',
                        },
                        {
                          id: 'groq' as const,
                          label: 'Groq Fast Inference API Key',
                          envVar: 'GROQ_API_KEY',
                          configured: aiConfig.hasGroqKey,
                          canClear: aiConfig.hasGroqKey,
                          masked: aiConfig.maskedGroqKey,
                          sourceText: aiConfig.hasGroqKey ? 'Configured' : 'Not set',
                          value: aiForm.groqApiKey,
                          onChange: (val: string) => setAiForm((f) => ({ ...f, groqApiKey: val })),
                          onClear: () => handleClearAISecret('clearGroqKey', 'Groq API Key'),
                          placeholder: 'gsk_...',
                        },
                      ].map((item) => {
                        const testState = providerTestResults[`ai:${item.id}`];
                        const isTesting = testingProviderKey === `ai:${item.id}`;
                        return (
                          <div
                            key={item.id}
                            className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white">
                                  {item.label}
                                </div>
                                <div className="text-[10px] font-mono text-slate-400">{item.envVar}</div>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  item.configured
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-slate-200 dark:bg-white/10 text-slate-500'
                                }`}
                              >
                                {item.sourceText}
                              </span>
                            </div>

                            <input
                              type="password"
                              disabled={!isSuperAdmin}
                              value={item.value}
                              onChange={(e) => item.onChange(e.target.value)}
                              placeholder={item.configured ? `Current: ${item.masked}` : item.placeholder}
                              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                            />

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                {canEditCatalog && (
                                  <button
                                    type="button"
                                    disabled={isTesting}
                                    onClick={() => handleTestAIProvider(item.id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-[11px] font-semibold hover:border-[#155EEF] disabled:opacity-50"
                                  >
                                    {isTesting && <Loader2 className="w-3 h-3 animate-spin" />}
                                    <span>Test Key</span>
                                  </button>
                                )}
                                {isSuperAdmin && item.canClear && (
                                  <button
                                    type="button"
                                    onClick={item.onClear}
                                    className="px-2.5 py-1 rounded-md border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 text-[11px] font-semibold hover:bg-red-50 dark:hover:bg-red-950/30"
                                  >
                                    Clear DB Key
                                  </button>
                                )}
                              </div>
                              {testState && (
                                <span
                                  className={`text-[11px] font-mono ${
                                    testState.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'
                                  }`}
                                >
                                  {testState.text}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Section 2: Payment Gateways */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-4">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        2. Payment Gateway APIs (East Africa Mobile Money &amp; Global Cards)
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Enable or disable billing gateways and store API secrets for Tanzania (M-Pesa, Mixx by Yas, Airtel Money, HaloPesa) and International cards.
                      </p>
                    </div>

                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {[
                        {
                          key: 'palmpesa',
                          title: 'Selcom Pay (Mobile Money · PalmPesa API v2)',
                          envVar: 'PALMPESA_API_TOKEN',
                          enabled: intForm.palmpesaEnabled,
                          onToggle: (v: boolean) => handleToggleGatewayEnabled('palmpesa', v),
                          hasKey: Boolean(integrations?.hasPalmpesaKey),
                          unreadable: Boolean(integrations?.unreadableKeys?.palmpesa),
                          masked: integrations?.maskedPalmpesaKey || 'Not set',
                          source: integrations?.keySources?.palmpesa,
                          value: intForm.palmpesaKey,
                          onChange: (v: string) => setIntForm((f) => ({ ...f, palmpesaKey: v })),
                          clearFlag: 'clearPalmpesaKey',
                          placeholder: 'Paste PalmPesa API Token Key (Bearer)',
                        },
                        {
                          key: 'azampay',
                          title: 'AzamPay (Tanzania)',
                          envVar: 'AZAMPAY_API_KEY',
                          enabled: intForm.azampayEnabled,
                          onToggle: (v: boolean) => handleToggleGatewayEnabled('azampay', v),
                          hasKey: Boolean(integrations?.hasAzampayKey),
                          unreadable: Boolean(integrations?.unreadableKeys?.azampay),
                          masked: integrations?.maskedAzampayKey || 'Not set',
                          source: integrations?.keySources?.azampay,
                          value: intForm.azampayKey,
                          onChange: (v: string) => setIntForm((f) => ({ ...f, azampayKey: v })),
                          clearFlag: 'clearAzampayKey',
                          placeholder: 'Paste AzamPay Key',
                        },
                        {
                          key: 'selcom',
                          title: 'Selcom Direct (Legacy — Off)',
                          envVar: 'SELCOM_API_KEY',
                          enabled: intForm.selcomEnabled,
                          onToggle: (v: boolean) => handleToggleGatewayEnabled('selcom', v),
                          hasKey: Boolean(integrations?.hasSelcomKey),
                          unreadable: Boolean(integrations?.unreadableKeys?.selcom),
                          masked: integrations?.maskedSelcomKey || 'Not set',
                          source: integrations?.keySources?.selcom,
                          value: intForm.selcomKey,
                          onChange: (v: string) => setIntForm((f) => ({ ...f, selcomKey: v })),
                          clearFlag: 'clearSelcomKey',
                          placeholder: 'Paste Legacy Selcom Secret (optional)',
                        },
                        {
                          key: 'flutterwave',
                          title: 'Flutterwave (East Africa)',
                          envVar: 'FLUTTERWAVE_SECRET_KEY',
                          enabled: intForm.flutterwaveEnabled,
                          onToggle: (v: boolean) => handleToggleGatewayEnabled('flutterwave', v),
                          hasKey: Boolean(integrations?.hasFlutterwaveKey),
                          unreadable: Boolean(integrations?.unreadableKeys?.flutterwave),
                          masked: integrations?.maskedFlutterwaveKey || 'Not set',
                          source: integrations?.keySources?.flutterwave,
                          value: intForm.flutterwaveKey,
                          onChange: (v: string) => setIntForm((f) => ({ ...f, flutterwaveKey: v })),
                          clearFlag: 'clearFlutterwaveKey',
                          testId: 'flutterwave' as const,
                          placeholder: 'FLWSECK-...',
                        },
                        {
                          key: 'stripe',
                          title: 'Stripe (Visa / Mastercard)',
                          envVar: 'STRIPE_SECRET_KEY',
                          enabled: intForm.stripeEnabled,
                          onToggle: (v: boolean) => handleToggleGatewayEnabled('stripe', v),
                          hasKey: Boolean(integrations?.hasStripeKey),
                          unreadable: Boolean(integrations?.unreadableKeys?.stripe),
                          masked: integrations?.maskedStripeKey || 'Not set',
                          source: integrations?.keySources?.stripe,
                          value: intForm.stripeKey,
                          onChange: (v: string) => setIntForm((f) => ({ ...f, stripeKey: v })),
                          clearFlag: 'clearStripeKey',
                          testId: 'stripe' as const,
                          placeholder: 'sk_live_...',
                        },
                        {
                          key: 'paypal',
                          title: 'PayPal (International)',
                          envVar: 'PAYPAL_CLIENT_SECRET',
                          enabled: intForm.paypalEnabled,
                          onToggle: (v: boolean) => handleToggleGatewayEnabled('paypal', v),
                          hasKey: Boolean(integrations?.hasPaypalKey),
                          unreadable: Boolean(integrations?.unreadableKeys?.paypal),
                          masked: integrations?.maskedPaypalKey || 'Not set',
                          source: integrations?.keySources?.paypal,
                          value: intForm.paypalKey,
                          onChange: (v: string) => setIntForm((f) => ({ ...f, paypalKey: v })),
                          clearFlag: 'clearPaypalKey',
                          placeholder: 'Paste PayPal Secret',
                        },
                      ].map((gw) => {
                        const gwId = gw.key as PaymentGatewayId;
                        const gwRule = intForm.gatewayRules[gwId];
                        const testState = gw.testId ? providerTestResults[`int:${gw.testId}`] : undefined;
                        const isTesting = gw.testId ? testingProviderKey === `int:${gw.testId}` : false;
                        const needsResave = gw.unreadable && !gw.hasKey;
                        return (
                          <div
                            key={gw.key}
                            className={`p-4 rounded-xl border bg-slate-50 dark:bg-[#060B16] space-y-2.5 ${
                              needsResave
                                ? 'border-amber-400 dark:border-amber-500/60'
                                : 'border-slate-200 dark:border-white/10'
                            }`}
                          >
                            <label className="flex items-center justify-between gap-2 text-xs font-bold cursor-pointer">
                              <span className="truncate">{gw.title}</span>
                              <span className="inline-flex items-center gap-1.5 shrink-0">
                                {togglingGatewayKey === `${gwId}:enabled` && (
                                  <Loader2 className="w-3 h-3 animate-spin text-orange-500" />
                                )}
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${
                                    !gw.enabled
                                      ? 'bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                                      : gw.hasKey
                                      ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                  }`}
                                >
                                  {!gw.enabled ? 'Off' : gw.hasKey ? 'Active' : 'Needs Token'}
                                </span>
                                <input
                                  type="checkbox"
                                  disabled={!isSuperAdmin || togglingGatewayKey === `${gwId}:enabled`}
                                  checked={gw.enabled}
                                  onChange={(e) => gw.onToggle(e.target.checked)}
                                  className="w-4 h-4 accent-orange-500 cursor-pointer disabled:cursor-not-allowed"
                                />
                              </span>
                            </label>
                            <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
                              <span>{gw.envVar}</span>
                              <span
                                className={
                                  gw.hasKey
                                    ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                    : needsResave
                                    ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                    : ''
                                }
                              >
                                {gw.source === 'database'
                                  ? 'DB Encrypted'
                                  : gw.source === 'env'
                                  ? '.env'
                                  : needsResave
                                  ? 'Key unreadable — re-save'
                                  : 'Not set'}
                              </span>
                            </div>
                            {needsResave && (
                              <div className="rounded-lg border border-amber-300/80 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 px-2.5 py-1.5 text-[10px] text-amber-800 dark:text-amber-200 leading-snug">
                                Saved encrypted token could not be decrypted with the current server key. Paste the token again and click Save (or set {gw.envVar} in <span className="font-mono">.env</span>).
                              </div>
                            )}
                            <input
                              type="password"
                              disabled={!isSuperAdmin}
                              value={gw.value}
                              onChange={(e) => gw.onChange(e.target.value)}
                              placeholder={gw.hasKey ? `Saved: ${gw.masked}` : gw.placeholder}
                              className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                            />
                            <div className="space-y-1.5 pt-1 border-t border-slate-200/70 dark:border-white/10">
                              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                Supported Countries (ISO codes, e.g. TZ, KE, UG or * for Global)
                              </label>
                              <input
                                type="text"
                                disabled={!isSuperAdmin}
                                value={gwRule.supportedCountries.join(', ')}
                                onChange={(e) =>
                                  updateGatewayRule(gwId, {
                                    supportedCountries: parseSupportedCountriesList(
                                      e.target.value,
                                      DEFAULT_GATEWAY_RULES[gwId].supportedCountries
                                    ),
                                  })
                                }
                                placeholder={DEFAULT_GATEWAY_RULES[gwId].supportedCountries.join(', ')}
                                className="w-full px-2.5 py-1 text-[11px] font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                              />
                              <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    disabled={
                                      !isSuperAdmin ||
                                      togglingGatewayKey === `${gwId}:supportsMobileMoney`
                                    }
                                    checked={gwRule.supportsMobileMoney}
                                    onChange={(e) =>
                                      handleToggleGatewayCapability(
                                        gwId,
                                        'supportsMobileMoney',
                                        e.target.checked
                                      )
                                    }
                                    className="w-3.5 h-3.5 accent-orange-500 cursor-pointer disabled:cursor-not-allowed"
                                  />
                                  <span>Mobile Money</span>
                                </label>
                                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    disabled={
                                      !isSuperAdmin || togglingGatewayKey === `${gwId}:supportsCard`
                                    }
                                    checked={gwRule.supportsCard}
                                    onChange={(e) =>
                                      handleToggleGatewayCapability(
                                        gwId,
                                        'supportsCard',
                                        e.target.checked
                                      )
                                    }
                                    className="w-3.5 h-3.5 accent-[#0B57D0] cursor-pointer disabled:cursor-not-allowed"
                                  />
                                  <span>Card</span>
                                </label>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              {gw.testId && canEditCatalog && (
                                <button
                                  type="button"
                                  disabled={isTesting}
                                  onClick={() => handleTestIntegrationProvider(gw.testId!)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-[10px] font-semibold"
                                >
                                  {isTesting && <Loader2 className="w-3 h-3 animate-spin" />}
                                  <span>Test</span>
                                </button>
                              )}
                              {isSuperAdmin && ((gw.hasKey && gw.source === 'database') || gw.unreadable) && (
                                <button
                                  type="button"
                                  onClick={() => handleClearIntegrationSecret(gw.clearFlag, gw.title)}
                                  className="px-2 py-1 rounded border border-red-200 dark:border-red-900/50 text-red-600 text-[10px] font-semibold"
                                >
                                  Clear
                                </button>
                              )}
                              {testState && (
                                <span className={`text-[10px] font-mono ${testState.ok ? 'text-emerald-600' : 'text-red-500'}`}>
                                  {testState.text}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2.5">
                        <label className="flex items-center justify-between gap-2 text-xs font-bold cursor-pointer">
                          <span>WhatsApp Manual Checkout</span>
                          <span className="inline-flex items-center gap-1.5 shrink-0">
                            {togglingGatewayKey === 'whatsapp:enabled' && (
                              <Loader2 className="w-3 h-3 animate-spin text-emerald-600" />
                            )}
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${
                                intForm.whatsappEnabled
                                  ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {intForm.whatsappEnabled ? 'On' : 'Off'}
                            </span>
                            <input
                              type="checkbox"
                              disabled={!isSuperAdmin || togglingGatewayKey === 'whatsapp:enabled'}
                              checked={intForm.whatsappEnabled}
                              onChange={(e) => handleToggleWhatsappEnabled(e.target.checked)}
                              className="w-4 h-4 accent-emerald-600 cursor-pointer disabled:cursor-not-allowed"
                            />
                          </span>
                        </label>
                        <div className="text-[10px] text-slate-400">
                          When enabled with a valid merchant phone, customers see the WhatsApp Order option in Checkout.
                        </div>
                        <input
                          type="text"
                          disabled={!isSuperAdmin}
                          value={intForm.whatsappMerchantPhone}
                          onChange={(e) =>
                            setIntForm((f) => ({ ...f, whatsappMerchantPhone: e.target.value }))
                          }
                          placeholder="+255755000000"
                          className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 3: Preview Deployment Mode & Optional cPanel */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                          3. Preview Deployment Mode &amp; Optional cPanel Hosting (*.{activePublishDomain})
                        </h2>
                        <p className="text-[11px] text-slate-500">
                          Apps deploy cleanly in Preview Mode (/app/*) with no VPS, Docker, or Cloudflare credentials required during development.
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-md text-[10px] font-semibold border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        Preview Mode Active
                      </span>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Future Production Hosting Deferred
                        </div>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          External VPS, Docker build agents, and Cloudflare DNS/SSL integration are disabled for development. Database records and domain reservations remain ready for when you launch.
                        </p>
                      </div>

                      <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>cPanel Hosting API</span>
                          <span className="text-[10px] font-mono text-slate-400">
                            {integrations?.hasCpanelToken ? 'Configured' : 'Optional'}
                          </span>
                        </div>
                        <input
                          type="text"
                          disabled={!isSuperAdmin}
                          value={intForm.cpanelHost}
                          onChange={(e) => setIntForm((f) => ({ ...f, cpanelHost: e.target.value }))}
                          placeholder={`https://server.${activeStudioDomain}:2083`}
                          className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            disabled={!isSuperAdmin}
                            value={intForm.cpanelUsername}
                            onChange={(e) =>
                              setIntForm((f) => ({ ...f, cpanelUsername: e.target.value }))
                            }
                            placeholder="cPanel Username"
                            className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                          />
                          <input
                            type="password"
                            disabled={!isSuperAdmin}
                            value={intForm.cpanelToken}
                            onChange={(e) =>
                              setIntForm((f) => ({ ...f, cpanelToken: e.target.value }))
                            }
                            placeholder={
                              integrations?.hasCpanelToken
                                ? `Token: ${integrations.maskedCpanelToken}`
                                : 'cPanel API Token'
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                          />
                        </div>
                        {isSuperAdmin && integrations?.keySources?.cpanel === 'database' && (
                          <button
                            type="button"
                            onClick={() => handleClearIntegrationSecret('clearCpanelToken', 'cPanel API Token')}
                            className="px-2 py-1 rounded border border-red-200 text-red-600 text-[10px] font-semibold"
                          >
                            Clear Token
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Section 4: OAuth, Email & Platform Domains */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-4">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        4. OAuth Secrets, Email Service &amp; Selvix Domains
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Manage GitHub &amp; Supabase OAuth secrets, Resend transactional email API key, support email, and Selvix builder domains.
                      </p>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                      {/* Google OAuth Credentials */}
                      <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2.5">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>Google Sign-In OAuth (Production Domain)</span>
                          <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                            {integrations?.hasGoogleOauth ? 'Configured' : 'GOOGLE_OAUTH_CLIENT_ID'}
                          </span>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            disabled={!isSuperAdmin}
                            value={intForm.googleClientId}
                            onChange={(e) =>
                              setIntForm((f) => ({ ...f, googleClientId: e.target.value }))
                            }
                            placeholder={
                              integrations?.googleClientId || 'xxxx.apps.googleusercontent.com'
                            }
                            className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                          />
                          <input
                            type="password"
                            disabled={!isSuperAdmin}
                            value={intForm.googleClientSecret}
                            onChange={(e) =>
                              setIntForm((f) => ({ ...f, googleClientSecret: e.target.value }))
                            }
                            placeholder={
                              integrations?.hasGoogleOauth
                                ? `Saved: ${integrations.maskedGoogleOauth}`
                                : 'Google Client Secret (GOCSPX-...)'
                            }
                            className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                          />
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 space-y-1 font-mono break-all">
                          <div className="flex items-center justify-between gap-2">
                            <span>
                              JS Origin: https://{domainForm.studioDomain || integrations?.primaryDomain || 'builder.selvixtech.online'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyDnsValue(
                                  'google-origin',
                                  `https://${domainForm.studioDomain || integrations?.primaryDomain || 'builder.selvixtech.online'}`
                                )
                              }
                              className="text-[#0B57D0] hover:underline shrink-0"
                            >
                              {copiedDnsId === 'google-origin' ? 'Copied' : 'Copy'}
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span>
                              Redirect URI: https://{domainForm.studioDomain || integrations?.primaryDomain || 'builder.selvixtech.online'}/api/auth/google/callback
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyDnsValue(
                                  'google-callback',
                                  `https://${domainForm.studioDomain || integrations?.primaryDomain || 'builder.selvixtech.online'}/api/auth/google/callback`
                                )
                              }
                              className="text-[#0B57D0] hover:underline shrink-0"
                            >
                              {copiedDnsId === 'google-callback' ? 'Copied' : 'Copy'}
                            </button>
                          </div>
                        </div>
                        {isSuperAdmin && integrations?.hasGoogleOauth && (
                          <button
                            type="button"
                            onClick={() => handleClearIntegrationSecret('clearGoogleOauth', 'Google OAuth Credentials')}
                            className="px-2 py-1 rounded border border-red-200 text-red-600 text-[10px] font-semibold"
                          >
                            Clear Google OAuth
                          </button>
                        )}
                      </div>

                      {/* GitHub OAuth Credentials */}
                      <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2.5">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>GitHub Sign-In OAuth</span>
                          <span className="text-[10px] font-mono text-slate-400">
                            {integrations?.hasGithubOauth ? 'Configured' : 'GITHUB_CLIENT_ID'}
                          </span>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            disabled={!isSuperAdmin}
                            value={intForm.githubClientId}
                            onChange={(e) =>
                              setIntForm((f) => ({ ...f, githubClientId: e.target.value }))
                            }
                            placeholder={integrations?.githubClientId || 'GitHub Client ID (Ov23li...)'}
                            className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                          />
                          <input
                            type="password"
                            disabled={!isSuperAdmin}
                            value={intForm.githubOauthSecret}
                            onChange={(e) =>
                              setIntForm((f) => ({ ...f, githubOauthSecret: e.target.value }))
                            }
                            placeholder={
                              integrations?.hasGithubOauth
                                ? `Saved: ${integrations.maskedGithubOauth}`
                                : 'GitHub Client Secret'
                            }
                            className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400 font-mono break-all">
                          <span>
                            Callback: https://{domainForm.studioDomain || integrations?.primaryDomain || 'builder.selvixtech.online'}/api/auth/github/callback
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyDnsValue(
                                'github-callback',
                                `https://${domainForm.studioDomain || integrations?.primaryDomain || 'builder.selvixtech.online'}/api/auth/github/callback`
                              )
                            }
                            className="text-[#0B57D0] hover:underline shrink-0"
                          >
                            {copiedDnsId === 'github-callback' ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        {isSuperAdmin && integrations?.keySources?.github === 'database' && (
                          <button
                            type="button"
                            onClick={() => handleClearIntegrationSecret('clearGithubOauth', 'GitHub OAuth Secret')}
                            className="px-2 py-1 rounded border border-red-200 text-red-600 text-[10px] font-semibold"
                          >
                            Clear GitHub OAuth
                          </button>
                        )}
                      </div>

                      <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>Supabase Auth URL / Secret</span>
                          <span className="text-[10px] font-mono text-slate-400">SUPABASE_URL</span>
                        </div>
                        <input
                          type="password"
                          disabled={!isSuperAdmin}
                          value={intForm.supabaseOauthSecret}
                          onChange={(e) =>
                            setIntForm((f) => ({ ...f, supabaseOauthSecret: e.target.value }))
                          }
                          placeholder={
                            integrations?.hasSupabaseOauth
                              ? `Saved: ${integrations.maskedSupabaseOauth}`
                              : 'https://xxxx.supabase.co/auth/v1/callback'
                          }
                          className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                        />
                        <p className="text-[10px] text-slate-400 font-mono break-all">
                          Redirect: https://{domainForm.studioDomain || integrations?.primaryDomain || 'builder.selvixtech.online'}/api/auth/github/supabase-callback
                        </p>
                        {isSuperAdmin && integrations?.keySources?.supabase === 'database' && (
                          <button
                            type="button"
                            onClick={() => handleClearIntegrationSecret('clearSupabaseOauth', 'Supabase OAuth Secret')}
                            className="px-2 py-1 rounded border border-red-200 text-red-600 text-[10px] font-semibold"
                          >
                            Clear
                          </button>
                        )}
                      </div>

                      <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>Resend Email API Key</span>
                          <span className="text-[10px] font-mono text-slate-400">RESEND_API_KEY</span>
                        </div>
                        <input
                          type="password"
                          disabled={!isSuperAdmin}
                          value={intForm.resendKey}
                          onChange={(e) => setIntForm((f) => ({ ...f, resendKey: e.target.value }))}
                          placeholder={
                            integrations?.hasResendKey
                              ? `Saved: ${integrations.maskedResendKey}`
                              : 're_...'
                          }
                          className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={testingProviderKey === 'int:resend'}
                            onClick={() => handleTestIntegrationProvider('resend')}
                            className="px-2 py-1 rounded border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-[10px] font-semibold"
                          >
                            Test Key
                          </button>
                          {isSuperAdmin && integrations?.keySources?.resend === 'database' && (
                            <button
                              type="button"
                              onClick={() => handleClearIntegrationSecret('clearResendKey', 'Resend API Key')}
                              className="px-2 py-1 rounded border border-red-200 text-red-600 text-[10px] font-semibold"
                            >
                              Clear
                            </button>
                          )}
                          {providerTestResults['int:resend'] && (
                            <span
                              className={`text-[10px] font-mono ${
                                providerTestResults['int:resend'].ok ? 'text-emerald-600' : 'text-red-500'
                              }`}
                            >
                              {providerTestResults['int:resend'].text}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2">
                        <label className="block text-xs font-bold">Platform Support Email</label>
                        <input
                          type="email"
                          disabled={!isSuperAdmin}
                          value={intForm.supportEmail}
                          onChange={(e) =>
                            setIntForm((f) => ({ ...f, supportEmail: e.target.value }))
                          }
                          placeholder={defaultDomains.supportEmail}
                          className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                        />
                      </div>

                      <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2">
                        <label className="block text-xs font-bold">Primary Builder Domain</label>
                        <input
                          type="text"
                          disabled={!isSuperAdmin}
                          value={intForm.primaryDomain}
                          onChange={(e) =>
                            setIntForm((f) => ({ ...f, primaryDomain: e.target.value }))
                          }
                          placeholder={defaultDomains.studioDomain}
                          className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                        />
                      </div>

                      <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2">
                        <label className="block text-xs font-bold">Published Projects Base Domain</label>
                        <input
                          type="text"
                          disabled={!isSuperAdmin}
                          value={intForm.wildcardDomain}
                          onChange={(e) =>
                            setIntForm((f) => ({
                              ...f,
                              wildcardDomain: e.target.value,
                              hostingBaseDomain: e.target.value,
                            }))
                          }
                          placeholder={defaultDomains.publishDomain}
                          className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                        />
                      </div>
                    </div>
                  </div>

                  {isSuperAdmin && (
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingAllApis}
                        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#155EEF] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold"
                      >
                        {savingAllApis ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        <span>{savingAllApis ? 'Encrypting & Saving...' : 'Save All APIs & Settings'}</span>
                      </button>
                    </div>
                  )}
                </form>
              )}

              {/* 5. MULTI-AGENT AI & PROVIDER API KEYS TAB */}
              {activeTab === 'ai' && !aiConfig && (
                <div className="max-w-3xl rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 flex items-center justify-between gap-4">
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    {loading ? 'Loading Multi-Agent AI settings...' : 'Multi-Agent AI settings could not be loaded yet.'}
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadAllAdminData()}
                    className="px-3 py-1.5 rounded-lg bg-[#0B57D0] text-white text-xs font-semibold shrink-0"
                  >
                    Retry
                  </button>
                </div>
              )}
              {activeTab === 'ai' && aiConfig && (
                <div className="max-w-5xl space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                      Multi-Agent AI Engine &amp; Provider API Keys
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Assign models per tier &amp; agent role (Architect, Coder, Auto-Debugger) and paste AES-256-GCM encrypted keys for Gemini, OpenRouter, DeepSeek, or Groq whenever ready.
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-white/10">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 flex-1">
                        <div>
                          <div className="text-[11px] text-slate-500">Gemini ({aiConfig.keySource})</div>
                          <div className="text-xs font-mono font-bold mt-0.5">{aiConfig.maskedKey}</div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500">OpenRouter</div>
                          <div className="text-xs font-mono font-bold mt-0.5">
                            {aiConfig.hasOpenrouterKey ? aiConfig.maskedOpenrouterKey : 'Not set'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500">DeepSeek Direct</div>
                          <div className="text-xs font-mono font-bold mt-0.5">
                            {aiConfig.hasDeepseekKey ? aiConfig.maskedDeepseekKey : 'Not set'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500">Groq</div>
                          <div className="text-xs font-mono font-bold mt-0.5">
                            {aiConfig.hasGroqKey ? aiConfig.maskedGroqKey : 'Not set'}
                          </div>
                        </div>
                      </div>

                      {canEditCatalog && (
                        <button
                          type="button"
                          disabled={testingAI}
                          onClick={handleTestAI}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold disabled:opacity-50 shrink-0"
                        >
                          {testingAI ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Cpu className="w-3.5 h-3.5" />
                          )}
                          <span>Test Live Gemini Connection</span>
                        </button>
                      )}
                    </div>

                    {aiTestResult && (
                      <div className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] px-4 py-2.5 text-xs font-mono">
                        {aiTestResult}
                      </div>
                    )}

                    {/* Multi-Agent Pipeline & Tier Routing */}
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Primary / Default Model
                        </label>
                        <select
                          value={aiForm.activeModel}
                          disabled={!isSuperAdmin}
                          onChange={(e) =>
                            setAiForm((f) => ({ ...f, activeModel: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        >
                          <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                          <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
                          <option value="gemini-4-neon">gemini-4-neon (Paid Key)</option>
                          <option value="gemini-4-carbon">gemini-4-carbon (Paid Key)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Free Tier Model
                        </label>
                        <select
                          value={aiForm.freeTierModel}
                          disabled={!isSuperAdmin}
                          onChange={(e) =>
                            setAiForm((f) => ({ ...f, freeTierModel: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        >
                          <option value="gemini-4-hydrogen">gemini-4-hydrogen (Recommended)</option>
                          <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (Fast &amp; Low Cost)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Pro / White-Label Model
                        </label>
                        <select
                          value={aiForm.proTierModel}
                          disabled={!isSuperAdmin}
                          onChange={(e) =>
                            setAiForm((f) => ({ ...f, proTierModel: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        >
                          <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                          <option value="gemini-4-neon">gemini-4-neon (Paid Key)</option>
                          <option value="gemini-4-carbon">gemini-4-carbon (Paid Key)</option>
                          <option value="deepseek/deepseek-chat-v3-0324">DeepSeek V3 (OpenRouter)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Agent 1 — Architect (Planner)
                        </label>
                        <select
                          value={aiForm.architectModel}
                          disabled={!isSuperAdmin}
                          onChange={(e) =>
                            setAiForm((f) => ({ ...f, architectModel: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        >
                          <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                          <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
                          <option value="gemini-4-carbon">gemini-4-carbon (Paid Key)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Agent 2 — Coder (Builder)
                        </label>
                        <select
                          value={aiForm.coderModel}
                          disabled={!isSuperAdmin}
                          onChange={(e) =>
                            setAiForm((f) => ({ ...f, coderModel: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        >
                          <option value="deepseek/deepseek-chat-v3-0324">DeepSeek V3 (OpenRouter)</option>
                          <option value="deepseek-chat">DeepSeek V3 (Direct API)</option>
                          <option value="qwen/qwen-2.5-coder-32b-instruct">Qwen 2.5 Coder 32B (OpenRouter)</option>
                          <option value="llama-3.3-70b-versatile">Llama 3.3 70B (Groq)</option>
                          <option value="gemini-4-hydrogen">gemini-4-hydrogen (Gemini Fallback)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Agent 3 — Auto-Debugger
                        </label>
                        <select
                          value={aiForm.debuggerModel}
                          disabled={!isSuperAdmin}
                          onChange={(e) =>
                            setAiForm((f) => ({ ...f, debuggerModel: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        >
                          <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                          <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
                          <option value="deepseek/deepseek-r1">DeepSeek R1 (OpenRouter)</option>
                          <option value="deepseek-reasoner">DeepSeek R1 (Direct API)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Fallback Model
                        </label>
                        <select
                          value={aiForm.fallbackModel}
                          disabled={!isSuperAdmin}
                          onChange={(e) =>
                            setAiForm((f) => ({ ...f, fallbackModel: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        >
                          <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                          <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Max Tokens Per Generation
                        </label>
                        <input
                          type="number"
                          value={aiForm.maxTokensPerRequest}
                          disabled={!isSuperAdmin}
                          onChange={(e) =>
                            setAiForm((f) => ({
                              ...f,
                              maxTokensPerRequest: Number(e.target.value),
                            }))
                          }
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Daily Free Tier Credits
                        </label>
                        <input
                          type="number"
                          value={aiForm.dailyFreeCredits}
                          disabled={!isSuperAdmin}
                          onChange={(e) =>
                            setAiForm((f) => ({
                              ...f,
                              dailyFreeCredits: Number(e.target.value),
                            }))
                          }
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        />
                      </div>
                    </div>

                    {isSuperAdmin ? (
                      <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-white/10">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Provider API Keys (AES-256-GCM Encrypted Server-Side — Leave blank to keep existing / use .env)
                        </div>

                        <div className="grid sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                Google AI Studio / Gemini API Key
                              </label>
                              <button
                                type="button"
                                onClick={() => handleTestAIProvider('gemini')}
                                className="text-[11px] font-semibold text-[#155EEF] hover:underline"
                              >
                                Test
                              </button>
                            </div>
                            <input
                              type="password"
                              value={aiForm.apiKeyOverride}
                              onChange={(e) =>
                                setAiForm((f) => ({ ...f, apiKeyOverride: e.target.value }))
                              }
                              placeholder={`Current: ${aiConfig.maskedKey}`}
                              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                OpenRouter API Key (DeepSeek V3 / Qwen Coder)
                              </label>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleTestAIProvider('openrouter')}
                                  className="text-[11px] font-semibold text-[#155EEF] hover:underline"
                                >
                                  Test
                                </button>
                                {aiConfig.hasOpenrouterKey && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleClearAISecret('clearOpenrouterKey', 'OpenRouter API Key')
                                    }
                                    className="text-[11px] font-semibold text-red-600 hover:underline"
                                  >
                                    Clear
                                  </button>
                                )}
                              </div>
                            </div>
                            <input
                              type="password"
                              value={aiForm.openrouterApiKey}
                              onChange={(e) =>
                                setAiForm((f) => ({ ...f, openrouterApiKey: e.target.value }))
                              }
                              placeholder={
                                aiConfig.hasOpenrouterKey
                                  ? `Current: ${aiConfig.maskedOpenrouterKey}`
                                  : 'sk-or-v1-...'
                              }
                              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                DeepSeek Direct API Key
                              </label>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleTestAIProvider('deepseek')}
                                  className="text-[11px] font-semibold text-[#155EEF] hover:underline"
                                >
                                  Test
                                </button>
                                {aiConfig.hasDeepseekKey && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleClearAISecret('clearDeepseekKey', 'DeepSeek Direct API Key')
                                    }
                                    className="text-[11px] font-semibold text-red-600 hover:underline"
                                  >
                                    Clear
                                  </button>
                                )}
                              </div>
                            </div>
                            <input
                              type="password"
                              value={aiForm.deepseekApiKey}
                              onChange={(e) =>
                                setAiForm((f) => ({ ...f, deepseekApiKey: e.target.value }))
                              }
                              placeholder={
                                aiConfig.hasDeepseekKey
                                  ? `Current: ${aiConfig.maskedDeepseekKey}`
                                  : 'sk-...'
                              }
                              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                Groq Fast Inference API Key
                              </label>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleTestAIProvider('groq')}
                                  className="text-[11px] font-semibold text-[#155EEF] hover:underline"
                                >
                                  Test
                                </button>
                                {aiConfig.hasGroqKey && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleClearAISecret('clearGroqKey', 'Groq API Key')
                                    }
                                    className="text-[11px] font-semibold text-red-600 hover:underline"
                                  >
                                    Clear
                                  </button>
                                )}
                              </div>
                            </div>
                            <input
                              type="password"
                              value={aiForm.groqApiKey}
                              onChange={(e) =>
                                setAiForm((f) => ({ ...f, groqApiKey: e.target.value }))
                              }
                              placeholder={
                                aiConfig.hasGroqKey
                                  ? `Current: ${aiConfig.maskedGroqKey}`
                                  : 'gsk_...'
                              }
                              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                            />
                          </div>
                        </div>

                        {(['gemini', 'openrouter', 'deepseek', 'groq'] as const).some(
                          (k) => providerTestResults[`ai:${k}`]
                        ) && (
                          <div className="grid sm:grid-cols-2 gap-2">
                            {(['gemini', 'openrouter', 'deepseek', 'groq'] as const).map((k) => {
                              const r = providerTestResults[`ai:${k}`];
                              if (!r) return null;
                              return (
                                <div
                                  key={k}
                                  className={`px-3 py-2 rounded-lg border text-[11px] font-mono ${
                                    r.ok
                                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-300'
                                      : 'border-red-200 bg-red-50/70 text-red-700 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-300'
                                  }`}
                                >
                                  <strong className="uppercase">{k}:</strong> {r.text}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-5 pt-1">
                          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={aiForm.multiAgentEnabled}
                              onChange={(e) =>
                                setAiForm((f) => ({ ...f, multiAgentEnabled: e.target.checked }))
                              }
                              className="accent-[#0B57D0]"
                            />
                            <span>Enable Multi-Agent Pipeline (Architect + Coder + Auto-Debugger)</span>
                          </label>

                          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={aiForm.defaultWatermarkEnabled}
                              onChange={(e) =>
                                setAiForm((f) => ({
                                  ...f,
                                  defaultWatermarkEnabled: e.target.checked,
                                }))
                              }
                              className="accent-orange-500"
                            />
                            <span>Show Viral Watermark on Free / Low-Tier Live Sites</span>
                          </label>

                          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={aiForm.maintenanceMode}
                              onChange={(e) =>
                                setAiForm((f) => ({ ...f, maintenanceMode: e.target.checked }))
                              }
                              className="accent-red-500"
                            />
                            <span>Pause AI Code Generation (Maintenance Mode)</span>
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 pt-2">
                          <button
                            type="button"
                            onClick={() => handleSaveAIConfig(false)}
                            className="px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold"
                          >
                            Save AI &amp; Multi-Agent Configuration
                          </button>

                          {aiConfig.hasOverrideKey && (
                            <button
                              type="button"
                              onClick={() => handleSaveAIConfig(true)}
                              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold hover:border-orange-500"
                            >
                              Revert Gemini to Environment Secret
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                        <span>
                          Only Super Admin can modify AI API secrets or switch platform models.
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 5B. PAYMENT GATEWAYS, HIDDEN CLOUD ENGINES & TRANSACTIONS LEDGER */}
              {activeTab === 'integrations' && (
                <div className="max-w-6xl space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                        Payment Gateways, Private Cloud Engines &amp; Transactions
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Configure encrypted API keys for Tanzania/East Africa &amp; International billing, WhatsApp merchant orders, cPanel/Resend, OAuth, and Private Edge Hosting tokens.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('api-vault')}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold hover:border-[#155EEF]"
                    >
                      Open Unified API Vault
                    </button>
                  </div>

                  <form
                    onSubmit={handleSaveIntegrations}
                    className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-6"
                  >
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                        Country-Aware Payment Gateways
                      </h2>
                      <p className="text-[11px] text-slate-500 mb-3">
                        Checkout shows ONLY gateways that are enabled, have an API key stored, and match the customer&apos;s detected or selected country.
                      </p>
                      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {(
                          [
                            {
                              id: 'palmpesa' as PaymentGatewayId,
                              envVar: 'PALMPESA_API_TOKEN',
                              enabled: intForm.palmpesaEnabled,
                              onToggle: (v: boolean) => handleToggleGatewayEnabled('palmpesa', v),
                              keyVal: intForm.palmpesaKey,
                              onKeyChange: (v: string) => setIntForm((f) => ({ ...f, palmpesaKey: v })),
                              hasKey: Boolean(integrations?.hasPalmpesaKey),
                              unreadable: Boolean(integrations?.unreadableKeys?.palmpesa),
                              source: integrations?.keySources?.palmpesa,
                              clearFlag: 'clearPalmpesaKey',
                              maskedKey: integrations?.maskedPalmpesaKey || '',
                              placeholder: 'PALMPESA_API_TOKEN (Required Token Key)',
                            },
                            {
                              id: 'azampay' as PaymentGatewayId,
                              envVar: 'AZAMPAY_API_KEY',
                              enabled: intForm.azampayEnabled,
                              onToggle: (v: boolean) => handleToggleGatewayEnabled('azampay', v),
                              keyVal: intForm.azampayKey,
                              onKeyChange: (v: string) => setIntForm((f) => ({ ...f, azampayKey: v })),
                              hasKey: Boolean(integrations?.hasAzampayKey),
                              unreadable: Boolean(integrations?.unreadableKeys?.azampay),
                              source: integrations?.keySources?.azampay,
                              clearFlag: 'clearAzampayKey',
                              maskedKey: integrations?.maskedAzampayKey || '',
                              placeholder: 'Paste AzamPay API Key / Token',
                            },
                            {
                              id: 'selcom' as PaymentGatewayId,
                              envVar: 'SELCOM_API_KEY',
                              enabled: intForm.selcomEnabled,
                              onToggle: (v: boolean) => handleToggleGatewayEnabled('selcom', v),
                              keyVal: intForm.selcomKey,
                              onKeyChange: (v: string) => setIntForm((f) => ({ ...f, selcomKey: v })),
                              hasKey: Boolean(integrations?.hasSelcomKey),
                              unreadable: Boolean(integrations?.unreadableKeys?.selcom),
                              source: integrations?.keySources?.selcom,
                              clearFlag: 'clearSelcomKey',
                              maskedKey: integrations?.maskedSelcomKey || '',
                              placeholder: 'Paste Selcom API Secret',
                            },
                            {
                              id: 'flutterwave' as PaymentGatewayId,
                              envVar: 'FLUTTERWAVE_SECRET_KEY',
                              enabled: intForm.flutterwaveEnabled,
                              onToggle: (v: boolean) => handleToggleGatewayEnabled('flutterwave', v),
                              keyVal: intForm.flutterwaveKey,
                              onKeyChange: (v: string) => setIntForm((f) => ({ ...f, flutterwaveKey: v })),
                              hasKey: Boolean(integrations?.hasFlutterwaveKey),
                              unreadable: Boolean(integrations?.unreadableKeys?.flutterwave),
                              source: integrations?.keySources?.flutterwave,
                              clearFlag: 'clearFlutterwaveKey',
                              maskedKey: integrations?.maskedFlutterwaveKey || '',
                              placeholder: 'FLWSECK-...',
                            },
                            {
                              id: 'stripe' as PaymentGatewayId,
                              envVar: 'STRIPE_SECRET_KEY',
                              enabled: intForm.stripeEnabled,
                              onToggle: (v: boolean) => handleToggleGatewayEnabled('stripe', v),
                              keyVal: intForm.stripeKey,
                              onKeyChange: (v: string) => setIntForm((f) => ({ ...f, stripeKey: v })),
                              hasKey: Boolean(integrations?.hasStripeKey),
                              unreadable: Boolean(integrations?.unreadableKeys?.stripe),
                              source: integrations?.keySources?.stripe,
                              clearFlag: 'clearStripeKey',
                              maskedKey: integrations?.maskedStripeKey || '',
                              placeholder: 'sk_live_...',
                            },
                            {
                              id: 'paypal' as PaymentGatewayId,
                              envVar: 'PAYPAL_CLIENT_SECRET',
                              enabled: intForm.paypalEnabled,
                              onToggle: (v: boolean) => handleToggleGatewayEnabled('paypal', v),
                              keyVal: intForm.paypalKey,
                              onKeyChange: (v: string) => setIntForm((f) => ({ ...f, paypalKey: v })),
                              hasKey: Boolean(integrations?.hasPaypalKey),
                              unreadable: Boolean(integrations?.unreadableKeys?.paypal),
                              source: integrations?.keySources?.paypal,
                              clearFlag: 'clearPaypalKey',
                              maskedKey: integrations?.maskedPaypalKey || '',
                              placeholder: 'Paste PayPal Client Secret',
                            },
                          ]
                        ).map((gw) => {
                          const meta = GATEWAY_METADATA[gw.id];
                          const rule = intForm.gatewayRules[gw.id];
                          const needsResave = gw.unreadable && !gw.hasKey;
                          return (
                            <div
                              key={gw.id}
                              className={`p-4 rounded-xl border bg-slate-50 dark:bg-[#060B16] space-y-2.5 ${
                                needsResave
                                  ? 'border-amber-400 dark:border-amber-500/60'
                                  : 'border-slate-200 dark:border-white/10'
                              }`}
                            >
                              <label className="flex items-center justify-between gap-2 text-xs font-bold cursor-pointer">
                                <span className="truncate">{meta.label}</span>
                                <span className="inline-flex items-center gap-1.5 shrink-0">
                                  {togglingGatewayKey === `${gw.id}:enabled` && (
                                    <Loader2 className="w-3 h-3 animate-spin text-orange-500" />
                                  )}
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${
                                      !gw.enabled
                                        ? 'bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                                        : gw.hasKey
                                        ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                    }`}
                                  >
                                    {!gw.enabled ? 'Off' : gw.hasKey ? 'Active' : 'Needs Token'}
                                  </span>
                                  <input
                                    type="checkbox"
                                    disabled={!isSuperAdmin || togglingGatewayKey === `${gw.id}:enabled`}
                                    checked={gw.enabled}
                                    onChange={(e) => gw.onToggle(e.target.checked)}
                                    className="w-4 h-4 accent-orange-500 cursor-pointer disabled:cursor-not-allowed"
                                  />
                                </span>
                              </label>
                              <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
                                <span>{gw.envVar}</span>
                                <span
                                  className={
                                    gw.hasKey
                                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                      : needsResave
                                      ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                      : ''
                                  }
                                >
                                  {gw.source === 'database'
                                    ? 'DB Encrypted'
                                    : gw.source === 'env'
                                    ? '.env'
                                    : needsResave
                                    ? 'Key unreadable — re-save'
                                    : 'Not set'}
                                </span>
                              </div>
                              {needsResave && (
                                <div className="rounded-lg border border-amber-300/80 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 px-2.5 py-1.5 text-[10px] text-amber-800 dark:text-amber-200 leading-snug">
                                  Saved encrypted token could not be decrypted with the current server key. Paste the token again and click Save (or set {gw.envVar} in <span className="font-mono">.env</span>).
                                </div>
                              )}
                              <p className="text-[10px] text-slate-400">{meta.description}</p>
                              <input
                                type="password"
                                disabled={!isSuperAdmin}
                                value={gw.keyVal}
                                onChange={(e) => gw.onKeyChange(e.target.value)}
                                placeholder={gw.hasKey ? `Saved: ${gw.maskedKey}` : gw.placeholder}
                                className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                              />
                              <div className="space-y-1.5 pt-1 border-t border-slate-200/70 dark:border-white/10">
                                <label className="block text-[10px] font-semibold text-slate-500">
                                  Supported Countries (ISO e.g. TZ, KE, UG or * for All)
                                </label>
                                <input
                                  type="text"
                                  disabled={!isSuperAdmin}
                                  value={rule.supportedCountries.join(', ')}
                                  onChange={(e) =>
                                    updateGatewayRule(gw.id, {
                                      supportedCountries: parseSupportedCountriesList(
                                        e.target.value,
                                        DEFAULT_GATEWAY_RULES[gw.id].supportedCountries
                                      ),
                                    })
                                  }
                                  className="w-full px-2.5 py-1 text-[11px] font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                                />
                                <div className="flex items-center gap-3 text-[11px]">
                                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      disabled={
                                        !isSuperAdmin ||
                                        togglingGatewayKey === `${gw.id}:supportsMobileMoney`
                                      }
                                      checked={rule.supportsMobileMoney}
                                      onChange={(e) =>
                                        handleToggleGatewayCapability(
                                          gw.id,
                                          'supportsMobileMoney',
                                          e.target.checked
                                        )
                                      }
                                      className="w-3.5 h-3.5 accent-orange-500 cursor-pointer disabled:cursor-not-allowed"
                                    />
                                    <span>Mobile Money</span>
                                  </label>
                                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      disabled={
                                        !isSuperAdmin ||
                                        togglingGatewayKey === `${gw.id}:supportsCard`
                                      }
                                      checked={rule.supportsCard}
                                      onChange={(e) =>
                                        handleToggleGatewayCapability(
                                          gw.id,
                                          'supportsCard',
                                          e.target.checked
                                        )
                                      }
                                      className="w-3.5 h-3.5 accent-[#0B57D0] cursor-pointer disabled:cursor-not-allowed"
                                    />
                                    <span>Card</span>
                                  </label>
                                </div>
                              </div>
                              {isSuperAdmin && ((gw.hasKey && gw.source === 'database') || gw.unreadable) && (
                                <div className="pt-0.5">
                                  <button
                                    type="button"
                                    onClick={() => handleClearIntegrationSecret(gw.clearFlag, meta.label)}
                                    className="px-2 py-1 rounded border border-red-200 dark:border-red-900/50 text-red-600 text-[10px] font-semibold"
                                  >
                                    Clear saved key
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2.5">
                          <label className="flex items-center justify-between gap-2 text-xs font-bold cursor-pointer">
                            <span>WhatsApp Manual Checkout</span>
                            <span className="inline-flex items-center gap-1.5 shrink-0">
                              {togglingGatewayKey === 'whatsapp:enabled' && (
                                <Loader2 className="w-3 h-3 animate-spin text-emerald-600" />
                              )}
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-semibold ${
                                  intForm.whatsappEnabled
                                    ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {intForm.whatsappEnabled ? 'On' : 'Off'}
                              </span>
                              <input
                                type="checkbox"
                                disabled={!isSuperAdmin || togglingGatewayKey === 'whatsapp:enabled'}
                                checked={intForm.whatsappEnabled}
                                onChange={(e) => handleToggleWhatsappEnabled(e.target.checked)}
                                className="w-4 h-4 accent-emerald-600 cursor-pointer disabled:cursor-not-allowed"
                              />
                            </span>
                          </label>
                          <p className="text-[10px] text-slate-400">
                            Enable to allow customers to create pending WhatsApp orders sent to this phone number.
                          </p>
                          <input
                            type="text"
                            value={intForm.whatsappMerchantPhone}
                            onChange={(e) =>
                              setIntForm((f) => ({
                                ...f,
                                whatsappMerchantPhone: e.target.value,
                              }))
                            }
                            placeholder="+255755000000"
                            className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 dark:border-white/10">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                        OAuth &amp; Email Secrets
                      </h2>
                      <p className="text-[11px] text-slate-500 mb-3">
                        Used server-side only for OAuth integrations and platform emails. Universal Web Bundle (.zip) exports require no VPS or Cloudflare secrets.
                      </p>
                      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                        <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2">
                          <label className="block text-xs font-bold">Google OAuth (Domain Sign-In)</label>
                          <input
                            type="text"
                            value={intForm.googleClientId}
                            onChange={(e) =>
                              setIntForm((f) => ({ ...f, googleClientId: e.target.value }))
                            }
                            placeholder={integrations?.googleClientId || 'Google Client ID'}
                            className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                          />
                          <input
                            type="password"
                            value={intForm.googleClientSecret}
                            onChange={(e) =>
                              setIntForm((f) => ({ ...f, googleClientSecret: e.target.value }))
                            }
                            placeholder={
                              integrations?.hasGoogleOauth
                                ? `Saved: ${integrations.maskedGoogleOauth}`
                                : 'Google Client Secret'
                            }
                            className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                          />
                          <p className="text-[10px] text-slate-400 font-mono break-all">
                            Callback: https://{domainForm.studioDomain || integrations?.primaryDomain || 'builder.selvixtech.online'}/api/auth/google/callback
                          </p>
                        </div>

                        <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2">
                          <label className="block text-xs font-bold">GitHub OAuth (Client ID &amp; Secret)</label>
                          <input
                            type="text"
                            value={intForm.githubClientId}
                            onChange={(e) =>
                              setIntForm((f) => ({ ...f, githubClientId: e.target.value }))
                            }
                            placeholder={integrations?.githubClientId || 'GitHub Client ID'}
                            className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                          />
                          <input
                            type="password"
                            value={intForm.githubOauthSecret}
                            onChange={(e) =>
                              setIntForm((f) => ({ ...f, githubOauthSecret: e.target.value }))
                            }
                            placeholder={
                              integrations?.hasGithubOauth
                                ? `Saved: ${integrations.maskedGithubOauth}`
                                : 'GitHub Client Secret'
                            }
                            className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                          />
                          <p className="text-[10px] text-slate-400 font-mono break-all">
                            Callback: https://{domainForm.studioDomain || integrations?.primaryDomain || 'builder.selvixtech.online'}/api/auth/github/callback
                          </p>
                        </div>

                        <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2">
                          <label className="block text-xs font-bold">Supabase Auth URL / Secret</label>
                          <input
                            type="password"
                            value={intForm.supabaseOauthSecret}
                            onChange={(e) =>
                              setIntForm((f) => ({ ...f, supabaseOauthSecret: e.target.value }))
                            }
                            placeholder={
                              integrations?.hasSupabaseOauth
                                ? `Saved: ${integrations.maskedSupabaseOauth}`
                                : 'https://xxxx.supabase.co/auth/v1/callback'
                            }
                            className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Selcom Pay (PalmPesa API v2) Callback URL & Optional Webhook Signing Secret */}
                    <div className="rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/60 dark:bg-[#060B16] p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1 max-w-2xl">
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            Selcom Pay Callback URL (PalmPesa API v2 · Token Key Only Required)
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400">
                            Only <span className="font-mono font-semibold">PALMPESA_API_TOKEN</span> is required to send automatic USSD prompts and verify payments. Register this public HTTPS webhook URL in your PalmPesa dashboard:
                          </p>
                          <div className="inline-flex items-center gap-2 pt-0.5">
                            <code className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#0D1322] border border-blue-200 dark:border-white/15 text-[11px] font-mono text-[#0B57D0] dark:text-blue-400 break-all">
                              {`https://${domainForm.studioDomain || integrations?.primaryDomain || 'builder.selvixtech.online'}/api/payments/palmpesa/callback`}
                            </code>
                            <button
                              type="button"
                              onClick={() => {
                                const cbUrl = `https://${domainForm.studioDomain || integrations?.primaryDomain || 'builder.selvixtech.online'}/api/payments/palmpesa/callback`;
                                navigator.clipboard?.writeText(cbUrl).catch(() => {});
                                notify('ok', 'Callback URL copied');
                              }}
                              className="px-2.5 py-1 rounded-lg border border-blue-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B57D0] shrink-0"
                            >
                              Copy URL
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-blue-200/70 dark:border-white/10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                        <div className="space-y-1 max-w-xl">
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            Optional Webhook Signing Secret (HMAC-SHA256)
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Leave blank if you only use the API Token Key. When set, verifies{' '}
                            <span className="font-mono">X-PalmPesa-Signature</span> on incoming callbacks. Current:{' '}
                            <span className="font-mono">
                              {integrations?.hasPalmpesaSigningSecret
                                ? integrations.maskedPalmpesaSigningSecret
                                : integrations?.unreadableKeys?.palmpesaSigningSecret
                                ? 'Saved secret unreadable (optional — re-enter or clear)'
                                : 'Not set (optional)'}
                            </span>
                          </p>
                        </div>
                        <div className="flex items-center gap-2 min-w-[260px]">
                          <input
                            type="password"
                            value={intForm.palmpesaSigningSecret}
                            onChange={(e) =>
                              setIntForm((f) => ({ ...f, palmpesaSigningSecret: e.target.value }))
                            }
                            placeholder="PALMPESA_SIGNING_SECRET (optional)"
                            className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                          />
                        </div>
                      </div>
                    </div>

                    {isSuperAdmin && (
                      <button
                        type="submit"
                        disabled={savingIntegrations}
                        className="px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold"
                      >
                        {savingIntegrations
                          ? 'Encrypting & Saving...'
                          : 'Save Payment Gateways & Cloud Tokens'}
                      </button>
                    )}
                  </form>

                  {/* Real-Data Revenue Summary Cards (strictly 0 until real completed payments exist) */}
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      { label: 'Malipo ya Leo (Today)', bucket: revenueSummary.today },
                      { label: 'Wiki Iliyopita (Last 7 Days)', bucket: revenueSummary.lastWeek },
                      { label: 'Mwezi Huu (This Month)', bucket: revenueSummary.thisMonth },
                      { label: 'Jumla Yote (All-Time Total)', bucket: revenueSummary.allTime },
                    ].map((card) => (
                      <div
                        key={card.label}
                        className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-4 space-y-1"
                      >
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {card.label}
                        </div>
                        <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                          TZS {card.bucket.tzs.toLocaleString()}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          USD ${card.bucket.usd.toLocaleString()} · {card.bucket.count} completed
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Payment Transactions Ledger */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/10 text-sm font-bold">
                      Payment &amp; Mobile Money Orders ({transactionsList.length})
                    </div>
                    {transactionsList.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">
                        No payment transactions recorded yet. All totals remain 0 until a real payment is completed.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 dark:bg-[#070B14] border-b border-slate-200 dark:border-white/10 text-slate-500">
                            <tr>
                              <th className="py-2.5 px-4 font-semibold">Transaction / Order ID</th>
                              <th className="py-2.5 px-4 font-semibold">Customer</th>
                              <th className="py-2.5 px-4 font-semibold">Provider / Channel</th>
                              <th className="py-2.5 px-4 font-semibold">Amount</th>
                              <th className="py-2.5 px-4 font-semibold">Status</th>
                              <th className="py-2.5 px-4 font-semibold">Date</th>
                              <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {transactionsList.map((tx) => (
                              <tr key={tx.id}>
                                <td className="py-2.5 px-4 font-mono text-[11px]">
                                  <div className="font-bold text-[#0B57D0]">{tx.reference}</div>
                                  {tx.externalOrderId && (
                                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                      {tx.externalOrderId}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-4">
                                  {tx.customerName && (
                                    <div className="font-semibold text-slate-900 dark:text-white">
                                      {tx.customerName}
                                    </div>
                                  )}
                                  <div>{tx.userEmail}</div>
                                  {tx.phoneNumber && (
                                    <div className="text-[11px] font-mono text-slate-400">
                                      {tx.phoneNumber}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-4">
                                  <div className="capitalize font-medium">{tx.provider}</div>
                                  <div className="text-[10px] text-slate-400">
                                    {tx.providerChannel || tx.market} · {tx.planTier} (+{tx.creditsAdded} cr)
                                  </div>
                                </td>
                                <td className="py-2.5 px-4 font-mono font-bold tabular-nums">
                                  {tx.currency} {tx.amount.toLocaleString()}
                                </td>
                                <td className="py-2.5 px-4">
                                  <span
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase ${
                                      tx.status === 'completed'
                                        ? 'bg-emerald-500/15 text-emerald-600'
                                        : tx.status === 'failed'
                                        ? 'bg-red-500/15 text-red-600'
                                        : 'bg-amber-500/15 text-amber-600'
                                    }`}
                                  >
                                    {tx.providerStatus || tx.status}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                  {new Date(tx.createdAt).toLocaleString()}
                                </td>
                                <td className="py-2.5 px-4 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedTxDetail(tx)}
                                      className="px-2 py-1 rounded-md border border-slate-200 dark:border-white/15 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                                    >
                                      Details
                                    </button>
                                    {tx.status === 'pending' && canEditCatalog && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleTransactionStatus(tx.id, 'completed')}
                                          className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                                        >
                                          Approve &amp; Credit
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleTransactionStatus(tx.id, 'failed')}
                                          className="px-2.5 py-1 rounded-md border border-red-300 text-red-600 text-[11px] font-semibold"
                                        >
                                          Reject
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 5B. DOMAIN MANAGEMENT TAB */}
              {activeTab === 'domains' && (
                <div className="max-w-6xl space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                        Domain Management
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Configure your main Selvix AI Builder domain and custom base domain for published user projects, inspect live DNS &amp; SSL certificates, and copy DNS setup records.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-mono">
                      <span className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] text-slate-600 dark:text-slate-300">
                        Builder: {activeStudioDomain}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] text-slate-600 dark:text-slate-300">
                        Apps: *.{activePublishDomain}
                      </span>
                    </div>
                  </div>

                  {/* Builder & Published Domain Settings Form */}
                  <form
                    onSubmit={handleSaveDomainSettings}
                    className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                          Builder &amp; Published Project Domains
                        </h2>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Updates propagate dynamically across watermark badges, live preview URLs, ZIP exports, and AI project prompts without rebuilding the app.
                        </p>
                      </div>
                      {domainMgmt?.config.updatedAt && (
                        <span className="text-[11px] text-slate-400 font-mono">
                          Updated {new Date(domainMgmt.config.updatedAt).toLocaleString()}
                        </span>
                      )}
                    </div>

                    <div className="grid md:grid-cols-3 gap-4">
                      <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2">
                        <label className="block text-xs font-bold text-slate-800 dark:text-slate-100">
                          Main Builder Domain
                        </label>
                        <input
                          type="text"
                          required
                          disabled={!canEditCatalog}
                          value={domainForm.studioDomain}
                          onChange={(e) =>
                            setDomainForm((f) => ({ ...f, studioDomain: e.target.value }))
                          }
                          placeholder={defaultDomains.studioDomain}
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                        />
                        <p className="text-[11px] text-slate-500">
                          Live URL:{' '}
                          <span className="font-mono text-[#0B57D0] dark:text-[#60A5FA]">
                            https://{domainForm.studioDomain.trim() || activeStudioDomain}
                          </span>
                        </p>
                      </div>

                      <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2">
                        <label className="block text-xs font-bold text-slate-800 dark:text-slate-100">
                          Published Projects Domain
                        </label>
                        <input
                          type="text"
                          required
                          disabled={!canEditCatalog}
                          value={domainForm.publishDomain}
                          onChange={(e) =>
                            setDomainForm((f) => ({ ...f, publishDomain: e.target.value }))
                          }
                          placeholder={defaultDomains.publishDomain}
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                        />
                        <p className="text-[11px] text-slate-500">
                          Project URL:{' '}
                          <span className="font-mono text-orange-600 dark:text-orange-400">
                            https://my-app.{domainForm.publishDomain.trim() || activePublishDomain}
                          </span>
                        </p>
                      </div>

                      <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] space-y-2">
                        <label className="block text-xs font-bold text-slate-800 dark:text-slate-100">
                          Platform Support Email
                        </label>
                        <input
                          type="email"
                          required
                          disabled={!canEditCatalog}
                          value={domainForm.supportEmail}
                          onChange={(e) =>
                            setDomainForm((f) => ({ ...f, supportEmail: e.target.value }))
                          }
                          placeholder={defaultDomains.supportEmail}
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                        />
                        <p className="text-[11px] text-slate-500">
                          Shown on transactional notices &amp; billing support.
                        </p>
                      </div>
                    </div>

                    {canEditCatalog && (
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <span className="text-[11px] text-slate-500">
                          Supports root domains (e.g. {defaultDomains.studioDomain}) or subdomains (e.g. studio.{defaultDomains.studioDomain}).
                        </span>
                        <button
                          type="submit"
                          disabled={savingDomains}
                          className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold"
                        >
                          {savingDomains ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>{savingDomains ? 'Saving Domains...' : 'Save Domain Configuration'}</span>
                        </button>
                      </div>
                    )}
                  </form>

                  {/* Domain Connection & SSL Certificate Status Panel */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <Server className="w-4 h-4 text-[#0B57D0]" />
                          <span>Domain Connection &amp; SSL Certificate Status</span>
                        </h2>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Runs live DNS lookups (A / AAAA / CNAME), HTTP reachability checks, and TLS port 443 certificate verification.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={customCheckDomain}
                          onChange={(e) => setCustomCheckDomain(e.target.value)}
                          placeholder="Optional domain to inspect..."
                          className="px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] w-56"
                        />
                        <button
                          type="button"
                          disabled={checkingDomains}
                          onClick={() => handleCheckDomainHealth()}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold"
                        >
                          {checkingDomains ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          <span>{checkingDomains ? 'Checking DNS & SSL...' : 'Check Connection & SSL'}</span>
                        </button>
                      </div>
                    </div>

                    {domainChecks.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] p-6 text-center space-y-2">
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          Ready to verify {activeStudioDomain}
                          {activePublishDomain !== activeStudioDomain ? ` and ${activePublishDomain}` : ''}
                        </div>
                        <p className="text-[11px] text-slate-500 max-w-lg mx-auto">
                          Click &ldquo;Check Connection &amp; SSL&rdquo; above to inspect live DNS records, HTTPS availability, SSL issuer, and certificate expiry dates.
                        </p>
                      </div>
                    ) : (
                      <div className="grid md:grid-cols-2 gap-4">
                        {domainChecks.map((chk) => {
                          const dnsOk = chk.dnsStatus === 'connected';
                          const dnsPartial = chk.dnsStatus === 'partial';
                          const sslValid = chk.sslStatus === 'valid';
                          const sslWarn = chk.sslStatus === 'expiring_soon';
                          return (
                            <div
                              key={`${chk.role}-${chk.domain}`}
                              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] p-4 space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                    {chk.role === 'studio'
                                      ? 'Main Builder Domain'
                                      : chk.role === 'publish'
                                      ? 'Published Projects Domain'
                                      : 'Custom Domain Test'}
                                  </div>
                                  <div className="text-sm font-mono font-bold text-slate-900 dark:text-white truncate">
                                    {chk.domain}
                                  </div>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                                    dnsOk
                                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                      : dnsPartial
                                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                      : 'bg-red-500/15 text-red-600 dark:text-red-400'
                                  }`}
                                >
                                  DNS: {chk.dnsStatus}
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-2 text-[11px]">
                                <div className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-2.5 space-y-1">
                                  <div className="text-slate-400 font-semibold">DNS Records &amp; HTTP</div>
                                  <div className="font-mono text-slate-800 dark:text-slate-200 break-all">
                                    {chk.dnsResolvedIps.length > 0
                                      ? chk.dnsResolvedIps.join(', ')
                                      : chk.dnsCnameTargets.length > 0
                                      ? `CNAME → ${chk.dnsCnameTargets.join(', ')}`
                                      : chk.dnsError || 'No A/CNAME records found'}
                                  </div>
                                  <div className="text-slate-500">
                                    HTTP:{' '}
                                    {chk.httpReachable
                                      ? `Reachable (${chk.httpStatusCode ?? 'OK'})`
                                      : 'Not reachable'}
                                  </div>
                                </div>

                                <div className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-2.5 space-y-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-slate-400 font-semibold">SSL Certificate</span>
                                    <span
                                      className={`font-bold uppercase text-[10px] ${
                                        sslValid
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : sslWarn
                                          ? 'text-amber-600 dark:text-amber-400'
                                          : 'text-red-500'
                                      }`}
                                    >
                                      {chk.sslStatus.replace('_', ' ')}
                                    </span>
                                  </div>
                                  {chk.sslIssuer ? (
                                    <>
                                      <div className="font-mono text-slate-800 dark:text-slate-200 truncate" title={chk.sslIssuer}>
                                        Issuer: {chk.sslIssuer}
                                      </div>
                                      <div className="text-slate-500">
                                        {chk.sslDaysRemaining !== null && chk.sslDaysRemaining !== undefined
                                          ? `${chk.sslDaysRemaining} days remaining`
                                          : 'Expiry checked'}
                                        {chk.sslMatchesDomain ? ' · SAN match' : ' · SAN mismatch'}
                                      </div>
                                    </>
                                  ) : (
                                    <div className="text-slate-500 break-words">
                                      {chk.sslError || 'No TLS certificate detected on port 443'}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="text-[10px] text-slate-400 font-mono">
                                Checked {new Date(chk.checkedAt).toLocaleString()}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* DNS Configuration Instructions Table */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                    <div className="p-5 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                          DNS Configuration Instructions
                        </h2>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Add these DNS records at your registrar or Cloudflare dashboard when pointing your domains to Selvix hosting infrastructure.
                        </p>
                      </div>
                      {domainMgmt && (
                        <div className="text-[11px] font-mono text-slate-500">
                          Origin Target: {domainMgmt.appHostTarget}
                        </div>
                      )}
                    </div>

                    {domainMgmt?.dnsInstructions && domainMgmt.dnsInstructions.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 dark:bg-[#070B14] border-b border-slate-200 dark:border-white/10 text-slate-500">
                            <tr>
                              <th className="py-3 px-4 font-semibold">Purpose</th>
                              <th className="py-3 px-4 font-semibold">Type</th>
                              <th className="py-3 px-4 font-semibold">Host / Name</th>
                              <th className="py-3 px-4 font-semibold">Value / Target</th>
                              <th className="py-3 px-4 font-semibold">TTL</th>
                              <th className="py-3 px-4 font-semibold text-right">Copy</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {domainMgmt.dnsInstructions.map((rec) => (
                              <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                                <td className="py-3 px-4">
                                  <div className="font-semibold text-slate-900 dark:text-white">
                                    {rec.label}
                                  </div>
                                  <div className="text-[11px] text-slate-500 max-w-xs">
                                    {rec.note}
                                  </div>
                                </td>
                                <td className="py-3 px-4">
                                  <span className="px-2 py-0.5 rounded bg-[#0B57D0]/10 text-[#0B57D0] dark:text-[#60A5FA] font-mono text-[11px] font-bold">
                                    {rec.recordType}
                                  </span>
                                </td>
                                <td className="py-3 px-4 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                                  {rec.host}
                                </td>
                                <td className="py-3 px-4 font-mono text-[11px] text-slate-700 dark:text-slate-300 break-all max-w-xs">
                                  {rec.value}
                                </td>
                                <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                                  {rec.ttl}
                                </td>
                                <td className="py-3 px-4 text-right">
                                  <button
                                    type="button"
                                    onClick={() => handleCopyDnsValue(rec.id, rec.value)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-white/15 text-[11px] font-semibold hover:border-[#0B57D0]"
                                  >
                                    {copiedDnsId === rec.id ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-500" />
                                        <span>Copied</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        <span>Copy Value</span>
                                      </>
                                    )}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="p-6 text-center text-xs text-slate-500">
                        Loading DNS setup instructions...
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 6. SECURITY, 2FA & IMMUTABLE AUDIT LOGS TAB */}
              {activeTab === 'security' && (
                <div className="max-w-6xl space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                        Security, 2FA &amp; Immutable Audit Logs
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Configure optional TOTP Two-Factor Authentication, rotate credentials, and inspect database-enforced immutable audit logs.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('security-ops')}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                    >
                      <ShieldAlert className="w-3.5 h-3.5 text-[#F59E0B]" />
                      <span>Security &amp; RBAC</span>
                    </button>
                  </div>

                  {isSuperAdmin && (
                    <div className="grid md:grid-cols-2 gap-5">
                      {/* Optional 2FA */}
                      <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 font-bold text-sm">
                            <KeyRound className="w-4 h-4 text-orange-500" />
                            <span>Two-Factor Authentication (TOTP)</span>
                          </div>
                          <span
                            className={`text-xs font-semibold ${
                              adminUser.twoFactorEnabled
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-500'
                            }`}
                          >
                            {adminUser.twoFactorEnabled ? 'Enabled' : 'Disabled'}
                          </span>
                        </div>

                        {twoFaSetup ? (
                          <div className="space-y-3">
                            <img
                              src={twoFaSetup.qrDataUrl}
                              alt="2FA Authenticator QR Code"
                              className="w-44 h-44 rounded-xl border border-slate-200 bg-white p-2"
                            />
                            <div className="text-[11px] font-mono text-slate-500 break-all">
                              Manual Secret: {twoFaSetup.secret}
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                value={twoFaCode}
                                onChange={(e) => setTwoFaCode(e.target.value)}
                                placeholder="Enter 6-digit code"
                                className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await verifyTwoFactor(token, twoFaCode);
                                    setTwoFaSetup(null);
                                    setTwoFaCode('');
                                    notify('ok', 'Two-Factor Authentication enabled.');
                                    await loadAllAdminData();
                                  } catch (err) {
                                    notify(
                                      'err',
                                      err instanceof Error ? err.message : 'Invalid code.'
                                    );
                                  }
                                }}
                                className="px-4 py-2 rounded-lg bg-[#0B57D0] text-white text-xs font-semibold"
                              >
                                Verify &amp; Enable
                              </button>
                            </div>
                          </div>
                        ) : adminUser.twoFactorEnabled ? (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await disableTwoFactor(token);
                                notify('ok', 'Two-Factor Authentication disabled.');
                                await loadAllAdminData();
                              } catch (err) {
                                notify(
                                  'err',
                                  err instanceof Error ? err.message : 'Failed.'
                                );
                              }
                            }}
                            className="px-4 py-2 rounded-xl border border-red-300 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-semibold"
                          >
                            Disable 2FA
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await setupTwoFactor(token);
                                setTwoFaSetup({ secret: res.secret, qrDataUrl: res.qrDataUrl });
                              } catch (err) {
                                notify(
                                  'err',
                                  err instanceof Error ? err.message : 'Setup failed.'
                                );
                              }
                            }}
                            className="px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold"
                          >
                            Enable Authenticator 2FA
                          </button>
                        )}
                      </div>

                      {/* Password Rotation */}
                      <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-4">
                        <div className="font-bold text-sm">Rotate Super Admin Password</div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Replaces the scrypt-hashed password stored in PostgreSQL admin_credentials.
                        </p>
                        <div className="flex items-center gap-2">
                          <input
                            type="password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="New admin password (min 5 chars)"
                            className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              if (newPassword.length < 5) {
                                notify('err', 'New password must be at least 5 characters.');
                                return;
                              }
                              try {
                                await changeAdminPassword(token, newPassword);
                                setNewPassword('');
                                notify('ok', 'Super Admin password updated.');
                                await refreshAuditLogsOnly();
                              } catch (err) {
                                notify(
                                  'err',
                                  err instanceof Error ? err.message : 'Update failed.'
                                );
                              }
                            }}
                            className="px-4 py-2 rounded-lg bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 text-xs font-semibold"
                          >
                            Update Password
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {isSuperAdmin && (
                    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                        <MessageSquare className="w-4 h-4 text-[#0B57D0] shrink-0" />
                        <span>
                          NextSMS API v2, WhatsApp OTP, Dual-Channel MFA &amp; Delivery Logs zimehamishiwa kwenye menu yake maalum chini.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('nextsms')}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold shrink-0"
                      >
                        Fungua NextSMS
                      </button>
                    </div>
                  )}

                  {/* Audit Logs Table */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                    <div className="p-4 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-sm font-bold">
                        Immutable Audit Logs ({filteredLogs.length})
                      </span>
                      <div className="flex items-center gap-2">
                        <div className="relative w-64">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={auditSearch}
                            onChange={(e) => setAuditSearch(e.target.value)}
                            placeholder="Filter action, actor, target, or IP..."
                            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => void refreshAuditLogsOnly()}
                          disabled={refreshingAuditLogs}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] hover:bg-slate-100 dark:hover:bg-white/5 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${refreshingAuditLogs ? 'animate-spin' : ''}`} />
                          <span>Refresh</span>
                        </button>
                      </div>
                    </div>
                    {auditLogsError && (
                      <div className="px-4 py-3 border-b border-red-500/20 bg-red-50/80 dark:bg-red-950/20 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
                        <span>{auditLogsError}</span>
                        <button
                          type="button"
                          onClick={() => void refreshAuditLogsOnly()}
                          className="px-2.5 py-1 rounded-md bg-red-500/15 border border-red-400/40 font-semibold hover:bg-red-500/25 shrink-0"
                        >
                          Retry
                        </button>
                      </div>
                    )}
                    {filteredLogs.length === 0 ? (
                      <div className="py-12 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                        {auditSearch.trim()
                          ? 'No audit log entries match your current filter.'
                          : 'No immutable audit logs recorded yet. Admin actions and logins appear here automatically.'}
                      </div>
                    ) : (
                      <div className="overflow-x-auto max-h-[480px]">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 dark:bg-[#070B14] border-b border-slate-200 dark:border-white/10 text-slate-500 sticky top-0">
                            <tr>
                              <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                              <th className="py-2.5 px-4 font-semibold">Actor</th>
                              <th className="py-2.5 px-4 font-semibold">Action</th>
                              <th className="py-2.5 px-4 font-semibold">Target</th>
                              <th className="py-2.5 px-4 font-semibold">Details</th>
                              <th className="py-2.5 px-4 font-semibold">IP</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {filteredLogs.map((log) => {
                              const ts = log.createdAt ? new Date(log.createdAt) : null;
                              const tsLabel = ts && !Number.isNaN(ts.getTime()) ? ts.toLocaleString() : '—';
                              let detailsText = '{}';
                              try {
                                detailsText = JSON.stringify(log.details ?? {});
                              } catch {
                                detailsText = '[unserializable]';
                              }
                              return (
                                <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                                    {tsLabel}
                                  </td>
                                  <td className="py-2.5 px-4">
                                    <div className="font-medium">{log.actorEmail || '—'}</div>
                                    <div className="text-[10px] text-slate-400">{log.actorRole || 'unknown'}</div>
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-[11px] text-orange-600 dark:text-orange-400">
                                    {log.action || '—'}
                                  </td>
                                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                                    {log.targetType || 'system'}: {log.targetId || '—'}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-[10px] text-slate-500 max-w-xs truncate" title={detailsText}>
                                    {detailsText}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400">
                                    {log.ipAddress || '—'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* NEXTSMS & WHATSAPP OTP DEDICATED TAB (BOTTOM MENU) */}
              {activeTab === 'nextsms' && (
                <div className="max-w-6xl space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <MessageSquare className="w-5 h-5 text-[#0B57D0]" />
                        <span>NextSMS &amp; WhatsApp OTP</span>
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Jaza na udhibiti API zote za NextSMS v2, WhatsApp OTP, Dual-Channel MFA backup, majaribio, na kumbukumbu za utumaji.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('security')}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Security &amp; Audit Logs</span>
                    </button>
                  </div>

                  {isSuperAdmin ? (
                    <AdminMfaSettingsPanel token={token} onNotify={notify} />
                  ) : (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 p-5 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2.5">
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>
                        Sehemu ya mipangilio ya NextSMS API v2 na WhatsApp OTP inapatikana kwa Super Admin pekee kwa ajili ya usalama.
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* LEGAL & POLICIES EDITOR TAB */}
              {activeTab === 'legal' && (() => {
                const activeForm = legalForms[activeLegalDocId];
                const savedMeta = legalDocs[activeLegalDocId];
                const previewDoc = interpolateLegalDocument(
                  {
                    id: activeLegalDocId,
                    title: activeForm.title,
                    subtitle: activeForm.subtitle,
                    lastUpdatedLabel: activeForm.lastUpdatedLabel,
                    contentMarkdown: activeForm.contentMarkdown,
                    updatedBy: savedMeta.updatedBy,
                    updatedAt: savedMeta.updatedAt,
                  },
                  {
                    studioDomain: activeStudioDomain,
                    publishDomain: activePublishDomain,
                    supportEmail:
                      domainMgmt?.config.supportEmail ||
                      intForm.supportEmail ||
                      defaultDomains.supportEmail,
                  }
                );
                const previewSections = parseLegalMarkdown(previewDoc.contentMarkdown);

                return (
                  <div className="max-w-7xl space-y-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                          Privacy Policy &amp; Terms of Service Editor
                        </h1>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Edit full legal documentation shown on /privacy and /terms across landing, signup, and workspace help pages.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setLegalShowLivePreview((v) => !v)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{legalShowLivePreview ? 'Hide Live Preview' : 'Show Live Preview'}</span>
                        </button>

                        {onPreviewLegal && (
                          <button
                            type="button"
                            onClick={() => onPreviewLegal(activeLegalDocId)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#0B57D0]/30 bg-[#0B57D0]/10 text-[#0B57D0] dark:text-[#60A5FA] text-xs font-semibold hover:bg-[#0B57D0]/15"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            <span>Open Full Page</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Document Switcher & Metadata */}
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-4">
                      <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#060B16] border border-slate-200/80 dark:border-white/10">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveLegalDocId('privacy');
                            setConfirmResetLegal(false);
                          }}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                            activeLegalDocId === 'privacy'
                              ? 'bg-[#0B57D0] text-white'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Privacy Policy (/privacy)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveLegalDocId('terms');
                            setConfirmResetLegal(false);
                          }}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                            activeLegalDocId === 'terms'
                              ? 'bg-[#0B57D0] text-white'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                          }`}
                        >
                          <Scale className="w-3.5 h-3.5" />
                          <span>Terms of Service (/terms)</span>
                        </button>
                      </div>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Last saved by <span className="font-semibold text-slate-700 dark:text-slate-200">{savedMeta.updatedBy}</span>
                        {savedMeta.updatedAt
                          ? ` · ${new Date(savedMeta.updatedAt).toLocaleString()}`
                          : ' · Default template'}
                      </div>
                    </div>

                    {/* Editor & Live Preview Grid */}
                    <div
                      className={`grid gap-6 ${
                        legalShowLivePreview ? 'lg:grid-cols-12' : 'grid-cols-1'
                      }`}
                    >
                      <div
                        className={`${
                          legalShowLivePreview ? 'lg:col-span-6' : ''
                        } rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-4`}
                      >
                        <div className="grid sm:grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Document Title
                            </label>
                            <input
                              type="text"
                              value={activeForm.title}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setLegalForms((prev) => ({
                                  ...prev,
                                  [activeLegalDocId]: {
                                    ...prev[activeLegalDocId],
                                    title: e.target.value,
                                  },
                                }))
                              }
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Effective / Last Updated Label
                            </label>
                            <input
                              type="text"
                              value={activeForm.lastUpdatedLabel}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setLegalForms((prev) => ({
                                  ...prev,
                                  [activeLegalDocId]: {
                                    ...prev[activeLegalDocId],
                                    lastUpdatedLabel: e.target.value,
                                  },
                                }))
                              }
                              placeholder="e.g. December 2026"
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Introductory Subtitle
                          </label>
                          <input
                            type="text"
                            value={activeForm.subtitle}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setLegalForms((prev) => ({
                                ...prev,
                                [activeLegalDocId]: {
                                  ...prev[activeLegalDocId],
                                  subtitle: e.target.value,
                                },
                              }))
                            }
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Full Document Content (Markdown Sections)
                            </label>
                            <span className="text-[11px] font-mono text-slate-400">
                              {activeForm.contentMarkdown.length.toLocaleString()} chars
                            </span>
                          </div>
                          <textarea
                            rows={20}
                            value={activeForm.contentMarkdown}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setLegalForms((prev) => ({
                                ...prev,
                                [activeLegalDocId]: {
                                  ...prev[activeLegalDocId],
                                  contentMarkdown: e.target.value,
                                },
                              }))
                            }
                            className="w-full px-3.5 py-3 text-xs font-mono leading-relaxed rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/30"
                          />
                          <div className="rounded-xl bg-slate-50 dark:bg-[#060B16] border border-slate-200/80 dark:border-white/10 p-3 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
                            <div>
                              Formatting: <code className="font-mono text-slate-700 dark:text-slate-200">## Heading</code>,{' '}
                              <code className="font-mono text-slate-700 dark:text-slate-200">### Subheading</code>,{' '}
                              <code className="font-mono text-slate-700 dark:text-slate-200">- Bullet</code>,{' '}
                              <code className="font-mono text-slate-700 dark:text-slate-200">**Bold**</code>
                            </div>
                            <div>
                              Dynamic tokens:{' '}
                              <code className="font-mono text-[#0B57D0] dark:text-[#60A5FA]">{'{{STUDIO_DOMAIN}}'}</code>,{' '}
                              <code className="font-mono text-[#0B57D0] dark:text-[#60A5FA]">{'{{PUBLISH_DOMAIN}}'}</code>,{' '}
                              <code className="font-mono text-[#0B57D0] dark:text-[#60A5FA]">{'{{SUPPORT_EMAIL}}'}</code>
                            </div>
                          </div>
                        </div>

                        {canEditCatalog ? (
                          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
                            <div className="flex items-center gap-2">
                              {!confirmResetLegal ? (
                                <button
                                  type="button"
                                  onClick={() => setConfirmResetLegal(true)}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Reset to Default</span>
                                </button>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={resettingLegalDoc}
                                    onClick={handleResetLegalDoc}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold disabled:opacity-60"
                                  >
                                    {resettingLegalDoc ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <RotateCcw className="w-3.5 h-3.5" />
                                    )}
                                    <span>Confirm Reset</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmResetLegal(false)}
                                    className="px-2.5 py-2 rounded-xl text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={savingLegalDoc}
                              onClick={handleSaveLegalDoc}
                              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-60 transition-colors"
                            >
                              {savingLegalDoc ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              <span>Save &amp; Publish {activeLegalDocId === 'privacy' ? 'Privacy Policy' : 'Terms'}</span>
                            </button>
                          </div>
                        ) : (
                          <div className="text-xs text-amber-600 dark:text-amber-400">
                            Read-only access: Super Admin or Admin role is required to publish legal policy edits.
                          </div>
                        )}
                      </div>

                      {legalShowLivePreview && (
                        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-white/10 bg-[#FAF9F6] dark:bg-[#070B14] p-5 sm:p-6 max-h-[760px] overflow-y-auto space-y-5">
                          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/10">
                            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              <FileText className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#60A5FA]" />
                              <span>Live Full-Page Preview</span>
                            </div>
                            <span className="text-[11px] font-mono text-slate-400">
                              /{activeLegalDocId}
                            </span>
                          </div>

                          <div className="space-y-2">
                            <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
                              {previewDoc.title}
                            </h2>
                            {previewDoc.subtitle && (
                              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                                {previewDoc.subtitle}
                              </p>
                            )}
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              Last updated: <strong className="text-slate-700 dark:text-slate-200">{previewDoc.lastUpdatedLabel}</strong>
                            </div>
                          </div>

                          <div className="space-y-6 pt-2">
                            {previewSections.map((sec) => (
                              <div
                                key={sec.id}
                                className="space-y-2.5 pb-5 border-b border-slate-200/70 dark:border-white/10 last:border-b-0 last:pb-0"
                              >
                                <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                                  {sec.heading}
                                </h3>
                                <div className="space-y-2.5 text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
                                  {sec.blocks.map((block, bIdx) => {
                                    if (block.type === 'subheading') {
                                      return (
                                        <div
                                          key={bIdx}
                                          className="font-semibold text-slate-900 dark:text-white pt-1"
                                        >
                                          {block.text}
                                        </div>
                                      );
                                    }
                                    if (block.type === 'list') {
                                      return (
                                        <ul key={bIdx} className="space-y-1.5 pl-1">
                                          {block.items.map((item, iIdx) => (
                                            <li key={iIdx} className="flex items-start gap-2.5">
                                              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#0B57D0] dark:bg-[#60A5FA] shrink-0" />
                                              <span>{renderInlineLegalText(item)}</span>
                                            </li>
                                          ))}
                                        </ul>
                                      );
                                    }
                                    return <p key={bIdx}>{renderInlineLegalText(block.text)}</p>;
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* PROOF & CUSTOMER STORIES EDITOR TAB */}
              {activeTab === 'stories' && (
                <div className="max-w-7xl space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                        Proof in Production — Customer Stories
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Manage landing-page case studies, photos, Before/Outcome narratives, and impact metrics shown when visitors click +.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={resetStoryEditor}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add New Story</span>
                      </button>

                      <button
                        type="button"
                        disabled={restoringStories || !canEditCatalog}
                        onClick={handleRestoreDefaultStories}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-50"
                      >
                        {restoringStories ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        <span>Restore Defaults</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid lg:grid-cols-12 gap-6 items-start">
                    {/* Left: Stories List */}
                    <div className="lg:col-span-5 space-y-3">
                      {storiesList.length === 0 ? (
                        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-8 text-center text-xs text-slate-500">
                          No stories saved yet. Add a story on the right or restore defaults.
                        </div>
                      ) : (
                        storiesList.map((story) => {
                          const selected = editingStoryId === story.id;
                          return (
                            <div
                              key={story.id}
                              onClick={() => startEditStory(story)}
                              className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                                selected
                                  ? 'border-[#0B57D0] bg-[#0B57D0]/5 dark:bg-[#0B57D0]/10 shadow-sm'
                                  : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] hover:border-slate-300 dark:hover:border-white/20'
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 dark:bg-[#060B16] border border-slate-200 dark:border-white/10 shrink-0 flex items-center justify-center">
                                  {story.imageUrl ? (
                                    <img
                                      src={story.imageUrl}
                                      alt={story.company}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <ImageIcon className="w-5 h-5 text-slate-400" />
                                  )}
                                </div>

                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                                      {story.company}
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      {story.isFeatured && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                                          <Star className="w-2.5 h-2.5" /> Featured
                                        </span>
                                      )}
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                          story.isActive
                                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                            : 'bg-slate-200 dark:bg-white/10 text-slate-500'
                                        }`}
                                      >
                                        {story.isActive ? 'Live' : 'Hidden'}
                                      </span>
                                    </div>
                                  </div>

                                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 mt-1">
                                    {story.headline || story.summary}
                                  </p>

                                  <div className="flex items-center justify-between gap-2 mt-2.5 text-[11px] text-slate-400">
                                    <span>
                                      Order #{story.sortOrder} · {story.metrics.length} metrics
                                    </span>

                                    {canEditCatalog && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleDeleteStory(story);
                                        }}
                                        disabled={deletingStoryId === story.id}
                                        className="inline-flex items-center gap-1 text-red-500 hover:text-red-600 font-semibold disabled:opacity-50"
                                      >
                                        {deletingStoryId === story.id ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <Trash2 className="w-3 h-3" />
                                        )}
                                        <span>Delete</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Right: Story Editor Form */}
                    <form
                      onSubmit={handleSaveStory}
                      className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 sm:p-6 space-y-4"
                    >
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-white/10">
                        <div>
                          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                            {editingStoryId ? `Editing: ${storyForm.company || editingStoryId}` : 'Create New Customer Story'}
                          </h2>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Changes appear immediately on the landing page Proof in Production section.
                          </p>
                        </div>
                        {editingStoryId && (
                          <button
                            type="button"
                            onClick={resetStoryEditor}
                            className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white"
                          >
                            New Draft
                          </button>
                        )}
                      </div>

                      <div className="grid sm:grid-cols-3 gap-3">
                        <div className="space-y-1.5 sm:col-span-2">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Company / Organization Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={storyForm.company}
                            disabled={!canEditCatalog}
                            onChange={(e) => setStoryForm((p) => ({ ...p, company: e.target.value }))}
                            placeholder="e.g. Kilimanjaro Commerce"
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Sort Order
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={999}
                            value={storyForm.sortOrder}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setStoryForm((p) => ({ ...p, sortOrder: Number(e.target.value) || 0 }))
                            }
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Story Headline
                        </label>
                        <input
                          type="text"
                          value={storyForm.headline}
                          disabled={!canEditCatalog}
                          onChange={(e) => setStoryForm((p) => ({ ...p, headline: e.target.value }))}
                          placeholder="How this team shipped production software 4x faster on Selvix"
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Story Narrative / Summary *
                        </label>
                        <textarea
                          rows={3}
                          required
                          value={storyForm.summary}
                          disabled={!canEditCatalog}
                          onChange={(e) => setStoryForm((p) => ({ ...p, summary: e.target.value }))}
                          placeholder="Describe what the customer built and why it mattered..."
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                        />
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Before Selvix
                          </label>
                          <textarea
                            rows={2}
                            value={storyForm.beforeText}
                            disabled={!canEditCatalog}
                            onChange={(e) => setStoryForm((p) => ({ ...p, beforeText: e.target.value }))}
                            placeholder="What challenge they faced previously..."
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Production Outcome
                          </label>
                          <textarea
                            rows={2}
                            value={storyForm.outcomeText}
                            disabled={!canEditCatalog}
                            onChange={(e) => setStoryForm((p) => ({ ...p, outcomeText: e.target.value }))}
                            placeholder="Measurable result shipped in production..."
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      {/* Story Photo Upload + Preview */}
                      <div className="space-y-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Story Photo (shown in Featured Card &amp; Expanded + Drawer)
                          </label>
                          {canEditCatalog && (
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B57D0] text-white text-[11px] font-semibold cursor-pointer hover:bg-blue-600 transition-colors">
                              <Upload className="w-3 h-3" />
                              <span>Upload Photo</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="sr-only"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) handleStoryImageUpload(file);
                                  e.currentTarget.value = '';
                                }}
                              />
                            </label>
                          )}
                        </div>

                        <input
                          type="text"
                          value={storyForm.imageUrl}
                          disabled={!canEditCatalog}
                          onChange={(e) => setStoryForm((p) => ({ ...p, imageUrl: e.target.value }))}
                          placeholder="https://... or /assets/... or upload image above"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                        />

                        {storyForm.imageUrl && (
                          <div className="relative h-36 rounded-xl overflow-hidden border border-slate-200 dark:border-white/10">
                            <img
                              src={storyForm.imageUrl}
                              alt="Story preview"
                              className="w-full h-full object-cover"
                            />
                            {canEditCatalog && (
                              <button
                                type="button"
                                onClick={() => setStoryForm((p) => ({ ...p, imageUrl: '' }))}
                                className="absolute top-2 right-2 px-2 py-1 rounded-md bg-black/70 text-white text-[10px] font-semibold hover:bg-black"
                              >
                                Remove Photo
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Impact Metrics */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Impact Metrics (e.g. 50%+ | less time from brief to demo)
                          </label>
                          {canEditCatalog && storyForm.metrics.length < 6 && (
                            <button
                              type="button"
                              onClick={() =>
                                setStoryForm((p) => ({
                                  ...p,
                                  metrics: [...p.metrics, { value: '', label: '' }],
                                }))
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B57D0] dark:text-[#60A5FA] hover:underline"
                            >
                              <Plus className="w-3 h-3" /> Add Metric
                            </button>
                          )}
                        </div>

                        <div className="space-y-2">
                          {storyForm.metrics.map((metric, mIdx) => (
                            <div key={mIdx} className="grid grid-cols-12 gap-2 items-center">
                              <input
                                type="text"
                                value={metric.value}
                                disabled={!canEditCatalog}
                                onChange={(e) =>
                                  setStoryForm((p) => ({
                                    ...p,
                                    metrics: p.metrics.map((row, idx) =>
                                      idx === mIdx ? { ...row, value: e.target.value } : row
                                    ),
                                  }))
                                }
                                placeholder="50%+"
                                className="col-span-4 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                              />
                              <input
                                type="text"
                                value={metric.label}
                                disabled={!canEditCatalog}
                                onChange={(e) =>
                                  setStoryForm((p) => ({
                                    ...p,
                                    metrics: p.metrics.map((row, idx) =>
                                      idx === mIdx ? { ...row, label: e.target.value } : row
                                    ),
                                  }))
                                }
                                placeholder="faster delivery from prompt to production"
                                className="col-span-7 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                              />
                              <button
                                type="button"
                                disabled={!canEditCatalog || storyForm.metrics.length <= 1}
                                onClick={() =>
                                  setStoryForm((p) => ({
                                    ...p,
                                    metrics: p.metrics.filter((_, idx) => idx !== mIdx),
                                  }))
                                }
                                className="col-span-1 flex justify-center text-slate-400 hover:text-red-500 disabled:opacity-30"
                                title="Remove metric"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-6 pt-1">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={storyForm.isFeatured}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setStoryForm((p) => ({ ...p, isFeatured: e.target.checked }))
                            }
                            className="rounded border-slate-300 text-[#0B57D0]"
                          />
                          <span>Featured Hero Card (Big Spotlight Banner)</span>
                        </label>

                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={storyForm.isActive}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setStoryForm((p) => ({ ...p, isActive: e.target.checked }))
                            }
                            className="rounded border-slate-300 text-[#0B57D0]"
                          />
                          <span>Published on Landing Page</span>
                        </label>
                      </div>

                      {canEditCatalog && (
                        <div className="pt-3 border-t border-slate-100 dark:border-white/10 flex justify-end">
                          <button
                            type="submit"
                            disabled={savingStory}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-60 transition-colors"
                          >
                            {savingStory ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            <span>{editingStoryId ? 'Update Story Live' : 'Publish Story Live'}</span>
                          </button>
                        </div>
                      )}
                    </form>
                  </div>
                </div>
              )}

              {/* USER INTEGRATIONS CATALOG MANAGER TAB */}
              {activeTab === 'user-integrations' && (
                <div className="max-w-7xl space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                        Workspace Integrations &amp; Logos Catalog
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Add or customize integrations shown in the user Integrations page, set custom PNG/SVG logos, and manage Google OAuth or API Key connectors.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={resetWsIntEditor}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Integration</span>
                      </button>

                      <button
                        type="button"
                        disabled={restoringWsInt || !canEditCatalog}
                        onClick={handleRestoreWsInts}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-50"
                      >
                        {restoringWsInt ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        <span>Restore Defaults</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid lg:grid-cols-12 gap-6 items-start">
                    {/* Left: Integrations List */}
                    <div className="lg:col-span-6 space-y-2.5 max-h-[760px] overflow-y-auto pr-1">
                      {workspaceIntList.map((item) => {
                        const selected = editingWsIntId === item.id;
                        return (
                          <div
                            key={item.id}
                            onClick={() => startEditWsInt(item)}
                            className={`cursor-pointer rounded-2xl border p-3.5 flex items-center gap-3.5 transition-all ${
                              selected
                                ? 'border-[#0B57D0] bg-[#0B57D0]/5 dark:bg-[#0B57D0]/10 shadow-sm'
                                : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] hover:border-slate-300 dark:hover:border-white/20'
                            }`}
                          >
                            <div className="w-11 h-11 rounded-xl bg-white dark:bg-[#070B14] border border-slate-200 dark:border-white/10 flex items-center justify-center shrink-0 shadow-xs">
                              <BrandMarkSvg
                                id={item.id}
                                name={item.name}
                                logoUrl={item.logoUrl}
                                brandColor={item.brandColor}
                                size={26}
                              />
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                                  {item.name}
                                </span>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                                  {item.category}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                    item.authType === 'google_oauth'
                                      ? 'bg-blue-100 dark:bg-blue-950/60 text-[#0B57D0] dark:text-[#60A5FA]'
                                      : item.authType === 'webhook'
                                      ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300'
                                      : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                  }`}
                                >
                                  {item.authType === 'google_oauth'
                                    ? 'Auto Google OAuth'
                                    : item.authType === 'webhook'
                                    ? 'Webhook'
                                    : 'API Key'}
                                </span>
                                {!item.isActive && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-100 text-red-700">
                                    Hidden
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {item.description}
                              </p>
                            </div>

                            {canEditCatalog && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteWsInt(item);
                                }}
                                disabled={deletingWsIntId === item.id}
                                className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors shrink-0"
                                title="Delete integration"
                              >
                                {deletingWsIntId === item.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Right: Integration Editor Form */}
                    <form
                      onSubmit={handleSaveWsInt}
                      className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 sm:p-6 space-y-4"
                    >
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-white/10">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-[#060B16] border border-slate-200 dark:border-white/10 flex items-center justify-center">
                            <BrandMarkSvg
                              id={wsIntForm.id || wsIntForm.name || 'custom'}
                              name={wsIntForm.name}
                              logoUrl={wsIntForm.logoUrl}
                              brandColor={wsIntForm.brandColor}
                              size={24}
                            />
                          </div>
                          <div>
                            <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                              {editingWsIntId ? `Editing: ${wsIntForm.name}` : 'Create New Integration'}
                            </h2>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Published live inside the user Integrations menu.
                            </p>
                          </div>
                        </div>

                        {editingWsIntId && (
                          <button
                            type="button"
                            onClick={resetWsIntEditor}
                            className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white"
                          >
                            New Connector
                          </button>
                        )}
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Integration Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={wsIntForm.name}
                            disabled={!canEditCatalog}
                            onChange={(e) => setWsIntForm((p) => ({ ...p, name: e.target.value }))}
                            placeholder="e.g. HubSpot, WhatsApp Business, Supabase"
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Category
                          </label>
                          <select
                            value={wsIntForm.category}
                            disabled={!canEditCatalog}
                            onChange={(e) => setWsIntForm((p) => ({ ...p, category: e.target.value }))}
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                          >
                            <option value="Google Workspace">Google Workspace</option>
                            <option value="Developer">Developer</option>
                            <option value="Payments">Payments</option>
                            <option value="Marketing">Marketing</option>
                            <option value="Microsoft">Microsoft</option>
                            <option value="Custom">Custom</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-3 gap-3">
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Connection Method
                          </label>
                          <select
                            value={wsIntForm.authType}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setWsIntForm((p) => ({
                                ...p,
                                authType: e.target.value as WorkspaceIntegrationAuthType,
                              }))
                            }
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                          >
                            <option value="api_key">User API Key</option>
                            <option value="google_oauth">Auto Google OAuth</option>
                            <option value="webhook">Custom Webhook</option>
                          </select>
                        </div>

                        {wsIntForm.authType === 'google_oauth' ? (
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Google Service
                            </label>
                            <select
                              value={wsIntForm.googleService}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setWsIntForm((p) => ({
                                  ...p,
                                  googleService: e.target.value as GoogleWorkspaceServiceType | '',
                                }))
                              }
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            >
                              <option value="gmail">Gmail</option>
                              <option value="drive">Google Drive</option>
                              <option value="sheets">Google Sheets</option>
                              <option value="calendar">Google Calendar</option>
                            </select>
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Brand Accent Color
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="color"
                                value={wsIntForm.brandColor}
                                disabled={!canEditCatalog}
                                onChange={(e) =>
                                  setWsIntForm((p) => ({ ...p, brandColor: e.target.value }))
                                }
                                className="h-8 w-10 rounded cursor-pointer border border-slate-200 dark:border-white/15 bg-transparent"
                              />
                              <input
                                type="text"
                                value={wsIntForm.brandColor}
                                disabled={!canEditCatalog}
                                onChange={(e) =>
                                  setWsIntForm((p) => ({ ...p, brandColor: e.target.value }))
                                }
                                className="flex-1 px-2.5 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                              />
                            </div>
                          </div>
                        )}

                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Sort Order
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={999}
                            value={wsIntForm.sortOrder}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setWsIntForm((p) => ({ ...p, sortOrder: Number(e.target.value) || 0 }))
                            }
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Description
                        </label>
                        <textarea
                          rows={2}
                          value={wsIntForm.description}
                          disabled={!canEditCatalog}
                          onChange={(e) =>
                            setWsIntForm((p) => ({ ...p, description: e.target.value }))
                          }
                          placeholder="What this connector lets users automate inside their apps..."
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                        />
                      </div>

                      {/* Custom Brand Logo Upload / URL */}
                      <div className="space-y-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Custom Logo Image (leave empty to use crisp built-in vector mark)
                          </label>
                          {canEditCatalog && (
                            <div className="flex items-center gap-2">
                              {wsIntForm.logoUrl && (
                                <button
                                  type="button"
                                  onClick={() => setWsIntForm((p) => ({ ...p, logoUrl: '' }))}
                                  className="text-[11px] font-semibold text-slate-500 hover:text-red-500"
                                >
                                  Clear Logo
                                </button>
                              )}
                              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B57D0] text-white text-[11px] font-semibold cursor-pointer hover:bg-blue-600 transition-colors">
                                <Upload className="w-3 h-3" />
                                <span>Upload Logo</span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                  className="sr-only"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) handleWsIntLogoUpload(file);
                                    e.currentTarget.value = '';
                                  }}
                                />
                              </label>
                            </div>
                          )}
                        </div>

                        <input
                          type="text"
                          value={wsIntForm.logoUrl}
                          disabled={!canEditCatalog}
                          onChange={(e) => setWsIntForm((p) => ({ ...p, logoUrl: e.target.value }))}
                          placeholder="https://... or upload PNG/SVG logo above"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                        />
                      </div>

                      {wsIntForm.authType !== 'google_oauth' && (
                        <div className="grid sm:grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Credential Field Label
                            </label>
                            <input
                              type="text"
                              value={wsIntForm.apiKeyLabel}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setWsIntForm((p) => ({ ...p, apiKeyLabel: e.target.value }))
                              }
                              placeholder="e.g. Secret API Key"
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Placeholder Hint
                            </label>
                            <input
                              type="text"
                              value={wsIntForm.apiKeyPlaceholder}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setWsIntForm((p) => ({ ...p, apiKeyPlaceholder: e.target.value }))
                              }
                              placeholder="e.g. sk_live_..."
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                      )}

                      <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-3">
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          Connector Links &amp; Attribution (Docs, Terms, Provider URLs)
                        </div>
                        <div className="grid sm:grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Docs URL
                            </label>
                            <input
                              type="url"
                              value={wsIntForm.docsUrl}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setWsIntForm((p) => ({ ...p, docsUrl: e.target.value }))
                              }
                              placeholder="https://docs.example.com"
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Terms URL
                            </label>
                            <input
                              type="url"
                              value={wsIntForm.termsUrl}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setWsIntForm((p) => ({ ...p, termsUrl: e.target.value }))
                              }
                              placeholder="https://example.com/terms"
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Pricing URL
                            </label>
                            <input
                              type="url"
                              value={wsIntForm.pricingUrl}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setWsIntForm((p) => ({ ...p, pricingUrl: e.target.value }))
                              }
                              placeholder="https://example.com/pricing"
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Provider Rules URL
                            </label>
                            <input
                              type="url"
                              value={wsIntForm.providerRulesUrl}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setWsIntForm((p) => ({ ...p, providerRulesUrl: e.target.value }))
                              }
                              placeholder="https://example.com/rules"
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Credentials Dashboard URL
                            </label>
                            <input
                              type="url"
                              value={wsIntForm.credentialsUrl}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setWsIntForm((p) => ({ ...p, credentialsUrl: e.target.value }))
                              }
                              placeholder="https://developer.example.com/apps"
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Created By Label
                            </label>
                            <input
                              type="text"
                              value={wsIntForm.createdByLabel}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setWsIntForm((p) => ({ ...p, createdByLabel: e.target.value }))
                              }
                              placeholder="Selvix AI by Google"
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="sm:col-span-2 space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Created By Website URL
                            </label>
                            <input
                              type="url"
                              value={wsIntForm.createdByUrl}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setWsIntForm((p) => ({ ...p, createdByUrl: e.target.value }))
                              }
                              placeholder="https://www.google.com"
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="sm:col-span-2 space-y-1.5">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Limitations Notice
                            </label>
                            <textarea
                              rows={2}
                              value={wsIntForm.limitationsText}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setWsIntForm((p) => ({ ...p, limitationsText: e.target.value }))
                              }
                              placeholder="Rate limits and usage notes shown on connected connector page..."
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-5 pt-1">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={wsIntForm.isRecommended}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setWsIntForm((p) => ({ ...p, isRecommended: e.target.checked }))
                            }
                            className="rounded border-slate-300 text-[#0B57D0]"
                          />
                          <span>Recommended</span>
                        </label>

                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={wsIntForm.isFeatured}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setWsIntForm((p) => ({ ...p, isFeatured: e.target.checked }))
                            }
                            className="rounded border-slate-300 text-[#0B57D0]"
                          />
                          <span>Hero Spotlight</span>
                        </label>

                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={wsIntForm.usesCredits}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setWsIntForm((p) => ({ ...p, usesCredits: e.target.checked }))
                            }
                            className="rounded border-slate-300 text-[#0B57D0]"
                          />
                          <span>Uses Credits</span>
                        </label>

                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={wsIntForm.supportsEnvironment}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setWsIntForm((p) => ({ ...p, supportsEnvironment: e.target.checked }))
                            }
                            className="rounded border-slate-300 text-[#0B57D0]"
                          />
                          <span>Sandbox / Live Toggle</span>
                        </label>

                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={wsIntForm.isActive}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setWsIntForm((p) => ({ ...p, isActive: e.target.checked }))
                            }
                            className="rounded border-slate-300 text-[#0B57D0]"
                          />
                          <span>Active for Users</span>
                        </label>
                      </div>

                      {canEditCatalog && (
                        <div className="pt-3 border-t border-slate-100 dark:border-white/10 flex justify-end">
                          <button
                            type="submit"
                            disabled={savingWsInt}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-60 transition-colors"
                          >
                            {savingWsInt ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            <span>{editingWsIntId ? 'Save Connector' : 'Add Connector'}</span>
                          </button>
                        </div>
                      )}
                    </form>
                  </div>
                </div>
              )}

              {/* SOLUTIONS PAGES CMS TAB */}
              {activeTab === 'solutions' && (
                <div className="max-w-7xl space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                        Solutions Pages &amp; Visual Showcase CMS
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Manage dedicated pages linked from the Solutions menu (/solutions/slug). Edit copy, upload hero banners, company logos, department showcase screenshots, workflow banners, connectors artwork, and security cards.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {editingSolutionSlug && onPreviewSolution && (
                        <button
                          type="button"
                          onClick={() => onPreviewSolution(editingSolutionSlug)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Preview Live Page</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={resetSolutionEditor}
                        disabled={!canEditCatalog}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Solution Page</span>
                      </button>

                      <button
                        type="button"
                        disabled={restoringSolutions || !canEditCatalog}
                        onClick={handleRestoreDefaultSolutions}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-50"
                      >
                        {restoringSolutions ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        <span>Restore Defaults</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid lg:grid-cols-12 gap-6 items-start">
                    {/* Left Column: Existing Solution Pages */}
                    <div className="lg:col-span-4 space-y-2.5">
                      {solutionsList.map((page) => {
                        const isSelected = editingSolutionSlug === page.slug;
                        return (
                          <div
                            key={page.slug}
                            onClick={() => startEditSolution(page)}
                            className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                              isSelected
                                ? 'border-[#0B57D0] bg-[#0B57D0]/5 dark:bg-[#0B57D0]/10 shadow-sm'
                                : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] hover:border-slate-300 dark:hover:border-white/20'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                                    {page.menuLabel}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                      page.isActive
                                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-400'
                                    }`}
                                  >
                                    {page.isActive ? 'Live' : 'Draft'}
                                  </span>
                                </div>
                                <div className="text-[11px] font-mono text-[#0B57D0] dark:text-[#60A5FA] mt-0.5 truncate">
                                  /solutions/{page.slug}
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                                  {page.menuDescription || page.heroSubtitle}
                                </p>
                              </div>

                              {canEditCatalog && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteSolution(page);
                                  }}
                                  disabled={deletingSolutionSlug === page.slug}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors shrink-0"
                                  title="Delete solution page"
                                >
                                  {deletingSolutionSlug === page.slug ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                            </div>

                            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-white/10 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                              <span>
                                {page.showcaseCards.length} showcase · {page.trustedCompanies.length} logos
                              </span>
                              {onPreviewSolution && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onPreviewSolution(page.slug);
                                  }}
                                  className="inline-flex items-center gap-1 font-semibold text-[#0B57D0] dark:text-[#60A5FA] hover:underline"
                                >
                                  <span>Open</span>
                                  <ArrowUpRight className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {solutionsList.length === 0 && (
                        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-6 text-center text-xs text-slate-500">
                          No solution pages found. Click Restore Defaults or Add Solution Page.
                        </div>
                      )}
                    </div>

                    {/* Right Column: Complete Editor Form */}
                    <form
                      onSubmit={handleSaveSolution}
                      className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 sm:p-6 space-y-6"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-white/10">
                        <div>
                          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                            {editingSolutionSlug
                              ? `Editing: ${solutionForm.menuLabel || editingSolutionSlug}`
                              : 'Create New Solution Page'}
                          </h2>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Changes go live immediately across the Solutions navbar dropdown, mobile drawer, footer, and /solutions/{solutionForm.slug || 'slug'}.
                          </p>
                        </div>

                        {canEditCatalog && (
                          <button
                            type="submit"
                            disabled={savingSolution}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-60 transition-colors"
                          >
                            {savingSolution ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            <span>{editingSolutionSlug ? 'Save Solution Page' : 'Publish Solution Page'}</span>
                          </button>
                        )}
                      </div>

                      {/* 1. Menu & Routing Metadata */}
                      <div className="space-y-3">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          1. Menu &amp; Route Settings
                        </div>
                        <div className="grid sm:grid-cols-3 gap-3">
                          <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Menu Label
                            </label>
                            <input
                              type="text"
                              value={solutionForm.menuLabel}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setSolutionForm((p) => ({ ...p, menuLabel: e.target.value }))
                              }
                              placeholder="Selvix for Work"
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              URL Slug (/solutions/...)
                            </label>
                            <input
                              type="text"
                              value={solutionForm.slug}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setSolutionForm((p) => ({
                                  ...p,
                                  slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                                }))
                              }
                              placeholder="for-work"
                              className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Sort Order &amp; Visibility
                            </label>
                            <div className="flex items-center gap-3">
                              <input
                                type="number"
                                min={0}
                                max={999}
                                value={solutionForm.sortOrder}
                                disabled={!canEditCatalog}
                                onChange={(e) =>
                                  setSolutionForm((p) => ({
                                    ...p,
                                    sortOrder: Number(e.target.value) || 0,
                                  }))
                                }
                                className="w-20 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                              />
                              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={solutionForm.isActive}
                                  disabled={!canEditCatalog}
                                  onChange={(e) =>
                                    setSolutionForm((p) => ({ ...p, isActive: e.target.checked }))
                                  }
                                  className="rounded border-slate-300 text-[#0B57D0]"
                                />
                                <span>Live</span>
                              </label>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Dropdown Subtitle
                          </label>
                          <input
                            type="text"
                            value={solutionForm.menuDescription}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setSolutionForm((p) => ({ ...p, menuDescription: e.target.value }))
                            }
                            placeholder="Build internal tools, customer portals, and business software."
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      {/* 2. Hero Section & Hero Images */}
                      <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-white/10">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          2. Hero Headline, Buttons &amp; Visuals
                        </div>

                        <div className="grid sm:grid-cols-3 gap-3">
                          <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Hero Eyebrow Badge
                            </label>
                            <input
                              type="text"
                              value={solutionForm.heroBadge}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setSolutionForm((p) => ({ ...p, heroBadge: e.target.value }))
                              }
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Primary Button
                            </label>
                            <input
                              type="text"
                              value={solutionForm.primaryCtaText}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setSolutionForm((p) => ({ ...p, primaryCtaText: e.target.value }))
                              }
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Secondary Button
                            </label>
                            <input
                              type="text"
                              value={solutionForm.secondaryCtaText}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setSolutionForm((p) => ({ ...p, secondaryCtaText: e.target.value }))
                              }
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Hero Main Title
                          </label>
                          <input
                            type="text"
                            value={solutionForm.heroTitle}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setSolutionForm((p) => ({ ...p, heroTitle: e.target.value }))
                            }
                            placeholder="Build the software that runs your business"
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Hero Subtitle
                          </label>
                          <textarea
                            rows={2}
                            value={solutionForm.heroSubtitle}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setSolutionForm((p) => ({ ...p, heroSubtitle: e.target.value }))
                            }
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                          />
                        </div>

                        {/* Hero Center Image Upload */}
                        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Hero Main Showcase Image (leave empty for built-in gradient showcase)
                            </span>
                            {canEditCatalog && (
                              <div className="flex items-center gap-2">
                                {solutionForm.heroImageUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSolutionForm((p) => ({ ...p, heroImageUrl: '' }))
                                    }
                                    className="text-[11px] font-semibold text-red-500 hover:underline"
                                  >
                                    Clear
                                  </button>
                                )}
                                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B57D0] text-white text-[11px] font-semibold cursor-pointer hover:bg-blue-600">
                                  <Upload className="w-3 h-3" />
                                  <span>Upload Image</span>
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    className="sr-only"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) {
                                        handleSolutionImageUpload(file, (url) =>
                                          setSolutionForm((p) => ({ ...p, heroImageUrl: url }))
                                        );
                                      }
                                      e.currentTarget.value = '';
                                    }}
                                  />
                                </label>
                              </div>
                            )}
                          </div>
                          {solutionForm.heroImageUrl && (
                            <img
                              src={solutionForm.heroImageUrl}
                              alt="Hero preview"
                              className="w-full max-h-44 object-cover rounded-lg border border-slate-200 dark:border-white/10"
                            />
                          )}
                          <input
                            type="text"
                            value={solutionForm.heroImageUrl}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setSolutionForm((p) => ({ ...p, heroImageUrl: e.target.value }))
                            }
                            placeholder="https://... or upload PNG/JPG/WEBP above"
                            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                          />
                        </div>

                        {/* Optional Flanking Mini Card Images */}
                        <div className="grid sm:grid-cols-2 gap-3">
                          {(
                            [
                              ['heroLeftTopImageUrl', 'Left Top Card Image (optional)'],
                              ['heroLeftBottomImageUrl', 'Left Bottom Card Image (optional)'],
                              ['heroRightTopImageUrl', 'Right Top Card Image (optional)'],
                              ['heroRightBottomImageUrl', 'Right Bottom Card Image (optional)'],
                            ] as const
                          ).map(([fieldKey, label]) => (
                            <div
                              key={fieldKey}
                              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] p-3 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                  {label}
                                </span>
                                {canEditCatalog && (
                                  <div className="flex items-center gap-2">
                                    {solutionForm[fieldKey] && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSolutionForm((p) => ({ ...p, [fieldKey]: '' }))
                                        }
                                        className="text-[10px] font-semibold text-red-500"
                                      >
                                        Clear
                                      </button>
                                    )}
                                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[10px] font-semibold cursor-pointer">
                                      <Upload className="w-2.5 h-2.5" />
                                      <span>Upload</span>
                                      <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        className="sr-only"
                                        onChange={(e) => {
                                          const file = e.target.files?.[0];
                                          if (file) {
                                            handleSolutionImageUpload(file, (url) =>
                                              setSolutionForm((p) => ({ ...p, [fieldKey]: url }))
                                            );
                                          }
                                          e.currentTarget.value = '';
                                        }}
                                      />
                                    </label>
                                  </div>
                                )}
                              </div>
                              {solutionForm[fieldKey] && (
                                <img
                                  src={solutionForm[fieldKey]}
                                  alt={label}
                                  className="w-full h-20 object-cover rounded-lg border border-slate-200 dark:border-white/10"
                                />
                              )}
                              <input
                                type="text"
                                value={solutionForm[fieldKey] || ''}
                                disabled={!canEditCatalog}
                                onChange={(e) =>
                                  setSolutionForm((p) => ({ ...p, [fieldKey]: e.target.value }))
                                }
                                placeholder="Image URL or upload"
                                className="w-full px-2.5 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* 3. Trusted Companies Logos Grid */}
                      <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-white/10">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            3. Trusted Companies Logos
                          </div>
                          {canEditCatalog && (
                            <button
                              type="button"
                              onClick={() =>
                                setSolutionForm((p) => ({
                                  ...p,
                                  trustedCompanies: [
                                    ...p.trustedCompanies,
                                    {
                                      id: `c-${Date.now().toString(36)}`,
                                      name: 'Partner',
                                      glyph: 'partner',
                                      logoUrl: '',
                                    },
                                  ],
                                }))
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add Company</span>
                            </button>
                          )}
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Section Heading
                          </label>
                          <input
                            type="text"
                            value={solutionForm.trustedHeading}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setSolutionForm((p) => ({ ...p, trustedHeading: e.target.value }))
                            }
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="grid sm:grid-cols-2 gap-2.5">
                          {solutionForm.trustedCompanies.map((company, idx) => (
                            <div
                              key={company.id || idx}
                              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] p-3 space-y-2"
                            >
                              <div className="flex items-center gap-2">
                                {company.logoUrl ? (
                                  <img
                                    src={company.logoUrl}
                                    alt={company.name}
                                    className="w-7 h-7 object-contain rounded bg-white p-0.5 border border-slate-200"
                                  />
                                ) : (
                                  <BrandMarkSvg
                                    id={company.glyph || company.id}
                                    name={company.name}
                                    size={20}
                                  />
                                )}
                                <input
                                  type="text"
                                  value={company.name}
                                  disabled={!canEditCatalog}
                                  onChange={(e) =>
                                    setSolutionForm((p) => ({
                                      ...p,
                                      trustedCompanies: p.trustedCompanies.map((item, i) =>
                                        i === idx ? { ...item, name: e.target.value } : item
                                      ),
                                    }))
                                  }
                                  placeholder="Company name"
                                  className="flex-1 px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                                />
                                {canEditCatalog && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSolutionForm((p) => ({
                                        ...p,
                                        trustedCompanies: p.trustedCompanies.filter(
                                          (_, i) => i !== idx
                                        ),
                                      }))
                                    }
                                    className="p-1 text-slate-400 hover:text-red-500"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={company.logoUrl || ''}
                                  disabled={!canEditCatalog}
                                  onChange={(e) =>
                                    setSolutionForm((p) => ({
                                      ...p,
                                      trustedCompanies: p.trustedCompanies.map((item, i) =>
                                        i === idx ? { ...item, logoUrl: e.target.value } : item
                                      ),
                                    }))
                                  }
                                  placeholder="Logo URL or upload SVG/PNG"
                                  className="flex-1 px-2.5 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                                />
                                {canEditCatalog && (
                                  <label className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#0B57D0] text-white text-[10px] font-semibold cursor-pointer shrink-0">
                                    <Upload className="w-2.5 h-2.5" />
                                    <span>Logo</span>
                                    <input
                                      type="file"
                                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                      className="sr-only"
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                          handleSolutionImageUpload(
                                            file,
                                            (url) =>
                                              setSolutionForm((p) => ({
                                                ...p,
                                                trustedCompanies: p.trustedCompanies.map(
                                                  (item, i) =>
                                                    i === idx ? { ...item, logoUrl: url } : item
                                                ),
                                              })),
                                            true
                                          );
                                        }
                                        e.currentTarget.value = '';
                                      }}
                                    />
                                  </label>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* 4. Department / Use-Case Showcase Cards */}
                      <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-white/10">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            4. Department &amp; Use-Case Showcase Cards
                          </div>
                          {canEditCatalog && (
                            <button
                              type="button"
                              onClick={() =>
                                setSolutionForm((p) => ({
                                  ...p,
                                  showcaseCards: [
                                    ...p.showcaseCards,
                                    {
                                      id: `card-${Date.now().toString(36)}`,
                                      title: 'New Use Case',
                                      description: 'Describe what teams build in minutes.',
                                      imageUrl: '',
                                      mockupVariant: 'renewal-radar',
                                      promptTemplate: '',
                                    },
                                  ],
                                }))
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Add Showcase Card</span>
                            </button>
                          )}
                        </div>

                        <div className="space-y-3">
                          {solutionForm.showcaseCards.map((card, idx) => (
                            <div
                              key={card.id || idx}
                              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] p-4 space-y-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-800 dark:text-white">
                                  Card #{idx + 1}: {card.title || 'Untitled'}
                                </span>
                                {canEditCatalog && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSolutionForm((p) => ({
                                        ...p,
                                        showcaseCards: p.showcaseCards.filter((_, i) => i !== idx),
                                      }))
                                    }
                                    className="text-[11px] font-semibold text-red-500 hover:underline inline-flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Remove</span>
                                  </button>
                                )}
                              </div>

                              <div className="grid sm:grid-cols-2 gap-3">
                                <div className="space-y-1">
                                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                    Card Title
                                  </label>
                                  <input
                                    type="text"
                                    value={card.title}
                                    disabled={!canEditCatalog}
                                    onChange={(e) =>
                                      setSolutionForm((p) => ({
                                        ...p,
                                        showcaseCards: p.showcaseCards.map((c, i) =>
                                          i === idx ? { ...c, title: e.target.value } : c
                                        ),
                                      }))
                                    }
                                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                    Built-In Interactive Fallback Layout
                                  </label>
                                  <select
                                    value={card.mockupVariant || 'renewal-radar'}
                                    disabled={!canEditCatalog}
                                    onChange={(e) =>
                                      setSolutionForm((p) => ({
                                        ...p,
                                        showcaseCards: p.showcaseCards.map((c, i) =>
                                          i === idx
                                            ? {
                                                ...c,
                                                mockupVariant: e.target
                                                  .value as SolutionMockupVariant,
                                              }
                                            : c
                                        ),
                                      }))
                                    }
                                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                                  >
                                    <option value="renewal-radar">Customer Success / Renewal Radar</option>
                                    <option value="feedback-hub">Product Feedback Hub</option>
                                    <option value="design-system">Design System Showcase</option>
                                    <option value="commerce-pos">Commerce &amp; POS Orders</option>
                                    <option value="ops-metrics">Operations Metrics</option>
                                    <option value="portal-records">Records Portal</option>
                                  </select>
                                </div>
                              </div>

                              <div className="space-y-1">
                                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                  Description
                                </label>
                                <input
                                  type="text"
                                  value={card.description}
                                  disabled={!canEditCatalog}
                                  onChange={(e) =>
                                    setSolutionForm((p) => ({
                                      ...p,
                                      showcaseCards: p.showcaseCards.map((c, i) =>
                                        i === idx ? { ...c, description: e.target.value } : c
                                      ),
                                    }))
                                  }
                                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                                />
                              </div>

                              <div className="space-y-1">
                                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                  Builder Prompt Template (launches Builder when user clicks card)
                                </label>
                                <input
                                  type="text"
                                  value={card.promptTemplate || ''}
                                  disabled={!canEditCatalog}
                                  onChange={(e) =>
                                    setSolutionForm((p) => ({
                                      ...p,
                                      showcaseCards: p.showcaseCards.map((c, i) =>
                                        i === idx ? { ...c, promptTemplate: e.target.value } : c
                                      ),
                                    }))
                                  }
                                  placeholder="Build a Customer Success Renewal Radar dashboard..."
                                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                                />
                              </div>

                              <div className="space-y-2 pt-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                    Custom Card Screenshot / Photo (overrides interactive mockup when set)
                                  </span>
                                  {canEditCatalog && (
                                    <div className="flex items-center gap-2">
                                      {card.imageUrl && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setSolutionForm((p) => ({
                                              ...p,
                                              showcaseCards: p.showcaseCards.map((c, i) =>
                                                i === idx ? { ...c, imageUrl: '' } : c
                                              ),
                                            }))
                                          }
                                          className="text-[10px] font-semibold text-red-500"
                                        >
                                          Use Mockup Instead
                                        </button>
                                      )}
                                      <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B57D0] text-white text-[10px] font-semibold cursor-pointer">
                                        <Upload className="w-2.5 h-2.5" />
                                        <span>Upload Card Image</span>
                                        <input
                                          type="file"
                                          accept="image/png,image/jpeg,image/webp"
                                          className="sr-only"
                                          onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (file) {
                                              handleSolutionImageUpload(file, (url) =>
                                                setSolutionForm((p) => ({
                                                  ...p,
                                                  showcaseCards: p.showcaseCards.map((c, i) =>
                                                    i === idx ? { ...c, imageUrl: url } : c
                                                  ),
                                                }))
                                              );
                                            }
                                            e.currentTarget.value = '';
                                          }}
                                        />
                                      </label>
                                    </div>
                                  )}
                                </div>
                                {card.imageUrl && (
                                  <img
                                    src={card.imageUrl}
                                    alt={card.title}
                                    className="w-full max-h-40 object-cover rounded-lg border border-slate-200 dark:border-white/10"
                                  />
                                )}
                                <input
                                  type="text"
                                  value={card.imageUrl}
                                  disabled={!canEditCatalog}
                                  onChange={(e) =>
                                    setSolutionForm((p) => ({
                                      ...p,
                                      showcaseCards: p.showcaseCards.map((c, i) =>
                                        i === idx ? { ...c, imageUrl: e.target.value } : c
                                      ),
                                    }))
                                  }
                                  placeholder="https://... or upload PNG/JPG/WEBP above"
                                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* 5. Build / Run / Govern Workflow Trio */}
                      <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-white/10">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          5. Build / Run / Govern Workflow Section
                        </div>
                        <div className="grid sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Build Card Title
                            </label>
                            <input
                              type="text"
                              value={solutionForm.workflowBuildTitle}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setSolutionForm((p) => ({
                                  ...p,
                                  workflowBuildTitle: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Build Prompt Placeholder
                            </label>
                            <input
                              type="text"
                              value={solutionForm.workflowBuildPromptPlaceholder}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setSolutionForm((p) => ({
                                  ...p,
                                  workflowBuildPromptPlaceholder: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Build Card Description
                          </label>
                          <textarea
                            rows={2}
                            value={solutionForm.workflowBuildDescription}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setSolutionForm((p) => ({
                                ...p,
                                workflowBuildDescription: e.target.value,
                              }))
                            }
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Build Card Background Image (optional, replaces gradient)
                            </span>
                            {canEditCatalog && (
                              <div className="flex items-center gap-2">
                                {solutionForm.workflowBuildImageUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSolutionForm((p) => ({ ...p, workflowBuildImageUrl: '' }))
                                    }
                                    className="text-[11px] font-semibold text-red-500"
                                  >
                                    Clear
                                  </button>
                                )}
                                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B57D0] text-white text-[11px] font-semibold cursor-pointer">
                                  <Upload className="w-3 h-3" />
                                  <span>Upload</span>
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    className="sr-only"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) {
                                        handleSolutionImageUpload(file, (url) =>
                                          setSolutionForm((p) => ({
                                            ...p,
                                            workflowBuildImageUrl: url,
                                          }))
                                        );
                                      }
                                      e.currentTarget.value = '';
                                    }}
                                  />
                                </label>
                              </div>
                            )}
                          </div>
                          {solutionForm.workflowBuildImageUrl && (
                            <img
                              src={solutionForm.workflowBuildImageUrl}
                              alt="Workflow Build"
                              className="w-full max-h-32 object-cover rounded-lg border border-slate-200 dark:border-white/10"
                            />
                          )}
                          <input
                            type="text"
                            value={solutionForm.workflowBuildImageUrl}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setSolutionForm((p) => ({
                                ...p,
                                workflowBuildImageUrl: e.target.value,
                              }))
                            }
                            placeholder="https://... or upload image"
                            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="grid sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Run Card Title &amp; Copy
                            </label>
                            <input
                              type="text"
                              value={solutionForm.workflowRunTitle}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setSolutionForm((p) => ({
                                  ...p,
                                  workflowRunTitle: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white mb-1.5"
                            />
                            <textarea
                              rows={2}
                              value={solutionForm.workflowRunDescription}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setSolutionForm((p) => ({
                                  ...p,
                                  workflowRunDescription: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Govern Card Title &amp; Copy
                            </label>
                            <input
                              type="text"
                              value={solutionForm.workflowGovernTitle}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setSolutionForm((p) => ({
                                  ...p,
                                  workflowGovernTitle: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white mb-1.5"
                            />
                            <textarea
                              rows={2}
                              value={solutionForm.workflowGovernDescription}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setSolutionForm((p) => ({
                                  ...p,
                                  workflowGovernDescription: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                      </div>

                      {/* 6. Dark MCP Connectors Hub & Security Built In */}
                      <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-white/10">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          6. Connectors Hub &amp; Security Controls
                        </div>

                        <div className="grid sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Connectors Heading
                            </label>
                            <input
                              type="text"
                              value={solutionForm.connectorsHeading}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setSolutionForm((p) => ({
                                  ...p,
                                  connectorsHeading: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Connectors CTA Button
                            </label>
                            <input
                              type="text"
                              value={solutionForm.connectorsCtaText}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setSolutionForm((p) => ({
                                  ...p,
                                  connectorsCtaText: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Connectors Artwork Image (leave empty for built-in MCP hub grid)
                            </span>
                            {canEditCatalog && (
                              <div className="flex items-center gap-2">
                                {solutionForm.connectorsImageUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSolutionForm((p) => ({ ...p, connectorsImageUrl: '' }))
                                    }
                                    className="text-[11px] font-semibold text-red-500"
                                  >
                                    Clear
                                  </button>
                                )}
                                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B57D0] text-white text-[11px] font-semibold cursor-pointer">
                                  <Upload className="w-3 h-3" />
                                  <span>Upload</span>
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    className="sr-only"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) {
                                        handleSolutionImageUpload(file, (url) =>
                                          setSolutionForm((p) => ({
                                            ...p,
                                            connectorsImageUrl: url,
                                          }))
                                        );
                                      }
                                      e.currentTarget.value = '';
                                    }}
                                  />
                                </label>
                              </div>
                            )}
                          </div>
                          {solutionForm.connectorsImageUrl && (
                            <img
                              src={solutionForm.connectorsImageUrl}
                              alt="Connectors banner"
                              className="w-full max-h-36 object-cover rounded-lg border border-slate-200 dark:border-white/10"
                            />
                          )}
                          <input
                            type="text"
                            value={solutionForm.connectorsImageUrl}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setSolutionForm((p) => ({
                                ...p,
                                connectorsImageUrl: e.target.value,
                              }))
                            }
                            placeholder="https://... or upload image"
                            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Security Section Heading
                          </label>
                          <input
                            type="text"
                            value={solutionForm.securityHeading}
                            disabled={!canEditCatalog}
                            onChange={(e) =>
                              setSolutionForm((p) => ({ ...p, securityHeading: e.target.value }))
                            }
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Security Cards
                            </span>
                            {canEditCatalog && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSolutionForm((p) => ({
                                    ...p,
                                    securityItems: [
                                      ...p.securityItems,
                                      {
                                        id: `sec-${Date.now().toString(36)}`,
                                        icon: 'shield',
                                        title: 'New control',
                                        description: 'Describe your workspace security guarantee.',
                                        imageUrl: '',
                                      },
                                    ],
                                  }))
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add Security Card</span>
                              </button>
                            )}
                          </div>

                          {solutionForm.securityItems.map((sec, idx) => (
                            <div
                              key={sec.id || idx}
                              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] p-3 space-y-2"
                            >
                              <div className="grid sm:grid-cols-3 gap-2">
                                <select
                                  value={sec.icon}
                                  disabled={!canEditCatalog}
                                  onChange={(e) =>
                                    setSolutionForm((p) => ({
                                      ...p,
                                      securityItems: p.securityItems.map((item, i) =>
                                        i === idx
                                          ? {
                                              ...item,
                                              icon: e.target.value as SolutionSecurityItemDTO['icon'],
                                            }
                                          : item
                                      ),
                                    }))
                                  }
                                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                                >
                                  <option value="lock">Lock Icon</option>
                                  <option value="shield">Shield Icon</option>
                                  <option value="database">Database Icon</option>
                                  <option value="key">Key Icon</option>
                                </select>
                                <input
                                  type="text"
                                  value={sec.title}
                                  disabled={!canEditCatalog}
                                  onChange={(e) =>
                                    setSolutionForm((p) => ({
                                      ...p,
                                      securityItems: p.securityItems.map((item, i) =>
                                        i === idx ? { ...item, title: e.target.value } : item
                                      ),
                                    }))
                                  }
                                  placeholder="Title"
                                  className="sm:col-span-2 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                                />
                              </div>

                              <textarea
                                rows={2}
                                value={sec.description}
                                disabled={!canEditCatalog}
                                onChange={(e) =>
                                  setSolutionForm((p) => ({
                                    ...p,
                                    securityItems: p.securityItems.map((item, i) =>
                                      i === idx ? { ...item, description: e.target.value } : item
                                    ),
                                  }))
                                }
                                placeholder="Security guarantee details..."
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                              />

                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 flex-1">
                                  <input
                                    type="text"
                                    value={sec.imageUrl || ''}
                                    disabled={!canEditCatalog}
                                    onChange={(e) =>
                                      setSolutionForm((p) => ({
                                        ...p,
                                        securityItems: p.securityItems.map((item, i) =>
                                          i === idx ? { ...item, imageUrl: e.target.value } : item
                                        ),
                                      }))
                                    }
                                    placeholder="Optional custom icon URL"
                                    className="flex-1 px-2.5 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                                  />
                                  {canEditCatalog && (
                                    <label className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[10px] font-semibold cursor-pointer">
                                      <Upload className="w-2.5 h-2.5" />
                                      <span>Icon</span>
                                      <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                        className="sr-only"
                                        onChange={(e) => {
                                          const file = e.target.files?.[0];
                                          if (file) {
                                            handleSolutionImageUpload(
                                              file,
                                              (url) =>
                                                setSolutionForm((p) => ({
                                                  ...p,
                                                  securityItems: p.securityItems.map((item, i) =>
                                                    i === idx ? { ...item, imageUrl: url } : item
                                                  ),
                                                })),
                                              true
                                            );
                                          }
                                          e.currentTarget.value = '';
                                        }}
                                      />
                                    </label>
                                  )}
                                </div>
                                {canEditCatalog && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSolutionForm((p) => ({
                                        ...p,
                                        securityItems: p.securityItems.filter((_, i) => i !== idx),
                                      }))
                                    }
                                    className="p-1 text-slate-400 hover:text-red-500"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {canEditCatalog && (
                        <div className="pt-4 border-t border-slate-100 dark:border-white/10 flex justify-end">
                          <button
                            type="submit"
                            disabled={savingSolution}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-60 transition-colors"
                          >
                            {savingSolution ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {editingSolutionSlug ? 'Save Solution Page' : 'Publish Solution Page'}
                            </span>
                          </button>
                        </div>
                      )}
                    </form>
                  </div>
                </div>
              )}

              {/* LANDING MARQUEE LOGOS CMS TAB */}
              {activeTab === 'marquee' && (
                <div className="max-w-6xl space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                        Scrolling Partner Logos (Landing Marquee)
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Add new companies, upload custom PNG/JPG/SVG logos, reorder items, or toggle visibility. Updates appear live on the scrolling strip right below the landing hero.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAddMarqueeCompany}
                        disabled={!canEditCatalog}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Company</span>
                      </button>

                      <button
                        type="button"
                        disabled={restoringMarquee || !canEditCatalog}
                        onClick={handleRestoreMarquee}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-50"
                      >
                        {restoringMarquee ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        <span>Restore Defaults</span>
                      </button>
                    </div>
                  </div>

                  {/* Live Scrolling Preview Strip */}
                  <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-4 space-y-3 overflow-hidden">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <span>Live Scrolling Preview</span>
                      <span>
                        {marqueeForm.brands.filter((b) => b.isActive !== false).length} active ·{' '}
                        {marqueeForm.brands.length} total
                      </span>
                    </div>
                    <p className="text-center text-xs font-medium text-slate-500 dark:text-slate-400">
                      {marqueeForm.heading || DEFAULT_LANDING_MARQUEE.heading}
                    </p>
                    <div
                      className="selvix-marquee-group relative overflow-hidden py-1"
                      style={{
                        maskImage:
                          'linear-gradient(to right, transparent, black 8%, black 92%, transparent)',
                        WebkitMaskImage:
                          'linear-gradient(to right, transparent, black 8%, black 92%, transparent)',
                      }}
                    >
                      <div className="selvix-marquee-track items-center gap-10 px-4">
                        {(() => {
                          const visible = marqueeForm.brands.filter((b) => b.isActive !== false);
                          const base = visible.length > 0 ? visible : marqueeForm.brands;
                          const half: typeof base = [];
                          while (half.length < Math.max(base.length, 8) && base.length > 0) {
                            half.push(...base);
                          }
                          return [...half, ...half].map((b, i) => (
                            <div
                              key={`${b.id}-${i}`}
                              className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 shrink-0"
                            >
                              <BrandMarkSvg
                                key={`${b.id}-${b.logoUrl || b.glyph}`}
                                id={b.glyph || b.id}
                                name={b.name}
                                logoUrl={b.logoUrl}
                                size={20}
                              />
                              <span className="font-display text-sm font-bold whitespace-nowrap">
                                {b.name || 'Partner'}
                              </span>
                            </div>
                          ));
                        })()}
                      </div>
                    </div>
                  </div>

                  {/* Form */}
                  <form
                    onSubmit={handleSaveMarquee}
                    className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 sm:p-6 space-y-5"
                  >
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Section Heading Text (shown above the scrolling logos)
                      </label>
                      <input
                        type="text"
                        value={marqueeForm.heading}
                        disabled={!canEditCatalog}
                        onChange={(e) =>
                          setMarqueeForm((p) => ({ ...p, heading: e.target.value }))
                        }
                        placeholder="Trusted across leading stacks & payment networks worldwide"
                        className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Companies &amp; Logos ({marqueeForm.brands.length})
                        </span>
                        {canEditCatalog && (
                          <button
                            type="button"
                            onClick={handleAddMarqueeCompany}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Company</span>
                          </button>
                        )}
                      </div>

                      <div className="grid md:grid-cols-2 gap-3">
                        {marqueeForm.brands.map((brand, idx) => (
                          <div
                            key={brand.id || idx}
                            className={`rounded-xl border p-3.5 space-y-3 transition-colors ${
                              brand.isActive !== false
                                ? 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16]'
                                : 'border-slate-200/60 dark:border-white/5 bg-slate-100/70 dark:bg-white/[0.02] opacity-75'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] flex items-center justify-center shrink-0 overflow-hidden">
                                  <BrandMarkSvg
                                    key={`${brand.id}-${brand.logoUrl || brand.glyph}`}
                                    id={brand.glyph || brand.id}
                                    name={brand.name}
                                    logoUrl={brand.logoUrl}
                                    size={22}
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                    #{idx + 1} · {brand.name || 'Partner'}
                                  </div>
                                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                    {brand.logoUrl ? 'Custom uploaded/URL logo' : `Built-in icon: ${brand.glyph || brand.id}`}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {canEditCatalog && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => handleMoveMarqueeCompany(idx, -1)}
                                      className="px-1.5 py-1 rounded border border-slate-200 dark:border-white/15 text-[10px] font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-30 hover:bg-white dark:hover:bg-white/10"
                                      title="Move earlier"
                                    >
                                      ↑
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === marqueeForm.brands.length - 1}
                                      onClick={() => handleMoveMarqueeCompany(idx, 1)}
                                      className="px-1.5 py-1 rounded border border-slate-200 dark:border-white/15 text-[10px] font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-30 hover:bg-white dark:hover:bg-white/10"
                                      title="Move later"
                                    >
                                      ↓
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setMarqueeForm((p) => ({
                                          ...p,
                                          brands: p.brands.filter((_, i) => i !== idx),
                                        }))
                                      }
                                      className="p-1.5 rounded text-slate-400 hover:text-red-500"
                                      title="Delete company"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div className="space-y-1">
                                <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                  Company Name
                                </label>
                                <input
                                  type="text"
                                  value={brand.name}
                                  disabled={!canEditCatalog}
                                  onChange={(e) =>
                                    setMarqueeForm((p) => ({
                                      ...p,
                                      brands: p.brands.map((item, i) =>
                                        i === idx ? { ...item, name: e.target.value } : item
                                      ),
                                    }))
                                  }
                                  placeholder="e.g. Vodacom M-Pesa"
                                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                                />
                              </div>

                              <div className="space-y-1">
                                <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                  Fallback Icon Key
                                </label>
                                <input
                                  type="text"
                                  value={brand.glyph}
                                  disabled={!canEditCatalog}
                                  onChange={(e) =>
                                    setMarqueeForm((p) => ({
                                      ...p,
                                      brands: p.brands.map((item, i) =>
                                        i === idx ? { ...item, glyph: e.target.value } : item
                                      ),
                                    }))
                                  }
                                  placeholder="google, stripe, slack..."
                                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                                />
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={brand.logoUrl}
                                disabled={!canEditCatalog}
                                onChange={(e) =>
                                  setMarqueeForm((p) => ({
                                    ...p,
                                    brands: p.brands.map((item, i) =>
                                      i === idx ? { ...item, logoUrl: e.target.value } : item
                                    ),
                                  }))
                                }
                                placeholder="Custom logo URL or upload SVG/PNG/WEBP"
                                className="flex-1 min-w-[160px] px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                              />
                              {canEditCatalog && (
                                <div className="flex items-center gap-1.5">
                                  {brand.logoUrl && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setMarqueeForm((p) => ({
                                          ...p,
                                          brands: p.brands.map((item, i) =>
                                            i === idx ? { ...item, logoUrl: '' } : item
                                          ),
                                        }))
                                      }
                                      className="px-2 py-1 text-[10px] font-semibold text-red-500 hover:underline"
                                    >
                                      Clear
                                    </button>
                                  )}
                                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-[11px] font-semibold cursor-pointer">
                                    <Upload className="w-3 h-3" />
                                    <span>Upload Logo</span>
                                    <input
                                      type="file"
                                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                      className="sr-only"
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) handleMarqueeLogoUpload(idx, file);
                                        e.currentTarget.value = '';
                                      }}
                                    />
                                  </label>
                                </div>
                              )}
                            </div>

                            <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={brand.isActive !== false}
                                disabled={!canEditCatalog}
                                onChange={(e) =>
                                  setMarqueeForm((p) => ({
                                    ...p,
                                    brands: p.brands.map((item, i) =>
                                      i === idx ? { ...item, isActive: e.target.checked } : item
                                    ),
                                  }))
                                }
                                className="rounded border-slate-300 text-[#0B57D0]"
                              />
                              <span>Visible in Landing Page Marquee</span>
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>

                    {canEditCatalog && (
                      <div className="pt-4 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {marqueeForm.updatedAt
                            ? `Last saved ${new Date(marqueeForm.updatedAt).toLocaleString()}`
                            : 'Default seed active'}
                        </span>
                        <button
                          type="submit"
                          disabled={savingMarquee}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-60 transition-colors"
                        >
                          {savingMarquee ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>Save &amp; Publish Marquee</span>
                        </button>
                      </div>
                    )}
                  </form>
                </div>
              )}

              {/* Landing Page "For building and beyond" Stack Cards CMS */}
              {activeTab === 'stack' && (
                <div className="space-y-6">
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        For Building &amp; Beyond — Stack Cards &amp; Logos
                      </h2>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Add, upload custom logos, edit names/subtitles/badges, choose pastel waves, reorder, or hide any integration card live on the Landing Page.
                      </p>
                    </div>
                    {canEditCatalog && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleAddStackCard}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Integration Card</span>
                        </button>
                        <button
                          type="button"
                          disabled={restoringStack}
                          onClick={handleRestoreStack}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#060B16] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restore Defaults</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Live Frosted Preview */}
                  <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-gradient-to-br from-[#F4F7FF] via-[#EFF4FF] to-[#F5EEFF] dark:from-[#091124] dark:via-[#0D162B] dark:to-[#11142D] p-5 space-y-4">
                    <div className="text-center space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#0B57D0] dark:text-[#60A5FA]">
                        Live Grid Preview
                      </div>
                      <div className="font-display text-lg font-bold text-slate-900 dark:text-white">
                        {stackForm.heading || 'For building and beyond'}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {stackForm.subheading}
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {stackForm.items
                        .filter((item) => item.isActive !== false)
                        .map((item, idx) => (
                          <div
                            key={`${item.id}-${idx}`}
                            className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#0D1528] p-4 flex flex-col justify-between gap-3"
                          >
                            <div className="space-y-2">
                              <div className="h-8 flex items-center">
                                {item.logoUrl?.trim() ? (
                                  <img
                                    src={item.logoUrl}
                                    alt={item.name}
                                    className="h-7 w-auto max-w-[96px] object-contain"
                                  />
                                ) : (
                                  <BrandMarkSvg
                                    id={item.iconKey || item.id}
                                    name={item.name}
                                    size={24}
                                  />
                                )}
                              </div>
                              <div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white">
                                  {item.name}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {item.subtitle}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center justify-between">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  item.badgeTone === 'available'
                                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    item.badgeTone === 'available' ? 'bg-blue-600' : 'bg-emerald-500'
                                  }`}
                                />
                                {item.badgeText ||
                                  (item.badgeTone === 'available' ? 'Available' : 'Ready to Use')}
                              </span>
                              <span className="w-6 h-6 rounded-full border border-slate-200 dark:border-white/15 flex items-center justify-center text-xs">
                                →
                              </span>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>

                  {/* Stack Section Settings + Cards Editor */}
                  <form
                    onSubmit={handleSaveStack}
                    className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-6"
                  >
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          Section Heading
                        </label>
                        <input
                          type="text"
                          value={stackForm.heading}
                          disabled={!canEditCatalog}
                          onChange={(e) =>
                            setStackForm((p) => ({ ...p, heading: e.target.value }))
                          }
                          placeholder="For building and beyond"
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          Section Subheading
                        </label>
                        <input
                          type="text"
                          value={stackForm.subheading}
                          disabled={!canEditCatalog}
                          onChange={(e) =>
                            setStackForm((p) => ({ ...p, subheading: e.target.value }))
                          }
                          placeholder="Connect databases, payment rails, AI models..."
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          Footer Title
                        </label>
                        <input
                          type="text"
                          value={stackForm.footerTitle}
                          disabled={!canEditCatalog}
                          onChange={(e) =>
                            setStackForm((p) => ({ ...p, footerTitle: e.target.value }))
                          }
                          placeholder="Your entire app stack, connected"
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          Footer Subtitle
                        </label>
                        <input
                          type="text"
                          value={stackForm.footerSubtitle}
                          disabled={!canEditCatalog}
                          onChange={(e) =>
                            setStackForm((p) => ({ ...p, footerSubtitle: e.target.value }))
                          }
                          placeholder="Deploy to preview routes immediately..."
                          className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        />
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                      {stackForm.items.map((item, idx) => (
                        <div
                          key={`${item.id}-${idx}`}
                          className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#060B16] p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-9 h-9 rounded-lg border border-slate-200 dark:border-white/10 bg-white flex items-center justify-center shrink-0">
                                {item.logoUrl?.trim() ? (
                                  <img
                                    src={item.logoUrl}
                                    alt={item.name}
                                    className="h-6 w-6 object-contain"
                                  />
                                ) : (
                                  <BrandMarkSvg
                                    id={item.iconKey || item.id}
                                    name={item.name}
                                    size={22}
                                  />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  #{idx + 1} · {item.name || 'Integration'}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {item.logoUrl ? 'Custom image logo' : `Icon: ${item.iconKey}`}
                                </div>
                              </div>
                            </div>

                            {canEditCatalog && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveStackCard(idx, -1)}
                                  className="px-1.5 py-1 rounded border border-slate-200 dark:border-white/15 text-[10px] font-semibold disabled:opacity-30"
                                >
                                  ↑
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === stackForm.items.length - 1}
                                  onClick={() => handleMoveStackCard(idx, 1)}
                                  className="px-1.5 py-1 rounded border border-slate-200 dark:border-white/15 text-[10px] font-semibold disabled:opacity-30"
                                >
                                  ↓
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setStackForm((p) => ({
                                      ...p,
                                      items: p.items.filter((_, i) => i !== idx),
                                    }))
                                  }
                                  className="p-1.5 rounded text-slate-400 hover:text-red-500"
                                  title="Delete card"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <label className="text-[10px] font-semibold text-slate-500">Title</label>
                              <input
                                type="text"
                                value={item.name}
                                disabled={!canEditCatalog}
                                onChange={(e) =>
                                  setStackForm((p) => ({
                                    ...p,
                                    items: p.items.map((row, i) =>
                                      i === idx ? { ...row, name: e.target.value } : row
                                    ),
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-semibold text-slate-500">Subtitle</label>
                              <input
                                type="text"
                                value={item.subtitle}
                                disabled={!canEditCatalog}
                                onChange={(e) =>
                                  setStackForm((p) => ({
                                    ...p,
                                    items: p.items.map((row, i) =>
                                      i === idx ? { ...row, subtitle: e.target.value } : row
                                    ),
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-semibold text-slate-500">Badge Text</label>
                              <input
                                type="text"
                                value={item.badgeText}
                                disabled={!canEditCatalog}
                                onChange={(e) =>
                                  setStackForm((p) => ({
                                    ...p,
                                    items: p.items.map((row, i) =>
                                      i === idx ? { ...row, badgeText: e.target.value } : row
                                    ),
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-semibold text-slate-500">Badge Color</label>
                              <select
                                value={item.badgeTone}
                                disabled={!canEditCatalog}
                                onChange={(e) => {
                                  const tone: LandingStackBadgeTone =
                                    e.target.value === 'available' ? 'available' : 'ready';
                                  setStackForm((p) => ({
                                    ...p,
                                    items: p.items.map((row, i) =>
                                      i === idx
                                        ? {
                                            ...row,
                                            badgeTone: tone,
                                            badgeText:
                                              row.badgeText === 'Ready to Use' ||
                                              row.badgeText === 'Available'
                                                ? tone === 'available'
                                                  ? 'Available'
                                                  : 'Ready to Use'
                                                : row.badgeText,
                                          }
                                        : row
                                    ),
                                  }));
                                }}
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                              >
                                <option value="ready">Green (Ready to Use)</option>
                                <option value="available">Blue (Available)</option>
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-semibold text-slate-500">Built-in Icon</label>
                              <select
                                value={item.iconKey}
                                disabled={!canEditCatalog}
                                onChange={(e) =>
                                  setStackForm((p) => ({
                                    ...p,
                                    items: p.items.map((row, i) =>
                                      i === idx ? { ...row, iconKey: e.target.value } : row
                                    ),
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                              >
                                <option value="gemini">Gemini / Google G</option>
                                <option value="postgresql">PostgreSQL</option>
                                <option value="react">React &amp; Vite</option>
                                <option value="mpesa">M-Pesa</option>
                                <option value="stripe_wordmark">Stripe Wordmark</option>
                                <option value="stripe">Stripe Icon</option>
                                <option value="github">GitHub</option>
                                <option value="resend">Resend</option>
                                <option value="selvix_host">Selvix Host</option>
                                <option value="custom_ssl">Custom SSL</option>
                                <option value="supabase">Supabase</option>
                                <option value="openai">OpenAI</option>
                                <option value="paypal">PayPal</option>
                                <option value="azampay">AzamPay</option>
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-semibold text-slate-500">Wave Accent</label>
                              <select
                                value={item.accentTheme}
                                disabled={!canEditCatalog}
                                onChange={(e) =>
                                  setStackForm((p) => ({
                                    ...p,
                                    items: p.items.map((row, i) =>
                                      i === idx
                                        ? {
                                            ...row,
                                            accentTheme: e.target.value as LandingStackAccentTheme,
                                          }
                                        : row
                                    ),
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                              >
                                <option value="sky">Sky Blue</option>
                                <option value="violet">Violet</option>
                                <option value="indigo">Indigo</option>
                                <option value="mint">Mint</option>
                                <option value="lavender">Lavender</option>
                                <option value="azure">Azure</option>
                                <option value="rose">Rose</option>
                                <option value="cyan">Cyan</option>
                                <option value="cobalt">Cobalt</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <label className="text-[10px] font-semibold text-slate-500">Click Action</label>
                              <select
                                value={item.targetAction || 'capabilities'}
                                disabled={!canEditCatalog}
                                onChange={(e) =>
                                  setStackForm((p) => ({
                                    ...p,
                                    items: p.items.map((row, i) =>
                                      i === idx ? { ...row, targetAction: e.target.value } : row
                                    ),
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                              >
                                <option value="capabilities">Capabilities Page</option>
                                <option value="hosting">Native Hosting Page</option>
                                <option value="architecture">Architecture Page</option>
                                <option value="connectors">Connectors Page</option>
                                <option value="payments">Payments Solution</option>
                                <option value="security">Security Page</option>
                                <option value="pricing">Pricing Page</option>
                                <option value="signup">Open Sign Up</option>
                              </select>
                            </div>
                            <div className="flex items-end pb-1">
                              <label className="inline-flex items-center gap-2 text-[11px] font-medium cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={item.isActive !== false}
                                  disabled={!canEditCatalog}
                                  onChange={(e) =>
                                    setStackForm((p) => ({
                                      ...p,
                                      items: p.items.map((row, i) =>
                                        i === idx ? { ...row, isActive: e.target.checked } : row
                                      ),
                                    }))
                                  }
                                  className="rounded border-slate-300 text-[#0B57D0]"
                                />
                                <span>Visible on Landing Page</span>
                              </label>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={item.logoUrl}
                              disabled={!canEditCatalog}
                              onChange={(e) =>
                                setStackForm((p) => ({
                                  ...p,
                                  items: p.items.map((row, i) =>
                                    i === idx ? { ...row, logoUrl: e.target.value } : row
                                  ),
                                }))
                              }
                              placeholder="Custom image URL or upload PNG/JPG/WEBP/SVG"
                              className="flex-1 min-w-[160px] px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
                            />
                            {canEditCatalog && (
                              <div className="flex items-center gap-1.5">
                                {item.logoUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStackForm((p) => ({
                                        ...p,
                                        items: p.items.map((row, i) =>
                                          i === idx ? { ...row, logoUrl: '' } : row
                                        ),
                                      }))
                                    }
                                    className="px-2 py-1 text-[10px] font-semibold text-red-500 hover:underline"
                                  >
                                    Clear
                                  </button>
                                )}
                                <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-[11px] font-semibold cursor-pointer">
                                  <Upload className="w-3 h-3" />
                                  <span>Upload Logo</span>
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                    className="sr-only"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) handleStackLogoUpload(idx, file);
                                      e.currentTarget.value = '';
                                    }}
                                  />
                                </label>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {canEditCatalog && (
                      <div className="pt-4 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {stackForm.updatedAt
                            ? `Last saved ${new Date(stackForm.updatedAt).toLocaleString()}`
                            : 'Default stack seed active'}
                        </span>
                        <button
                          type="submit"
                          disabled={savingStack}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-60 transition-colors"
                        >
                          {savingStack ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>Save &amp; Publish Stack Cards</span>
                        </button>
                      </div>
                    )}
                  </form>
                </div>
              )}

              {/* Full-Screen Stack Studio: All Stacks & Target Database Custom Logos */}
              {activeTab === 'stack-logos' && (
                <AdminStackLogosPanel
                  token={token}
                  canEdit={canEditCatalog}
                  onNotify={notify}
                  onSaved={onCatalogUpdated}
                />
              )}

              {/* 15B. IN-APP NOTIFICATIONS & RINGTONE SOUND CONTROL */}
              {activeTab === 'in-app-notifications' && (
                <AdminInAppNotificationsPanel
                  token={token}
                  canEdit={canEditCatalog}
                  onNotify={notify}
                />
              )}

              {/* 16. EMAIL NOTIFICATIONS & SOCIAL MEDIA BRANDING TAB */}
              {activeTab === 'notifications' && (
                <div className="max-w-7xl space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                        Email Notifications &amp; Social Media Branding
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Tuma email notification kwa watumiaji wote au mmoja mmoja ukiwa umeambatanisha picha, na dhibiti link za Social Media zinazoonekana kwenye email zote za Selvix AI Builder.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {emailDeliveryStatus.configured ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {emailDeliveryStatus.provider.toUpperCase()} Active ({emailDeliveryStatus.fromAddress})
                          </span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveTab('api-vault')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/20"
                        >
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>Weka SMTP / Resend API Key kwanza</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    {/* Left Column: Manual Notification Composer */}
                    <form
                      onSubmit={handleSendManualNotificationEmail}
                      className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-5"
                    >
                      <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-white/10">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                            <Send className="w-4 h-4" />
                          </div>
                          <div>
                            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                              Send Manual Notification Email
                            </h2>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Chagua kutuma kwa watumiaji wote au mmoja mmoja, ambatanisha picha, kisha tuma.
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Recipient Mode Selector */}
                      <div className="space-y-3">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                          Wapokeaji (Recipients)
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              setEmailComposeForm((p) => ({ ...p, recipientMode: 'all' }))
                            }
                            className={`px-3.5 py-2.5 rounded-xl border text-left transition-colors ${
                              emailComposeForm.recipientMode === 'all'
                                ? 'border-[#0B57D0] bg-blue-50 dark:bg-[#0B57D0]/15 text-slate-900 dark:text-white'
                                : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                            }`}
                          >
                            <div className="text-xs font-bold">
                              Watumiaji Wote ({emailUsersPool.filter((u) => u.status !== 'suspended').length})
                            </div>
                            <div className="text-[11px] opacity-75">
                              Tuma email moja kwa akaunti zote zilizo hai
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setEmailComposeForm((p) => ({ ...p, recipientMode: 'selected' }))
                            }
                            className={`px-3.5 py-2.5 rounded-xl border text-left transition-colors ${
                              emailComposeForm.recipientMode === 'selected'
                                ? 'border-[#0B57D0] bg-blue-50 dark:bg-[#0B57D0]/15 text-slate-900 dark:text-white'
                                : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                            }`}
                          >
                            <div className="text-xs font-bold">
                              Chagua Mmoja Mmoja ({emailComposeForm.selectedEmails.length} waliochaguliwa)
                            </div>
                            <div className="text-[11px] opacity-75">
                              Chagua watumiaji maalum au weka email binafsi
                            </div>
                          </button>
                        </div>

                        {emailComposeForm.recipientMode === 'selected' && (
                          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-3.5 space-y-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="relative flex-1 min-w-[180px]">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                  type="text"
                                  value={emailRecipientSearch}
                                  onChange={(e) => setEmailRecipientSearch(e.target.value)}
                                  placeholder="Tafuta jina au email ya mtumiaji..."
                                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] text-xs"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const q = emailRecipientSearch.trim().toLowerCase();
                                  const matched = emailUsersPool
                                    .filter(
                                      (u) =>
                                        !q ||
                                        u.email.toLowerCase().includes(q) ||
                                        u.fullName.toLowerCase().includes(q)
                                    )
                                    .map((u) => u.email.toLowerCase());
                                  setEmailComposeForm((p) => ({
                                    ...p,
                                    selectedEmails: Array.from(new Set([...p.selectedEmails, ...matched])),
                                  }));
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-white/[0.05]"
                              >
                                Select Filtered
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setEmailComposeForm((p) => ({ ...p, selectedEmails: [] }))
                                }
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-red-500 hover:underline"
                              >
                                Clear
                              </button>
                            </div>

                            {/* User Checkboxes List */}
                            <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                              {emailUsersPool
                                .filter((u) => {
                                  const q = emailRecipientSearch.trim().toLowerCase();
                                  if (!q) return true;
                                  return (
                                    u.email.toLowerCase().includes(q) ||
                                    u.fullName.toLowerCase().includes(q)
                                  );
                                })
                                .map((u) => {
                                  const clean = u.email.toLowerCase();
                                  const checked = emailComposeForm.selectedEmails.includes(clean);
                                  return (
                                    <label
                                      key={u.uid}
                                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg cursor-pointer text-xs ${
                                        checked
                                          ? 'bg-blue-500/10 text-slate-900 dark:text-white'
                                          : 'hover:bg-white dark:hover:bg-white/[0.04] text-slate-700 dark:text-slate-300'
                                      }`}
                                    >
                                      <span className="flex items-center gap-2 min-w-0">
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() => handleToggleRecipientEmail(clean)}
                                          className="rounded border-slate-300 text-[#0B57D0]"
                                        />
                                        <span className="font-medium truncate">{u.fullName}</span>
                                        <span className="text-[11px] text-slate-400 truncate">
                                          ({u.email})
                                        </span>
                                      </span>
                                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-white/10 font-mono shrink-0">
                                        {u.planTier}
                                      </span>
                                    </label>
                                  );
                                })}
                              {emailUsersPool.length === 0 && (
                                <p className="text-[11px] text-slate-400 py-2 text-center">
                                  Hakuna watumiaji bado. Weka email hapo chini kutuma moja kwa moja.
                                </p>
                              )}
                            </div>

                            {/* Custom Manual Email Entry */}
                            <div className="flex items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
                              <input
                                type="email"
                                value={emailComposeForm.customEmailInput}
                                onChange={(e) =>
                                  setEmailComposeForm((p) => ({
                                    ...p,
                                    customEmailInput: e.target.value,
                                  }))
                                }
                                placeholder="Au andika email mpya (mf. mteja@gmail.com)"
                                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] text-xs"
                              />
                              <button
                                type="button"
                                onClick={handleAddCustomRecipientEmail}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Ongeza</span>
                              </button>
                            </div>

                            {emailComposeForm.selectedEmails.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {emailComposeForm.selectedEmails.map((mail) => (
                                  <span
                                    key={mail}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-700 dark:text-blue-300 text-[11px] font-medium"
                                  >
                                    <span>{mail}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleRecipientEmail(mail)}
                                      className="hover:text-red-500 font-bold"
                                      aria-label={`Remove ${mail}`}
                                    >
                                      ×
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Subject & Heading */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            Email Subject *
                          </label>
                          <input
                            type="text"
                            required
                            value={emailComposeForm.subject}
                            onChange={(e) =>
                              setEmailComposeForm((p) => ({ ...p, subject: e.target.value }))
                            }
                            placeholder="Mf: Toleo Jipya la Selvix AI Builder"
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#070B14] text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            Email Heading (Ndani ya Email)
                          </label>
                          <input
                            type="text"
                            value={emailComposeForm.heading}
                            onChange={(e) =>
                              setEmailComposeForm((p) => ({ ...p, heading: e.target.value }))
                            }
                            placeholder="Itatumia Subject kama ikiachwa wazi"
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#070B14] text-xs"
                          />
                        </div>
                      </div>

                      {/* Message Body */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Ujumbe wa Email *
                          </label>
                          <span className="text-[10px] font-mono text-slate-400">
                            Tumia {'{name}'} kuita jina la mpokeaji
                          </span>
                        </div>
                        <textarea
                          rows={5}
                          required
                          value={emailComposeForm.messageBody}
                          onChange={(e) =>
                            setEmailComposeForm((p) => ({ ...p, messageBody: e.target.value }))
                          }
                          placeholder={'Habari {name},\n\nTumeongeza uwezo mpya kwenye Selvix AI Builder...'}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#070B14] text-xs leading-relaxed"
                        />
                      </div>

                      {/* Image Attachment (Upload + URL) */}
                      <div className="space-y-2 rounded-xl border border-dashed border-slate-300 dark:border-white/15 p-3.5 bg-slate-50/50 dark:bg-white/[0.02]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <ImageIcon className="w-4 h-4 text-blue-500" />
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              Ambatanisha Picha (Optional Banner Image)
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            {emailComposeForm.imageUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEmailComposeForm((p) => ({ ...p, imageUrl: '' }))
                                }
                                className="text-[11px] font-semibold text-red-500 hover:underline"
                              >
                                Ondoa Picha
                              </button>
                            )}
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-[11px] font-semibold cursor-pointer">
                              {uploadingEmailImg ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Upload className="w-3.5 h-3.5" />
                              )}
                              <span>{uploadingEmailImg ? 'Inapakia...' : 'Pakia Picha'}</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/gif"
                                className="sr-only"
                                disabled={uploadingEmailImg}
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void handleUploadEmailBannerImage(f);
                                  e.currentTarget.value = '';
                                }}
                              />
                            </label>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={emailComposeForm.imageUrl}
                          onChange={(e) =>
                            setEmailComposeForm((p) => ({ ...p, imageUrl: e.target.value }))
                          }
                          placeholder="Au weka HTTPS image URL moja kwa moja"
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] text-[11px]"
                        />
                      </div>

                      {/* Optional CTA Button */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            CTA Button Label (Optional)
                          </label>
                          <input
                            type="text"
                            value={emailComposeForm.ctaLabel}
                            onChange={(e) =>
                              setEmailComposeForm((p) => ({ ...p, ctaLabel: e.target.value }))
                            }
                            placeholder="Mf: Fungua Studio Sasa"
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#070B14] text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            CTA Link URL (Optional)
                          </label>
                          <input
                            type="url"
                            value={emailComposeForm.ctaUrl}
                            onChange={(e) =>
                              setEmailComposeForm((p) => ({ ...p, ctaUrl: e.target.value }))
                            }
                            placeholder={`https://${activeStudioDomain}`}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#070B14] text-xs"
                          />
                        </div>
                      </div>

                      <div className="pt-2 flex items-center justify-end">
                        <button
                          type="submit"
                          disabled={sendingManualEmail || !canEditCatalog}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-60 transition-colors"
                        >
                          {sendingManualEmail ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Send className="w-4 h-4" />
                          )}
                          <span>
                            {sendingManualEmail
                              ? 'Inatuma Email...'
                              : emailComposeForm.recipientMode === 'all'
                              ? 'Tuma kwa Watumiaji Wote'
                              : `Tuma kwa Wapokeaji (${emailComposeForm.selectedEmails.length})`}
                          </span>
                        </button>
                      </div>
                    </form>

                    {/* Right Column: Live Branded Email Preview */}
                    <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-white/10 bg-[#0B0B0A] text-white overflow-hidden shadow-lg">
                      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between bg-[#141311]">
                        <div className="flex items-center gap-2.5">
                          <img
                            src="/favicon-96x96.png"
                            alt="Selvix AI Builder"
                            className="w-7 h-7 rounded-full border border-white/15 bg-slate-900"
                          />
                          <div>
                            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                              <span>Selvix AI Builder</span>
                              {emailBrandingForm.verifiedBadgeEnabled && (
                                <BadgeCheck className="w-4 h-4 text-[#3B82F6] fill-[#3B82F6]/20" />
                              )}
                            </div>
                            <div className="text-[10px] text-stone-400">
                              to{' '}
                              {emailComposeForm.recipientMode === 'all'
                                ? 'all registered builders'
                                : emailComposeForm.selectedEmails[0] || 'recipient@selvixtech.online'}
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] font-mono uppercase tracking-wider text-stone-400">
                          Live Preview
                        </span>
                      </div>

                      <div className="p-4">
                        <div className="rounded-xl border border-[#2C2A27] bg-[#141311] overflow-hidden">
                          {/* Brand Header inside Email */}
                          <div className="px-5 pt-5 pb-3 flex items-center gap-2">
                            <img
                              src="/favicon-96x96.png"
                              alt="Selvix"
                              className="w-6 h-6 rounded-md"
                            />
                            <span className="font-bold text-sm text-white">Selvix AI Builder</span>
                            {emailBrandingForm.verifiedBadgeEnabled && (
                              <BadgeCheck className="w-4 h-4 text-[#3B82F6]" />
                            )}
                          </div>

                          {/* Optional Attached Image */}
                          {emailComposeForm.imageUrl && (
                            <div className="px-5 pb-3">
                              <img
                                src={emailComposeForm.imageUrl}
                                alt="Email attachment preview"
                                className="w-full max-h-48 object-cover rounded-lg border border-white/10"
                              />
                            </div>
                          )}

                          {/* Email Content */}
                          <div className="px-5 pb-5 space-y-3 text-xs text-stone-200 leading-relaxed">
                            <h3 className="text-lg font-extrabold text-white leading-snug">
                              {emailComposeForm.heading.trim() ||
                                emailComposeForm.subject.trim() ||
                                'Taarifa Mpya Kutoka Selvix AI Builder'}
                            </h3>
                            <p className="whitespace-pre-wrap text-stone-300">
                              {(
                                emailComposeForm.messageBody.trim() ||
                                'Habari {name},\n\nUjumbe wako wa taarifa utaonekana hapa ukiwa na muonekano rasmi wa Selvix AI Builder.'
                              ).replace(/\{name\}/gi, 'Salehe')}
                            </p>
                            {emailComposeForm.ctaLabel && emailComposeForm.ctaUrl && (
                              <div className="pt-1">
                                <span className="inline-block px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-bold">
                                  {emailComposeForm.ctaLabel} →
                                </span>
                              </div>
                            )}
                            <div className="pt-3 text-stone-300">
                              Best,
                              <br />
                              <strong className="text-white">Team Selvix AI Builder</strong>
                            </div>
                          </div>

                          {/* Branded Footer + Socials + Big Wordmark */}
                          <div className="border-t border-[#262522] bg-[#100F0E] px-5 pt-4 text-center space-y-3">
                            <p className="text-[10px] text-stone-400 leading-relaxed">
                              We sent this email because you have a{' '}
                              <span className="text-stone-200">Selvix AI Builder</span> account.{' '}
                              {emailBrandingForm.footerTagline}
                            </p>
                            <div className="flex items-center justify-center gap-4 text-[11px] text-stone-300 underline">
                              <span>Terms</span>
                              <span>Privacy</span>
                              <span>Unsubscribe</span>
                            </div>

                            {/* Active Social Links Badges */}
                            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                              {(
                                [
                                  ['X', emailBrandingForm.socialLinks.x],
                                  ['IG', emailBrandingForm.socialLinks.instagram],
                                  ['FB', emailBrandingForm.socialLinks.facebook],
                                  ['YT', emailBrandingForm.socialLinks.youtube],
                                  ['IN', emailBrandingForm.socialLinks.linkedin],
                                  ['TT', emailBrandingForm.socialLinks.tiktok],
                                  ['WEB', emailBrandingForm.socialLinks.website],
                                ] as const
                              )
                                .filter(([, url]) => Boolean(url && url.trim()))
                                .map(([lbl]) => (
                                  <span
                                    key={lbl}
                                    className="w-7 h-7 rounded-md bg-white text-[#141311] text-[10px] font-black inline-flex items-center justify-center"
                                  >
                                    {lbl}
                                  </span>
                                ))}
                            </div>

                            <div className="text-[10px] text-stone-400 leading-relaxed">
                              <strong className="text-stone-200">
                                {emailBrandingForm.companyName}
                              </strong>
                              <br />
                              {emailBrandingForm.companyAddress}
                            </div>

                            <div className="overflow-hidden max-h-12 pt-1 select-none">
                              <div className="font-black text-[58px] leading-[0.76] tracking-tighter text-white">
                                Selvix
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Social Media Links & Footer Branding Form */}
                  <form
                    onSubmit={handleSaveEmailBranding}
                    className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-white/10">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center">
                          <Share2 className="w-4 h-4" />
                        </div>
                        <div>
                          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                            Social Media Pages &amp; Selvix Email Footer Settings
                          </h2>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Ukiongeza au kubadilisha link hapa, zitajiongeza zenyewe kwenye email zote za usajili, mialiko, OTP, na matangazo.
                          </p>
                        </div>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={emailBrandingForm.verifiedBadgeEnabled}
                          onChange={(e) =>
                            setEmailBrandingForm((p) => ({
                              ...p,
                              verifiedBadgeEnabled: e.target.checked,
                            }))
                          }
                          className="rounded border-slate-300 text-[#0B57D0]"
                        />
                        <span>Onesha Verified Tick (✓) kwenye Email</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          X (Twitter) Page URL
                        </label>
                        <input
                          type="text"
                          value={emailBrandingForm.socialLinks.x}
                          onChange={(e) =>
                            setEmailBrandingForm((p) => ({
                              ...p,
                              socialLinks: { ...p.socialLinks, x: e.target.value },
                            }))
                          }
                          placeholder="https://x.com/selvixtech"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#070B14] text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Instagram Page URL
                        </label>
                        <input
                          type="text"
                          value={emailBrandingForm.socialLinks.instagram}
                          onChange={(e) =>
                            setEmailBrandingForm((p) => ({
                              ...p,
                              socialLinks: { ...p.socialLinks, instagram: e.target.value },
                            }))
                          }
                          placeholder="https://instagram.com/selvixtech"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#070B14] text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Facebook Page URL
                        </label>
                        <input
                          type="text"
                          value={emailBrandingForm.socialLinks.facebook}
                          onChange={(e) =>
                            setEmailBrandingForm((p) => ({
                              ...p,
                              socialLinks: { ...p.socialLinks, facebook: e.target.value },
                            }))
                          }
                          placeholder="https://facebook.com/selvixtech"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#070B14] text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          YouTube Channel URL
                        </label>
                        <input
                          type="text"
                          value={emailBrandingForm.socialLinks.youtube}
                          onChange={(e) =>
                            setEmailBrandingForm((p) => ({
                              ...p,
                              socialLinks: { ...p.socialLinks, youtube: e.target.value },
                            }))
                          }
                          placeholder="https://youtube.com/@selvixtech"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#070B14] text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          LinkedIn Page URL
                        </label>
                        <input
                          type="text"
                          value={emailBrandingForm.socialLinks.linkedin}
                          onChange={(e) =>
                            setEmailBrandingForm((p) => ({
                              ...p,
                              socialLinks: { ...p.socialLinks, linkedin: e.target.value },
                            }))
                          }
                          placeholder="https://linkedin.com/company/selvix"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#070B14] text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          TikTok Page URL
                        </label>
                        <input
                          type="text"
                          value={emailBrandingForm.socialLinks.tiktok}
                          onChange={(e) =>
                            setEmailBrandingForm((p) => ({
                              ...p,
                              socialLinks: { ...p.socialLinks, tiktok: e.target.value },
                            }))
                          }
                          placeholder="https://tiktok.com/@selvixtech"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#070B14] text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Official Website URL
                        </label>
                        <input
                          type="text"
                          value={emailBrandingForm.socialLinks.website}
                          onChange={(e) =>
                            setEmailBrandingForm((p) => ({
                              ...p,
                              socialLinks: { ...p.socialLinks, website: e.target.value },
                            }))
                          }
                          placeholder="https://builder.selvixtech.online"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#070B14] text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Company Name (Email Footer)
                        </label>
                        <input
                          type="text"
                          value={emailBrandingForm.companyName}
                          onChange={(e) =>
                            setEmailBrandingForm((p) => ({ ...p, companyName: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#070B14] text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Company Location / Address
                        </label>
                        <input
                          type="text"
                          value={emailBrandingForm.companyAddress}
                          onChange={(e) =>
                            setEmailBrandingForm((p) => ({ ...p, companyAddress: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#070B14] text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Footer Disclaimer Text
                      </label>
                      <input
                        type="text"
                        value={emailBrandingForm.footerTagline}
                        onChange={(e) =>
                          setEmailBrandingForm((p) => ({ ...p, footerTagline: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#070B14] text-xs"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {emailBrandingForm.updatedAt
                          ? `Mwisho kuhifadhiwa: ${new Date(emailBrandingForm.updatedAt).toLocaleString()} (${emailBrandingForm.updatedBy || 'Admin'})`
                          : 'Mipangilio ya mwanzo iko tayari'}
                      </span>
                      <button
                        type="submit"
                        disabled={savingEmailBranding || !canEditCatalog}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-60"
                      >
                        {savingEmailBranding ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>Hifadhi Social Media &amp; Footer Branding</span>
                      </button>
                    </div>
                  </form>

                  {/* Sent Manual Email History */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Historia ya Email Zilizotumwa ({emailCampaigns.length})
                      </h2>
                    </div>
                    {emailCampaigns.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                        Bado hujatuma email notification manual kupitia Admin Panel.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400">
                              <th className="py-2 pr-4 font-semibold">Subject</th>
                              <th className="py-2 pr-4 font-semibold">Mode</th>
                              <th className="py-2 pr-4 font-semibold">Sent / Total</th>
                              <th className="py-2 pr-4 font-semibold">Image</th>
                              <th className="py-2 font-semibold">Date</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                            {emailCampaigns.map((cmp) => (
                              <tr key={cmp.id}>
                                <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-white">
                                  {cmp.subject}
                                </td>
                                <td className="py-2.5 pr-4">
                                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-[11px] font-medium">
                                    {cmp.recipientMode === 'all' ? 'All Users' : 'Selected'}
                                  </span>
                                </td>
                                <td className="py-2.5 pr-4 font-mono">
                                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                    {cmp.sentCount}
                                  </span>{' '}
                                  / {cmp.totalRecipients}
                                  {cmp.failedCount > 0 && (
                                    <span className="text-red-500 ml-1">({cmp.failedCount} failed)</span>
                                  )}
                                </td>
                                <td className="py-2.5 pr-4">
                                  {cmp.imageUrl ? 'Yes' : 'No'}
                                </td>
                                <td className="py-2.5 text-slate-500 dark:text-slate-400">
                                  {new Date(cmp.createdAt).toLocaleString()}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* In-app Delete User(s) Confirmation Modal */}
      {deleteUsersModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-red-500/15 text-red-600 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Confirm User Deletion
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  You are about to permanently delete <strong>{deleteUsersModal.label}</strong> and their owned projects/deployments. Completed payment ledger records are preserved for accounting.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingUsers}
                onClick={() => setDeleteUsersModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingUsers}
                onClick={handleConfirmDeleteUsers}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white text-xs font-semibold"
              >
                {deletingUsers && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Permanently</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment Transaction Details Modal */}
      {selectedTxDetail && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Payment Record Details
              </h3>
              <button
                type="button"
                onClick={() => setSelectedTxDetail(null)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold"
              >
                Close
              </button>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-slate-400">Transaction ID</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-white break-all">
                  {selectedTxDetail.reference}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">PalmPesa Order ID</dt>
                <dd className="font-mono font-semibold text-slate-900 dark:text-white break-all">
                  {selectedTxDetail.externalOrderId || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Customer</dt>
                <dd className="font-semibold text-slate-900 dark:text-white">
                  {selectedTxDetail.customerName || '—'} ({selectedTxDetail.userEmail})
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Phone</dt>
                <dd className="font-mono">{selectedTxDetail.phoneNumber || '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Amount</dt>
                <dd className="font-mono font-bold">
                  {selectedTxDetail.currency} {selectedTxDetail.amount.toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Status</dt>
                <dd className="uppercase font-semibold">
                  {selectedTxDetail.providerStatus || selectedTxDetail.status}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Provider / Channel</dt>
                <dd className="capitalize">
                  {selectedTxDetail.provider} {selectedTxDetail.providerChannel ? `(${selectedTxDetail.providerChannel})` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Provider Reference</dt>
                <dd className="font-mono">{selectedTxDetail.providerReference || '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Created At</dt>
                <dd>{new Date(selectedTxDetail.createdAt).toLocaleString()}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Fulfilled At</dt>
                <dd>
                  {selectedTxDetail.fulfilledAt
                    ? new Date(selectedTxDetail.fulfilledAt).toLocaleString()
                    : 'Not fulfilled'}
                </dd>
              </div>
              {selectedTxDetail.failureReason && (
                <div className="sm:col-span-2">
                  <dt className="text-red-500">Failure Reason</dt>
                  <dd className="text-red-600 dark:text-red-400">{selectedTxDetail.failureReason}</dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
};
