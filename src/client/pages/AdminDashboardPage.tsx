import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Ban,
  BarChart3,
  Check,
  CheckCircle2,
  Coins,
  Cpu,
  CreditCard,
  Eye,
  Gift,
  Globe,
  Image as ImageIcon,
  KeyRound,
  LayoutTemplate,
  Loader2,
  LogOut,
  Minus,
  Plug,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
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
  AdminSessionInfo,
  AdminUserRecord,
  AnalyticsDateRange,
  AuditLogEntry,
  IntegrationConfigSummary,
  PaymentTransactionDTO,
  PlanConfigDTO,
  PlatformRole,
  PlatformTemplateSummary,
  ReferralRecordDTO,
  ReferralSettingsDTO,
  WatermarkOverride,
} from '../../shared/types/models.ts';
import { BrandLogo } from '../components/BrandLogo.tsx';
import {
  changeAdminPassword,
  createAdminUser,
  disableTwoFactor,
  fetchAdminAIConfig,
  fetchAdminAnalytics,
  fetchAdminAuditLogs,
  fetchAdminDeployments,
  fetchAdminIntegrations,
  fetchAdminMe,
  fetchAdminOverview,
  fetchAdminPlans,
  fetchAdminReferrals,
  fetchAdminTemplates,
  fetchAdminTransactions,
  fetchAdminUsers,
  logoutAdmin,
  moderateAdminDeployment,
  setupTwoFactor,
  testAdminAIConfig,
  updateAdminAIConfig,
  updateAdminIntegrations,
  updateAdminPlan,
  updateAdminReferralSettings,
  updateAdminReferralStatus,
  updateAdminTemplate,
  updateAdminTransactionStatus,
  updateAdminUserCredits,
  updateAdminUserRole,
  updateAdminUserStatus,
  updateAdminUserWatermark,
  verifyTwoFactor,
} from '../services/adminApi.ts';

type AdminTab =
  | 'overview'
  | 'analytics'
  | 'users'
  | 'deployments'
  | 'referrals'
  | 'templates'
  | 'plans'
  | 'ai'
  | 'integrations'
  | 'security';

interface AdminDashboardPageProps {
  token: string;
  initialUser: AdminSessionInfo;
  onUnauthorized: () => void;
  onBackToApp: () => void;
  onCatalogUpdated: () => void;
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

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  token,
  initialUser,
  onUnauthorized,
  onBackToApp,
  onCatalogUpdated,
}) => {
  const [adminUser, setAdminUser] = useState<AdminSessionInfo>(initialUser);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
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

  // Plans state
  const [plansList, setPlansList] = useState<PlanConfigDTO[]>([]);
  const [savingPlanId, setSavingPlanId] = useState<string | null>(null);
  const [newFeatureByPlan, setNewFeatureByPlan] = useState<Record<string, string>>({});

  // AI Config state
  const [aiConfig, setAiConfig] = useState<AIConfigSummary | null>(null);
  const [aiForm, setAiForm] = useState({
    activeModel: 'gemini-4-hydrogen',
    fallbackModel: 'gemini-3.5-flash',
    freeTierModel: 'gemini-2.5-flash',
    proTierModel: 'gemini-2.5-pro',
    architectModel: 'gemini-2.5-flash',
    coderModel: 'gemini-4-hydrogen',
    debuggerModel: 'gemini-2.5-flash',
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

  // Deployments & Subdomains Monitor state
  const [deploymentsList, setDeploymentsList] = useState<AdminDeploymentRecord[]>([]);
  const [inspectingSlug, setInspectingSlug] = useState<string | null>(null);

  // Payment Gateways, Hidden Deploy Engines & Transactions state
  const [integrations, setIntegrations] = useState<IntegrationConfigSummary | null>(null);
  const [intForm, setIntForm] = useState({
    azampayEnabled: true,
    azampayKey: '',
    selcomEnabled: false,
    selcomKey: '',
    flutterwaveEnabled: false,
    flutterwaveKey: '',
    stripeEnabled: true,
    stripeKey: '',
    paypalEnabled: false,
    paypalKey: '',
    whatsappMerchantPhone: '+255700000000',
    vercelEnabled: false,
    vercelToken: '',
    netlifyEnabled: false,
    netlifyToken: '',
    githubOauthSecret: '',
    supabaseOauthSecret: '',
  });
  const [savingIntegrations, setSavingIntegrations] = useState(false);
  const [transactionsList, setTransactionsList] = useState<PaymentTransactionDTO[]>([]);

  // Security & Audit Logs state
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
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

      const [ov, usr, tpls, plns, aiCfg, logs, admAnalytics, refData, deps, intCfg, txs] =
        await Promise.all([
          fetchAdminOverview(token),
          fetchAdminUsers(token),
          fetchAdminTemplates(token),
          fetchAdminPlans(token),
          fetchAdminAIConfig(token),
          fetchAdminAuditLogs(token),
          fetchAdminAnalytics(token, analyticsRange),
          fetchAdminReferrals(token),
          fetchAdminDeployments(token).catch(() => [] as AdminDeploymentRecord[]),
          fetchAdminIntegrations(token).catch(() => null),
          fetchAdminTransactions(token).catch(() => [] as PaymentTransactionDTO[]),
        ]);

      setOverview(ov);
      setUsersList(usr);
      setTemplatesList(tpls);
      setPlansList(plns);
      setAiConfig(aiCfg);
      setAiForm({
        activeModel: aiCfg.activeModel,
        fallbackModel: aiCfg.fallbackModel,
        freeTierModel: aiCfg.freeTierModel || 'gemini-2.5-flash',
        proTierModel: aiCfg.proTierModel || 'gemini-2.5-pro',
        architectModel: aiCfg.architectModel || 'gemini-2.5-flash',
        coderModel: aiCfg.coderModel || 'gemini-4-hydrogen',
        debuggerModel: aiCfg.debuggerModel || 'gemini-2.5-flash',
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
      setAuditLogs(logs);
      setAdminAnalytics(admAnalytics);
      setReferralSettings(refData.settings);
      setReferralsList(refData.referrals);
      setDeploymentsList(deps);
      if (intCfg) {
        setIntegrations(intCfg);
        setIntForm((prev) => ({
          ...prev,
          azampayEnabled: intCfg.azampayEnabled,
          selcomEnabled: intCfg.selcomEnabled,
          flutterwaveEnabled: intCfg.flutterwaveEnabled,
          stripeEnabled: intCfg.stripeEnabled,
          paypalEnabled: intCfg.paypalEnabled,
          whatsappMerchantPhone: intCfg.whatsappMerchantPhone || '+255700000000',
          vercelEnabled: intCfg.vercelEnabled,
          netlifyEnabled: intCfg.netlifyEnabled,
        }));
      }
      setTransactionsList(txs);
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

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q) ||
        l.targetId.toLowerCase().includes(q)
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
      notify('ok', `Subdomain ${slug}.selvixtech.online updated.`);
      await loadAllAdminData();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to update deployment.');
    }
  };

  const handleSaveIntegrations = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingIntegrations(true);
    try {
      const payload: Record<string, unknown> = {
        azampayEnabled: intForm.azampayEnabled,
        selcomEnabled: intForm.selcomEnabled,
        flutterwaveEnabled: intForm.flutterwaveEnabled,
        stripeEnabled: intForm.stripeEnabled,
        paypalEnabled: intForm.paypalEnabled,
        whatsappMerchantPhone: intForm.whatsappMerchantPhone.trim(),
        vercelEnabled: intForm.vercelEnabled,
        netlifyEnabled: intForm.netlifyEnabled,
      };
      if (intForm.azampayKey.trim()) payload.azampayKey = intForm.azampayKey.trim();
      if (intForm.selcomKey.trim()) payload.selcomKey = intForm.selcomKey.trim();
      if (intForm.flutterwaveKey.trim()) payload.flutterwaveKey = intForm.flutterwaveKey.trim();
      if (intForm.stripeKey.trim()) payload.stripeKey = intForm.stripeKey.trim();
      if (intForm.paypalKey.trim()) payload.paypalKey = intForm.paypalKey.trim();
      if (intForm.vercelToken.trim()) payload.vercelToken = intForm.vercelToken.trim();
      if (intForm.netlifyToken.trim()) payload.netlifyToken = intForm.netlifyToken.trim();
      if (intForm.githubOauthSecret.trim()) payload.githubOauthSecret = intForm.githubOauthSecret.trim();
      if (intForm.supabaseOauthSecret.trim()) payload.supabaseOauthSecret = intForm.supabaseOauthSecret.trim();

      const updated = await updateAdminIntegrations(token, payload);
      setIntegrations(updated);
      setIntForm((prev) => ({
        ...prev,
        azampayKey: '',
        selcomKey: '',
        flutterwaveKey: '',
        stripeKey: '',
        paypalKey: '',
        vercelToken: '',
        netlifyToken: '',
        githubOauthSecret: '',
        supabaseOauthSecret: '',
      }));
      notify('ok', 'Payment gateways & encrypted cloud tokens saved.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save integrations.');
    } finally {
      setSavingIntegrations(false);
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

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'analytics', label: 'Platform Analytics', icon: BarChart3 },
    { id: 'users', label: 'Users & Credits', icon: Users },
    { id: 'deployments', label: 'Subdomains & Sites', icon: Globe },
    { id: 'referrals', label: 'Referrals & Offers', icon: Gift },
    { id: 'templates', label: 'Templates & Images', icon: LayoutTemplate },
    { id: 'plans', label: 'Plans & Features', icon: CreditCard },
    { id: 'ai', label: 'Multi-Agent AI & Keys', icon: Cpu },
    { id: 'integrations', label: 'Gateways & Cloud', icon: Plug },
    { id: 'security', label: 'Security & Audit Logs', icon: ShieldCheck },
  ];

  const isSuperAdmin = adminUser.role === 'super_admin';
  const canEditCatalog = adminUser.role === 'super_admin' || adminUser.role === 'admin';

  return (
    <div className="min-h-screen w-full flex flex-col bg-slate-50 dark:bg-[#05070D] text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract */}
      <header className="h-14 px-4 sm:px-6 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo size={26} className="shrink-0" />
          <div className="flex items-center gap-2 min-w-0 text-xs sm:text-sm">
            <span className="font-display font-bold tracking-tight whitespace-nowrap">
              SELVIX ADMIN
            </span>
            <span className="text-slate-300 dark:text-slate-600">/</span>
            <span className="text-slate-600 dark:text-slate-300 truncate">
              {ROLE_LABELS[adminUser.role]} · {adminUser.email}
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1F4A] dark:bg-white text-white dark:text-slate-950 hover:bg-orange-600 dark:hover:bg-orange-500 dark:hover:text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Admin Sidebar Navigation */}
        <aside className="lg:w-60 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-white/10 bg-white dark:bg-[#070B14] p-3 flex lg:flex-col gap-1 overflow-x-auto shrink-0">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#0B57D0] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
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
              {/* 1. OVERVIEW TAB */}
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
                        View every user email, manage RBAC roles in user_roles, and add or subtract AI credits.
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

                  {/* Users Table */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-[#070B14] border-b border-slate-200 dark:border-white/10 text-slate-500">
                          <tr>
                            <th className="py-3 px-4 font-semibold">User &amp; Email</th>
                            <th className="py-3 px-4 font-semibold">Role</th>
                            <th className="py-3 px-4 font-semibold">Plan</th>
                            <th className="py-3 px-4 font-semibold">Watermark</th>
                            <th className="py-3 px-4 font-semibold text-right">AI Credits</th>
                            <th className="py-3 px-4 font-semibold">Credit Controls</th>
                            <th className="py-3 px-4 font-semibold text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                          {filteredUsers.map((u) => (
                            <React.Fragment key={u.uid}>
                              <tr className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02]">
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
                                </td>
                              </tr>

                              {creditEditorUid === u.uid && (
                                <tr className="bg-slate-50/90 dark:bg-[#070B14]">
                                  <td colSpan={7} className="px-4 py-3">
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

              {/* 3. TEMPLATES & PREVIEW IMAGES TAB */}
              {activeTab === 'templates' && (
                <div className="max-w-6xl space-y-5">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                      Starter Templates &amp; Preview Images
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Upload new template preview images or edit titles and descriptions — changes appear immediately on Home and Templates.
                    </p>
                  </div>

                  <div className="grid md:grid-cols-2 gap-5">
                    {templatesList.map((tpl) => (
                      <div
                        key={tpl.id}
                        className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden flex flex-col"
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

                          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/10">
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
                              <button
                                type="button"
                                disabled={savingTplId === tpl.id}
                                onClick={() => handleSaveTemplate(tpl)}
                                className="px-4 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-50"
                              >
                                {savingTplId === tpl.id ? 'Saving...' : 'Save Template'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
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

              {/* 5. AI API & MODELS TAB */}
              {activeTab === 'ai' && aiConfig && (
                <div className="max-w-4xl space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                      AI API Engine &amp; Model Control
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Inspect masked API status, test live Gemini connectivity, switch active models, or rotate server-encrypted keys.
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-white/10">
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Active Server Credential ({aiConfig.keySource})
                        </div>
                        <div className="text-base font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                          {aiConfig.maskedKey}
                        </div>
                      </div>

                      {canEditCatalog && (
                        <button
                          type="button"
                          disabled={testingAI}
                          onClick={handleTestAI}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold disabled:opacity-50"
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

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Primary Builder Model
                        </label>
                        <select
                          value={aiForm.activeModel}
                          disabled={!isSuperAdmin}
                          onChange={(e) =>
                            setAiForm((f) => ({ ...f, activeModel: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        >
                          <option value="gemini-4-hydrogen">gemini-4-hydrogen (Default)</option>
                          <option value="gemini-4-flash">gemini-4-flash</option>
                          <option value="gemini-3.5-flash">gemini-3.5-flash</option>
                          <option value="gemini-2.5-pro">gemini-2.5-pro</option>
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
                          <option value="gemini-3.5-flash">gemini-3.5-flash</option>
                          <option value="gemini-4-flash">gemini-4-flash</option>
                          <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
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
                      <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-white/10">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                            Rotate / Override Gemini API Key (AES-256-GCM Encrypted Server-Side)
                          </label>
                          <input
                            type="password"
                            value={aiForm.apiKeyOverride}
                            onChange={(e) =>
                              setAiForm((f) => ({ ...f, apiKeyOverride: e.target.value }))
                            }
                            placeholder="Paste a new Gemini API key to override environment secret (optional)"
                            className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                          />
                        </div>

                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={aiForm.maintenanceMode}
                            onChange={(e) =>
                              setAiForm((f) => ({ ...f, maintenanceMode: e.target.checked }))
                            }
                            className="accent-orange-500"
                          />
                          <span>Pause AI Code Generation (Maintenance Mode)</span>
                        </label>

                        <div className="flex flex-wrap items-center gap-3 pt-2">
                          <button
                            type="button"
                            onClick={() => handleSaveAIConfig(false)}
                            className="px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold"
                          >
                            Save AI Configuration
                          </button>

                          {aiConfig.hasOverrideKey && (
                            <button
                              type="button"
                              onClick={() => handleSaveAIConfig(true)}
                              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-semibold hover:border-orange-500"
                            >
                              Revert to Environment Secret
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

              {/* 6. SECURITY, 2FA & IMMUTABLE AUDIT LOGS TAB */}
              {activeTab === 'security' && (
                <div className="max-w-6xl space-y-6">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                      Security, 2FA &amp; Immutable Audit Logs
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Configure optional TOTP Two-Factor Authentication, rotate credentials, and inspect database-enforced immutable audit logs.
                    </p>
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
                              try {
                                await changeAdminPassword(token, newPassword);
                                setNewPassword('');
                                notify('ok', 'Super Admin password updated.');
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

                  {/* Audit Logs Table */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden">
                    <div className="p-4 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-sm font-bold">
                        Immutable Audit Logs ({filteredLogs.length})
                      </span>
                      <div className="relative w-64">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={auditSearch}
                          onChange={(e) => setAuditSearch(e.target.value)}
                          placeholder="Filter action, actor, or target..."
                          className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                        />
                      </div>
                    </div>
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
                          {filteredLogs.map((log) => (
                            <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                              <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                                {new Date(log.createdAt).toLocaleString()}
                              </td>
                              <td className="py-2.5 px-4">
                                <div className="font-medium">{log.actorEmail}</div>
                                <div className="text-[10px] text-slate-400">{log.actorRole}</div>
                              </td>
                              <td className="py-2.5 px-4 font-mono text-[11px] text-orange-600 dark:text-orange-400">
                                {log.action}
                              </td>
                              <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                                {log.targetType}: {log.targetId}
                              </td>
                              <td className="py-2.5 px-4 font-mono text-[10px] text-slate-500 max-w-xs truncate">
                                {JSON.stringify(log.details)}
                              </td>
                              <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400">
                                {log.ipAddress || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};
