import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Loader2,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  fetchAdminMfaSettings,
  fetchNextSmsBalance,
  fetchNextSmsDashboard,
  fetchOtpDeliveryLogs,
  testNextSmsDispatch,
  updateAdminMfaSettings,
  updateNextSmsConfig,
  type AdminMfaSettingsDTO,
  type NextSmsBalanceDTO,
  type NextSmsConfigStatusDTO,
  type NextSmsDashboardDTO,
  type OtpDeliveryLogDTO,
} from '../../services/adminApi.ts';

function computeSmsSegmentsClient(text: string): { length: number; isGsm7: boolean; segments: number } {
  const rendered = text.replace(/\{\{code\}\}/g, '123456');
  const isGsm7 = /^[\x0A\x0D\x20-\x5F\x61-\x7E€£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉäöñüà¡¿§^{}\\[~\]|]*$/.test(
    rendered
  );
  const length = rendered.length;
  const segments = isGsm7
    ? length <= 160
      ? 1
      : Math.ceil(length / 153)
    : length <= 70
      ? 1
      : Math.ceil(length / 67);
  return { length, isGsm7, segments };
}

interface AdminMfaSettingsPanelProps {
  token: string;
  onNotify: (type: 'ok' | 'err', msg: string) => void;
}

export const AdminMfaSettingsPanel: React.FC<AdminMfaSettingsPanelProps> = ({
  token,
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingNextSms, setSavingNextSms] = useState(false);
  const [testing, setTesting] = useState(false);
  const [refreshingLogs, setRefreshingLogs] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const onNotifyRef = useRef(onNotify);
  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);

  const [settings, setSettings] = useState<AdminMfaSettingsDTO | null>(null);
  const [nextsms, setNextsms] = useState<NextSmsConfigStatusDTO | null>(null);
  const [dashboard, setDashboard] = useState<NextSmsDashboardDTO | null>(null);
  const [fallbackBalance, setFallbackBalance] = useState<NextSmsBalanceDTO | null>(null);
  const [dashboardError, setDashboardError] = useState('');
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [logs, setLogs] = useState<OtpDeliveryLogDTO[]>([]);
  const [historyTab, setHistoryTab] = useState<'remote' | 'local'>('remote');
  const [filterFromDate, setFilterFromDate] = useState('');
  const [filterToDate, setFilterToDate] = useState('');

  // MFA destination inputs (never pre-populate unmasked phones/emails)
  const [primaryWhatsappInput, setPrimaryWhatsappInput] = useState('');
  const [backupWhatsappInput, setBackupWhatsappInput] = useState('');
  const [backupEmailInput, setBackupEmailInput] = useState('');
  const [testPhoneInput, setTestPhoneInput] = useState('');

  // NextSMS SMS OTP (Sender ID) inputs — works immediately while WhatsApp is pending
  const [smsOtpEnabledInput, setSmsOtpEnabledInput] = useState(false);
  const [smsSenderIdInput, setSmsSenderIdInput] = useState('');
  const [smsLivePathInput, setSmsLivePathInput] = useState('/api/sms/v2/text/single');
  const [smsTestPathInput, setSmsTestPathInput] = useState('/api/sms/v2/test/text/single');
  const [smsMessageTemplateInput, setSmsMessageTemplateInput] = useState(
    'Selvix AI Builder: Code yako ya uthibitisho ni {{code}}. Itaisha baada ya dakika 5. Usimpe mtu yeyote.'
  );

  // NextSMS API v2 configuration inputs (non-secret fields pre-fill, secrets stay blank)
  const [baseUrlInput, setBaseUrlInput] = useState('https://messaging-service.co.tz');
  const [allowCustomHostInput, setAllowCustomHostInput] = useState(false);
  const [apiTokenInput, setApiTokenInput] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [whatsappFromInput, setWhatsappFromInput] = useState('');
  const [waAuthTemplateInput, setWaAuthTemplateInput] = useState('');
  const [waTemplateLangInput, setWaTemplateLangInput] = useState('en');
  const [waIncludeButtonParamInput, setWaIncludeButtonParamInput] = useState(true);
  const [callbackTokenInput, setCallbackTokenInput] = useState('');
  const [testPathInput, setTestPathInput] = useState('/api/whatsapp/v2/test/text/single');
  const [testModeInput, setTestModeInput] = useState(false);

  // Secret visibility toggles
  const [showApiToken, setShowApiToken] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showCallbackToken, setShowCallbackToken] = useState(false);

  const hydrateNextSmsForm = useCallback((cfg: NextSmsConfigStatusDTO) => {
    setBaseUrlInput(cfg.baseUrl || 'https://messaging-service.co.tz');
    setAllowCustomHostInput(Boolean(cfg.allowCustomHost));
    setSmsOtpEnabledInput(Boolean(cfg.smsOtpEnabled));
    setSmsSenderIdInput(cfg.smsSenderId || '');
    setSmsLivePathInput(cfg.smsLivePath || '/api/sms/v2/text/single');
    setSmsTestPathInput(cfg.smsTestPath || '/api/sms/v2/test/text/single');
    setSmsMessageTemplateInput(
      cfg.smsMessageTemplate ||
        'Selvix AI Builder: Code yako ya uthibitisho ni {{code}}. Itaisha baada ya dakika 5. Usimpe mtu yeyote.'
    );
    setWhatsappFromInput(cfg.whatsappFrom || '');
    setWaAuthTemplateInput(cfg.waAuthTemplate || '');
    setWaTemplateLangInput(cfg.templateLanguage || 'en');
    setWaIncludeButtonParamInput(cfg.includeButtonParam !== false);
    setTestPathInput(cfg.testPath || '/api/whatsapp/v2/test/text/single');
    setTestModeInput(Boolean(cfg.testMode));
  }, []);

  const loadDashboard = useCallback(
    async (opts?: { sentSince?: string; sentUntil?: string; notifyOnError?: boolean }) => {
      setLoadingDashboard(true);
      setDashboardError('');
      try {
        const res = await fetchNextSmsDashboard(token, {
          limit: 50,
          sentSince: opts?.sentSince || undefined,
          sentUntil: opts?.sentUntil || undefined,
        });
        if (!res || !res.dashboard) {
          throw new Error(
            'Backend haijarudisha takwimu za NextSMS (hakikisha server ime-build na ku-restart na toleo jipya).'
          );
        }
        setDashboard(res.dashboard);
        setFallbackBalance(null);
        setNextsms(res.dashboard.config);
        setLogs(res.dashboard.recentDeliveryLogs || []);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Imeshindikana kupakia takwimu za NextSMS.';
        setDashboardError(msg);
        // Try lightweight balance + local logs fallback so admin still gets real data if available
        const [balRes, logsRes] = await Promise.all([
          fetchNextSmsBalance(token).catch(() => null),
          fetchOtpDeliveryLogs(token, 40).catch(() => null),
        ]);
        if (balRes?.balance) setFallbackBalance(balRes.balance);
        if (logsRes?.logs) setLogs(logsRes.logs);
        if (opts?.notifyOnError) {
          onNotifyRef.current('err', msg);
        }
      } finally {
        setLoadingDashboard(false);
      }
    },
    [token]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [mfaRes, logsRes] = await Promise.all([
        fetchAdminMfaSettings(token),
        fetchOtpDeliveryLogs(token, 40).catch(() => ({ logs: [] as OtpDeliveryLogDTO[] })),
      ]);
      setSettings(mfaRes.settings);
      setNextsms(mfaRes.nextsms);
      hydrateNextSmsForm(mfaRes.nextsms);
      setLogs(Array.isArray(logsRes.logs) ? logsRes.logs : []);
      // Load live NextSMS credits/history asynchronously so config form never blocks
      void loadDashboard();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load MFA settings.';
      setLoadError(msg);
      onNotifyRef.current('err', msg);
    } finally {
      setLoading(false);
    }
  }, [token, hydrateNextSmsForm, loadDashboard]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSave = async (overrides?: Partial<AdminMfaSettingsDTO>) => {
    if (!settings || saving) return;
    setSaving(true);
    try {
      const merged = { ...settings, ...overrides };
      const res = await updateAdminMfaSettings(token, {
        whatsappOtpEnabled: merged.whatsappOtpEnabled,
        emailOtpEnabled: merged.emailOtpEnabled,
        requireBothChannels: merged.requireBothChannels,
        otpExpiryMinutes: merged.otpExpiryMinutes,
        resendCooldownSec: merged.resendCooldownSec,
        loginAlertWhatsappEnabled: merged.loginAlertWhatsappEnabled,
        loginAlertEmailEnabled: merged.loginAlertEmailEnabled,
        primaryWhatsapp: primaryWhatsappInput.trim() ? primaryWhatsappInput.trim() : undefined,
        backupWhatsapp: backupWhatsappInput.trim() ? backupWhatsappInput.trim() : undefined,
        backupEmail: backupEmailInput.trim() ? backupEmailInput.trim() : undefined,
      });
      setSettings(res.settings);
      setNextsms(res.nextsms);
      setPrimaryWhatsappInput('');
      setBackupWhatsappInput('');
      setBackupEmailInput('');
      onNotify('ok', 'Mipangilio ya Dual-Channel MFA na Backup imehifadhiwa.');
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to save MFA settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNextSms = async () => {
    if (savingNextSms) return;
    setSavingNextSms(true);
    try {
      const res = await updateNextSmsConfig(token, {
        baseUrl: baseUrlInput.trim(),
        allowCustomHost: allowCustomHostInput,
        apiToken: apiTokenInput.trim() ? apiTokenInput.trim() : undefined,
        username: usernameInput.trim() ? usernameInput.trim() : undefined,
        password: passwordInput.trim() ? passwordInput.trim() : undefined,
        smsOtpEnabled: smsOtpEnabledInput,
        smsSenderId: smsSenderIdInput.trim(),
        smsLivePath: smsLivePathInput.trim(),
        smsTestPath: smsTestPathInput.trim(),
        smsMessageTemplate: smsMessageTemplateInput.trim(),
        whatsappFrom: whatsappFromInput.trim(),
        waAuthTemplate: waAuthTemplateInput.trim(),
        waTemplateLang: waTemplateLangInput.trim() || 'en',
        waIncludeButtonParam: waIncludeButtonParamInput,
        callbackToken: callbackTokenInput.trim() ? callbackTokenInput.trim() : undefined,
        testPath: testPathInput.trim(),
        testMode: testModeInput,
      });
      setNextsms(res.nextsms);
      hydrateNextSmsForm(res.nextsms);
      setApiTokenInput('');
      setUsernameInput('');
      setPasswordInput('');
      setCallbackTokenInput('');
      onNotify(
        'ok',
        res.nextsms.activeOtpChannel === 'sms'
          ? `NextSMS SMS OTP imewashwa kwa Sender ID "${res.nextsms.smsSenderId}" na iko tayari kutumika!`
          : res.nextsms.activeOtpChannel === 'whatsapp'
            ? 'Mipangilio ya NextSMS WhatsApp v2 imehifadhiwa na iko tayari kutumika!'
            : 'Mipangilio imehifadhiwa. Washa SMS OTP (weka Sender ID + API Token/User+Pass) au kamilisha WhatsApp Template.'
      );
      void loadDashboard({ sentSince: filterFromDate, sentUntil: filterToDate });
    } catch (err) {
      onNotify(
        'err',
        err instanceof Error ? err.message : 'Imeshindikana kuhifadhi mipangilio ya NextSMS.'
      );
    } finally {
      setSavingNextSms(false);
    }
  };

  const handleClearNextSmsSecret = async (
    field: 'apiToken' | 'username' | 'password' | 'callbackToken',
    label: string
  ) => {
    if (savingNextSms) return;
    setSavingNextSms(true);
    try {
      const res = await updateNextSmsConfig(token, { [field]: null });
      setNextsms(res.nextsms);
      hydrateNextSmsForm(res.nextsms);
      onNotify('ok', `${label} imeondolewa kwenye hifadhi ya Admin Panel.`);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : `Imeshindikana kuondoa ${label}.`);
    } finally {
      setSavingNextSms(false);
    }
  };

  const handleCopyWebhookUrl = async () => {
    const url =
      nextsms?.callbackWebhookUrl ||
      'https://builder.selvixtech.online/api/webhooks/nextsms/delivery';
    try {
      await navigator.clipboard.writeText(url);
      setCopiedWebhook(true);
      window.setTimeout(() => setCopiedWebhook(false), 1800);
    } catch {
      onNotify('err', 'Imeshindikana kunakili Callback URL.');
    }
  };

  const handleTestNextSms = async (channel: 'sms' | 'whatsapp' = 'sms') => {
    if (testing) return;
    setTesting(true);
    try {
      const res = await testNextSmsDispatch(
        token,
        testPhoneInput.trim() || undefined,
        channel,
        channel === 'sms' ? testModeInput : true
      );
      const label = channel === 'sms' ? 'SMS OTP' : 'WhatsApp OTP';
      if (res.ok) {
        onNotify(
          'ok',
          `NextSMS ${label} test imefanikiwa kwenda ${res.maskedPhone} (${res.status}${res.isTest ? ' — haikukata credit' : ''}).`
        );
      } else {
        onNotify(
          'err',
          `NextSMS ${label} test imeshindwa (${res.errorCode || 'ERR'}): ${res.errorSummary || 'Angalia mipangilio ya NextSMS API.'}`
        );
      }
      void loadDashboard({ sentSince: filterFromDate, sentUntil: filterToDate });
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'NextSMS test failed.');
    } finally {
      setTesting(false);
    }
  };

  const handleRefreshLogs = async () => {
    setRefreshingLogs(true);
    try {
      await loadDashboard({
        sentSince: filterFromDate,
        sentUntil: filterToDate,
        notifyOnError: true,
      });
    } finally {
      setRefreshingLogs(false);
    }
  };

  if (loading && !settings) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 flex items-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-[#0B57D0]" />
        <span>Inapakia mipangilio ya NextSMS WhatsApp OTP &amp; Dual-Channel MFA...</span>
      </div>
    );
  }

  if (loadError && !settings) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-50/70 dark:bg-red-950/20 p-5 text-xs text-red-700 dark:text-red-300 flex flex-wrap items-center justify-between gap-3">
        <span>{loadError}</span>
        <button
          type="button"
          onClick={() => void loadData()}
          className="px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-400/40 font-semibold hover:bg-red-500/25 shrink-0"
        >
          Jaribu Tena
        </button>
      </div>
    );
  }

  if (!settings) return null;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-6">
      {/* Header & NextSMS readiness */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-white/10 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Dual-Channel Admin MFA (NextSMS WhatsApp + Email OTP)</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ukiwasha zote mbili, kila login itatuma OTP mbili <strong>tofauti</strong> kwa wakati mmoja (WhatsApp + Email) na zitaonyeshwa kwa nyota (mfano: <code className="font-mono">07500***</code>).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          {nextsms?.activeOtpChannel === 'sms' ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Active: SMS ({nextsms.smsSenderId})
            </span>
          ) : nextsms?.activeOtpChannel === 'whatsapp' ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Active: WhatsApp v2
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50">
              <AlertTriangle className="w-3.5 h-3.5" />
              NextSMS Not Active
            </span>
          )}
          <span
            className={`px-2.5 py-1 rounded-full border ${
              nextsms?.configured
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50'
                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
            }`}
          >
            WhatsApp: {nextsms?.configured ? 'Ready' : 'Pending / Unset'}
          </span>
          <span
            className={`px-2.5 py-1 rounded-full border ${
              nextsms?.callbackTokenConfigured
                ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/50'
                : 'bg-slate-100 dark:bg-white/[0.04] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/10'
            }`}
          >
            Callback Token: {nextsms?.callbackTokenConfigured ? 'Active' : 'Unset'}
          </span>
        </div>
      </div>

      {/* Live NextSMS Credits, Usage & OTP Health Dashboard */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
            <BarChart3 className="w-4 h-4 text-emerald-500" />
            <span>NextSMS Credits &amp; OTP Usage Dashboard</span>
            {dashboard?.balance.ok && dashboard.balance.authModeUsed !== 'none' && (
              <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40">
                Live ({dashboard.balance.authModeUsed})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              void loadDashboard({
                sentSince: filterFromDate,
                sentUntil: filterToDate,
                notifyOnError: true,
              })
            }
            disabled={loadingDashboard}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] hover:bg-slate-100 dark:hover:bg-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDashboard ? 'animate-spin' : ''}`} />
            <span>Refresh Salio &amp; Historia</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {/* KPI 1: Credits Remaining */}
          {(() => {
            const activeBal = dashboard?.balance ?? fallbackBalance;
            const balDisplay =
              activeBal?.ok && activeBal.display
                ? activeBal.display
                : activeBal?.ok && activeBal.balance !== null
                  ? activeBal.balance.toLocaleString()
                  : null;
            const approxMsgs =
              activeBal?.ok &&
              activeBal.balanceType === 'price' &&
              typeof activeBal.defaultBalance === 'number'
                ? `≈ ${activeBal.defaultBalance.toLocaleString()} SMS`
                : null;
            const isLow =
              activeBal?.ok &&
              ((activeBal.balanceType === 'count' &&
                activeBal.balance !== null &&
                activeBal.balance < 50) ||
                (activeBal.balanceType === 'price' &&
                  typeof activeBal.defaultBalance === 'number' &&
                  activeBal.defaultBalance < 50));
            return (
              <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/40 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                  <span>Salio la Credits</span>
                  <Coins className="w-3.5 h-3.5" />
                </div>
                <div className="text-xl font-bold font-mono text-slate-900 dark:text-white truncate">
                  {loadingDashboard && !activeBal ? (
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-500 my-1" />
                  ) : balDisplay ? (
                    balDisplay
                  ) : (
                    '—'
                  )}
                </div>
                <div className="text-[10px] text-slate-600 dark:text-slate-400 truncate">
                  {activeBal?.ok ? (
                    isLow ? (
                      <span className="text-amber-600 dark:text-amber-400 font-semibold">
                        Salio liko chini{approxMsgs ? ` (${approxMsgs})` : ''}
                      </span>
                    ) : approxMsgs ? (
                      `${approxMsgs}${activeBal.defaultChannel ? ` • ${activeBal.defaultChannel}` : ''}`
                    ) : (
                      `${activeBal.currency || 'SMS'} credits zilizobaki`
                    )
                  ) : activeBal?.errorSummary ? (
                    activeBal.errorSummary
                  ) : dashboardError ? (
                    <span className="text-red-600 dark:text-red-400">{dashboardError}</span>
                  ) : loadingDashboard ? (
                    'Inasoma salio kutoka NextSMS...'
                  ) : nextsms?.hasAuthCredentials ? (
                    'Bonyeza Refresh kusoma salio'
                  ) : (
                    'Weka NextSMS credentials'
                  )}
                </div>
              </div>
            );
          })()}

          {/* KPI 2: Credits Used */}
          <div className="rounded-xl border border-blue-200/80 dark:border-blue-800/40 bg-blue-50/50 dark:bg-blue-950/20 p-3.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-blue-800 dark:text-blue-300">
              <span>Credits Zilizotumika</span>
              <Activity className="w-3.5 h-3.5" />
            </div>
            <div className="text-xl font-bold font-mono text-slate-900 dark:text-white">
              {dashboard?.remoteLogs.ok
                ? dashboard.remoteLogs.summary.totalCreditsUsed.toLocaleString()
                : (dashboard?.localMetrics.totalCreditsUsed ?? 0).toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-600 dark:text-slate-400 truncate">
              {dashboard?.remoteLogs.ok
                ? `Leo: ${dashboard.remoteLogs.summary.todayCreditsUsed} • Kutoka NextSMS`
                : `Leo: ${dashboard?.localMetrics.todayCreditsUsed ?? 0} • Makisio ya DB`}
            </div>
          </div>

          {/* KPI 3: Total Sent */}
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#060B16] p-3.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span>OTP Zilizotumwa</span>
              <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
            </div>
            <div className="text-xl font-bold font-mono text-slate-900 dark:text-white">
              {(dashboard?.localMetrics.totalSent ?? 0).toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              SMS: {dashboard?.localMetrics.byChannel.sms.sent ?? 0} • WA:{' '}
              {dashboard?.localMetrics.byChannel.whatsapp.sent ?? 0} • Email:{' '}
              {dashboard?.localMetrics.byChannel.email.sent ?? 0}
            </div>
          </div>

          {/* KPI 4: Delivery / Success Rate */}
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#060B16] p-3.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span>Mafanikio (OTP)</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            </div>
            <div className="text-xl font-bold font-mono text-slate-900 dark:text-white">
              {dashboard ? `${dashboard.localMetrics.successRatePercent}%` : '—'}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {(dashboard?.localMetrics.failed ?? 0) > 0 ? (
                <span className="text-red-600 dark:text-red-400 font-semibold">
                  Zilizoshindwa: {dashboard?.localMetrics.failed}
                </span>
              ) : (
                `Zilizoshindwa: 0 • Tests: ${dashboard?.localMetrics.testMode ?? 0}`
              )}
            </div>
          </div>
        </div>

        {/* Real dashboard fetch / NextSMS API diagnostic banner */}
        {(dashboardError ||
          (dashboard &&
            ((!dashboard.balance.ok && dashboard.balance.errorCode !== 'NOT_CONFIGURED') ||
              (!dashboard.remoteLogs.ok && dashboard.remoteLogs.errorCode !== 'NOT_CONFIGURED')))) && (
          <div className="rounded-lg border border-amber-200 dark:border-amber-800/50 bg-amber-50/70 dark:bg-amber-950/20 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              {dashboardError && (
                <div>
                  <strong>Dashboard API:</strong> {dashboardError}
                </div>
              )}
              {dashboard && !dashboard.balance.ok && dashboard.balance.errorSummary && (
                <div>
                  <strong>Salio ({dashboard.balance.endpointUsed || 'balance'}):</strong>{' '}
                  {dashboard.balance.errorSummary}
                </div>
              )}
              {dashboard && !dashboard.remoteLogs.ok && dashboard.remoteLogs.errorSummary && (
                <div>
                  <strong>Historia ({dashboard.remoteLogs.endpointUsed || 'logs'}):</strong>{' '}
                  {dashboard.remoteLogs.errorSummary}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 7-day OTP & SMS credit trend */}
        {dashboard && dashboard.localMetrics.recentDaily.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-[#060B16] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px]">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Matumizi ya Siku 7 Zilizopita (OTP &amp; Credits)
              </span>
              <span className="text-[10px] text-slate-500">
                Leo: {dashboard.localMetrics.todaySent} OTP / {dashboard.localMetrics.todayCreditsUsed} credits
              </span>
            </div>
            <div className="grid grid-cols-7 gap-2 items-end h-16">
              {(() => {
                const days = dashboard.localMetrics.recentDaily;
                const maxVal = Math.max(
                  1,
                  ...days.map((d) => d.smsSent + d.waSent + d.emailSent + d.failed)
                );
                return days.map((day) => {
                  const total = day.smsSent + day.waSent + day.emailSent + day.failed;
                  const pct = Math.max(total > 0 ? 18 : 6, Math.round((total / maxVal) * 100));
                  return (
                    <div
                      key={day.date}
                      className="flex flex-col items-center justify-end h-full gap-1"
                      title={`${day.label}: SMS ${day.smsSent} (${day.smsCredits} cr), WA ${day.waSent}, Email ${day.emailSent}, Failed ${day.failed}`}
                    >
                      <div className="w-full flex items-end justify-center h-10">
                        <div
                          className={`w-full max-w-[28px] rounded-t-md transition-all ${
                            day.failed > 0 && day.smsSent === 0
                              ? 'bg-red-400/80 dark:bg-red-500/70'
                              : total > 0
                                ? 'bg-emerald-500/85 dark:bg-emerald-400/80'
                                : 'bg-slate-200 dark:bg-white/10'
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[9px] font-mono text-slate-500 leading-none">
                        {day.label.split(' ')[1] || day.label}
                      </span>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        )}
      </div>

      {/* NextSMS API v2 Credentials Form (Encrypted Server-Side) */}
      <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#060B16] p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
              <KeyRound className="w-3.5 h-3.5 text-[#0B57D0]" />
              <span>NextSMS API v2 Credentials &amp; WhatsApp Configuration</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Jaza taarifa zote za NextSMS hapa. Siri zote (API Token, Username, Password, Callback Token) zinahifadhiwa zikiwa zimesimbwa (encrypted) kwenye server pekee na hazitaonekana kwenye frontend.
            </p>
          </div>
          {nextsms?.source && nextsms.source !== 'none' && (
            <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-slate-300">
              Source: {nextsms.source === 'admin_db' ? 'Admin DB' : nextsms.source === 'mixed' ? 'DB + ENV' : 'ENV'}
            </span>
          )}
        </div>

        {/* Readiness checklist */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${
              nextsms?.baseUrlValid
                ? 'border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30'
                : 'border-amber-200 dark:border-amber-800/50 text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30'
            }`}
          >
            {nextsms?.baseUrlValid ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
            Base URL
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${
              nextsms?.hasAuthCredentials
                ? 'border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30'
                : 'border-amber-200 dark:border-amber-800/50 text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30'
            }`}
          >
            {nextsms?.hasAuthCredentials ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
            Auth ({nextsms?.authMode === 'none' ? 'Missing' : nextsms?.authMode})
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${
              nextsms?.smsOtpEnabled && nextsms?.smsConfigured
                ? 'border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30'
                : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 bg-white/60 dark:bg-white/[0.03]'
            }`}
          >
            {nextsms?.smsOtpEnabled && nextsms?.smsConfigured ? (
              <CheckCircle2 className="w-3 h-3" />
            ) : (
              <AlertTriangle className="w-3 h-3" />
            )}
            SMS OTP: {nextsms?.smsOtpEnabled ? (nextsms.hasSmsSenderId ? 'ON' : 'Sender ID Missing') : 'OFF'}
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${
              nextsms?.hasAuthTemplate
                ? 'border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30'
                : 'border-amber-200 dark:border-amber-800/50 text-amber-700 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30'
            }`}
          >
            {nextsms?.hasAuthTemplate ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
            WA Template
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${
              nextsms?.hasSender
                ? 'border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30'
                : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 bg-white/60 dark:bg-white/[0.03]'
            }`}
          >
            WA From: {nextsms?.hasSender ? 'Set' : 'Optional'}
          </span>
        </div>

        {/* NextSMS SMS OTP (Sender ID) — Use immediately while WhatsApp is pending */}
        <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={smsOtpEnabledInput}
                onChange={(e) => setSmsOtpEnabledInput(e.target.checked)}
                className="rounded border-emerald-400 w-4 h-4 accent-emerald-600"
              />
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Washa SMS OTP (NextSMS Sender ID)
              </span>
            </label>
            <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200">
              {smsOtpEnabledInput ? 'Inatumika Sasa' : 'Imezimwa'}
            </span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            Tumia SMS OTP kupitia Sender ID yako iliyoidhinishwa wakati WhatsApp template bado iko <strong>pending</strong>. Ikiwa ON, OTP zote (Admin Login, User Signup/Login/Reset) zitatumwa kwa SMS mara moja kupitia <code className="font-mono">/api/sms/v2/text/single</code> (na fallback ya v1 kiotomatiki).
          </p>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                SMS Sender ID *
              </label>
              <input
                type="text"
                value={smsSenderIdInput}
                onChange={(e) => setSmsSenderIdInput(e.target.value)}
                placeholder="mfano: SELVIX au NEXTSMS"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                SMS Live Endpoint Path
              </label>
              <input
                type="text"
                value={smsLivePathInput}
                onChange={(e) => setSmsLivePathInput(e.target.value)}
                placeholder="/api/sms/v2/text/single"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                SMS Test Endpoint Path
              </label>
              <input
                type="text"
                value={smsTestPathInput}
                onChange={(e) => setSmsTestPathInput(e.target.value)}
                placeholder="/api/sms/v2/test/text/single"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
              />
            </div>
            <div className="space-y-1 md:col-span-2 lg:col-span-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  SMS OTP Message Template (lazima iwe na <code className="font-mono">{'{{code}}'}</code>)
                </label>
                {(() => {
                  const seg = computeSmsSegmentsClient(smsMessageTemplateInput);
                  return (
                    <span
                      className={`text-[10px] font-mono font-semibold ${
                        seg.segments > 1
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {seg.length} chars • {seg.isGsm7 ? 'GSM-7' : 'Unicode'} • {seg.segments}{' '}
                      {seg.segments === 1 ? 'credit/OTP' : 'credits/OTP'}
                    </span>
                  );
                })()}
              </div>
              <input
                type="text"
                value={smsMessageTemplateInput}
                onChange={(e) => setSmsMessageTemplateInput(e.target.value)}
                placeholder="Selvix AI Builder: Code yako ya uthibitisho ni {{code}}. Itaisha baada ya dakika 5."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
              />
            </div>
          </div>
        </div>

        {/* Inputs Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
          {/* Base URL */}
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              NextSMS Base URL
            </label>
            <input
              type="url"
              value={baseUrlInput}
              onChange={(e) => setBaseUrlInput(e.target.value)}
              placeholder="https://messaging-service.co.tz"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
            />
          </div>

          {/* API Bearer Token */}
          <div className="space-y-1 md:col-span-2 lg:col-span-2">
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="text-slate-700 dark:text-slate-300">API Bearer Token (NEXTSMS_API_TOKEN)</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                  {nextsms?.apiTokenMasked || 'Not set'}
                </span>
                {nextsms?.hasApiToken && (
                  <button
                    type="button"
                    onClick={() => void handleClearNextSmsSecret('apiToken', 'API Token')}
                    className="text-red-500 hover:text-red-600"
                    title="Clear saved API Token"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            <div className="relative">
              <input
                type={showApiToken ? 'text' : 'password'}
                value={apiTokenInput}
                onChange={(e) => setApiTokenInput(e.target.value)}
                autoComplete="new-password"
                placeholder="Weka Bearer Token mpya (acha wazi kubakiza iliyopo)"
                className="w-full px-3 py-2 pr-9 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
              />
              <button
                type="button"
                onClick={() => setShowApiToken((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                {showApiToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Basic Auth Username */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="text-slate-700 dark:text-slate-300">Username (Basic Auth fallback)</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-slate-500">
                  {nextsms?.usernameMasked || 'Not set'}
                </span>
                {nextsms?.hasUsername && (
                  <button
                    type="button"
                    onClick={() => void handleClearNextSmsSecret('username', 'Username')}
                    className="text-red-500 hover:text-red-600"
                    title="Clear saved Username"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            <input
              type="text"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value)}
              autoComplete="off"
              placeholder="Acha wazi ukitumia Bearer Token"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
            />
          </div>

          {/* Basic Auth Password */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="text-slate-700 dark:text-slate-300">Password (Basic Auth fallback)</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-slate-500">
                  {nextsms?.hasPassword ? '••••••••' : 'Not set'}
                </span>
                {nextsms?.hasPassword && (
                  <button
                    type="button"
                    onClick={() => void handleClearNextSmsSecret('password', 'Password')}
                    className="text-red-500 hover:text-red-600"
                    title="Clear saved Password"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                autoComplete="new-password"
                placeholder="Acha wazi kubakiza iliyopo"
                className="w-full px-3 py-2 pr-9 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* WhatsApp From / Sender */}
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              WhatsApp From / Sender ID
            </label>
            <input
              type="text"
              value={whatsappFromInput}
              onChange={(e) => setWhatsappFromInput(e.target.value)}
              placeholder="mfano: 2557XXXXXXXX"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
            />
          </div>

          {/* Approved Auth Template */}
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              Approved Auth Template Name *
            </label>
            <input
              type="text"
              value={waAuthTemplateInput}
              onChange={(e) => setWaAuthTemplateInput(e.target.value)}
              placeholder="mfano: selvix_auth_otp"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
            />
          </div>

          {/* Template Language */}
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              Template Language Code
            </label>
            <input
              type="text"
              value={waTemplateLangInput}
              onChange={(e) => setWaTemplateLangInput(e.target.value)}
              placeholder="en / en_US / sw"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
            />
          </div>

          {/* Test Endpoint Path */}
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              NextSMS Test Endpoint Path
            </label>
            <input
              type="text"
              value={testPathInput}
              onChange={(e) => setTestPathInput(e.target.value)}
              placeholder="/api/whatsapp/v2/test/text/single"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
            />
          </div>

          {/* Callback Token */}
          <div className="space-y-1 md:col-span-2 lg:col-span-2">
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="text-slate-700 dark:text-slate-300">
                Delivery Callback Token (NEXTSMS_CALLBACK_TOKEN)
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-blue-600 dark:text-blue-400">
                  {nextsms?.callbackTokenMasked || 'Not set'}
                </span>
                {nextsms?.callbackTokenConfigured && (
                  <button
                    type="button"
                    onClick={() => void handleClearNextSmsSecret('callbackToken', 'Callback Token')}
                    className="text-red-500 hover:text-red-600"
                    title="Clear saved Callback Token"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            <div className="relative">
              <input
                type={showCallbackToken ? 'text' : 'password'}
                value={callbackTokenInput}
                onChange={(e) => setCallbackTokenInput(e.target.value)}
                autoComplete="new-password"
                placeholder="Weka callback token ya webhook (angalau herufi 8)"
                className="w-full px-3 py-2 pr-9 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
              />
              <button
                type="button"
                onClick={() => setShowCallbackToken((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                {showCallbackToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Webhook URL copy helper */}
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              Delivery Callback Webhook URL
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                readOnly
                value={
                  nextsms?.callbackWebhookUrl ||
                  'https://builder.selvixtech.online/api/webhooks/nextsms/delivery'
                }
                className="w-full px-2.5 py-2 text-[11px] font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-[#0D1322] text-slate-600 dark:text-slate-300"
              />
              <button
                type="button"
                onClick={() => void handleCopyWebhookUrl()}
                className="shrink-0 p-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] hover:bg-slate-100 dark:hover:bg-white/10"
                title="Copy Webhook URL"
              >
                {copiedWebhook ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* NextSMS Boolean Toggles */}
        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={waIncludeButtonParamInput}
              onChange={(e) => setWaIncludeButtonParamInput(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Include OTP Copy-Code button parameter</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={testModeInput}
              onChange={(e) => setTestModeInput(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Test Mode (tumia test endpoint kwa majaribio)</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={allowCustomHostInput}
              onChange={(e) => setAllowCustomHostInput(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Allow custom HTTPS NextSMS host</span>
          </label>
        </div>

        {/* Save NextSMS button */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => void handleSaveNextSms()}
            disabled={savingNextSms}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            {savingNextSms && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Save NextSMS API Configuration</span>
          </button>
          <span className="text-[11px] text-slate-500">
            Baada ya kuhifadhi, bonyeza <strong>Test SMS OTP</strong> (au <strong>Test WhatsApp</strong>) hapo chini kuthibitisha utumaji.
          </span>
        </div>
      </div>

      {/* Dual-Channel MFA Toggles Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-[#060B16] cursor-pointer">
          <input
            type="checkbox"
            checked={settings.whatsappOtpEnabled}
            onChange={(e) => setSettings({ ...settings, whatsappOtpEnabled: e.target.checked })}
            className="mt-0.5 rounded border-slate-300"
          />
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-emerald-500" />
              Phone OTP (SMS / WhatsApp)
            </div>
            <div className="text-[11px] text-slate-500">
              Tuma code kwenye simu kupitia channel iliyo active (SMS Sender ID au WhatsApp v2).
            </div>
          </div>
        </label>

        <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-[#060B16] cursor-pointer">
          <input
            type="checkbox"
            checked={settings.emailOtpEnabled}
            onChange={(e) => setSettings({ ...settings, emailOtpEnabled: e.target.checked })}
            className="mt-0.5 rounded border-slate-300"
          />
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-blue-500" />
              Email OTP
            </div>
            <div className="text-[11px] text-slate-500">
              Tuma code tofauti kwenye barua pepe ya admin.
            </div>
          </div>
        </label>

        <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-[#060B16] cursor-pointer">
          <input
            type="checkbox"
            checked={settings.requireBothChannels}
            onChange={(e) => setSettings({ ...settings, requireBothChannels: e.target.checked })}
            className="mt-0.5 rounded border-slate-300"
          />
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Require Both OTPs
            </div>
            <div className="text-[11px] text-slate-500">
              Lazima code zote mbili zithibitishwe zikiwa ON.
            </div>
          </div>
        </label>

        <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-[#060B16] cursor-pointer">
          <input
            type="checkbox"
            checked={settings.loginAlertWhatsappEnabled}
            onChange={(e) =>
              setSettings({ ...settings, loginAlertWhatsappEnabled: e.target.checked })
            }
            className="mt-0.5 rounded border-slate-300"
          />
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              WhatsApp Login Alerts
            </div>
            <div className="text-[11px] text-slate-500">
              Arifa za usalama kila admin anapoingia.
            </div>
          </div>
        </label>

        <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-[#060B16] cursor-pointer">
          <input
            type="checkbox"
            checked={settings.loginAlertEmailEnabled}
            onChange={(e) =>
              setSettings({ ...settings, loginAlertEmailEnabled: e.target.checked })
            }
            className="mt-0.5 rounded border-slate-300"
          />
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Email Login Alerts
            </div>
            <div className="text-[11px] text-slate-500">
              Arifa ya barua pepe pamoja na IP &amp; kifaa.
            </div>
          </div>
        </label>

        <div className="grid grid-cols-2 gap-2 p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-[#060B16]">
          <div>
            <label className="block text-[10px] font-semibold text-slate-500 mb-1">
              Expiry (min)
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={settings.otpExpiryMinutes}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  otpExpiryMinutes: Math.max(1, Math.min(30, Number(e.target.value) || 5)),
                })
              }
              className="w-full px-2 py-1 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-slate-500 mb-1">
              Resend (sec)
            </label>
            <input
              type="number"
              min={20}
              max={300}
              value={settings.resendCooldownSec}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  resendCooldownSec: Math.max(20, Math.min(300, Number(e.target.value) || 60)),
                })
              }
              className="w-full px-2 py-1 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
            />
          </div>
        </div>
      </div>

      {/* Encrypted Destinations & Backups */}
      <div className="grid md:grid-cols-3 gap-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>Primary WhatsApp</span>
            <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
              {settings.primaryWhatsappMasked || 'Not set'}
            </span>
          </div>
          <input
            type="tel"
            value={primaryWhatsappInput}
            onChange={(e) => setPrimaryWhatsappInput(e.target.value)}
            placeholder="0750012345 (empty = keep)"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>Backup WhatsApp</span>
            <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
              {settings.backupWhatsappMasked || 'Not set'}
            </span>
          </div>
          <input
            type="tel"
            value={backupWhatsappInput}
            onChange={(e) => setBackupWhatsappInput(e.target.value)}
            placeholder="Backup number (empty = keep)"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>Backup Email</span>
            <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
              {settings.backupEmailMasked || 'Not set'}
            </span>
          </div>
          <input
            type="email"
            value={backupEmailInput}
            onChange={(e) => setBackupEmailInput(e.target.value)}
            placeholder="Backup email (empty = keep)"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
          />
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold disabled:opacity-50"
        >
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>Save MFA &amp; Backup Settings</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="tel"
            value={testPhoneInput}
            onChange={(e) => setTestPhoneInput(e.target.value)}
            placeholder="Test phone (optional)"
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] w-44"
          />
          <button
            type="button"
            onClick={() => void handleTestNextSms('sms')}
            disabled={testing}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-white text-xs font-semibold disabled:opacity-50 ${
              testModeInput
                ? 'border-amber-400 bg-amber-600 hover:bg-amber-700'
                : 'border-emerald-300 dark:border-emerald-700/60 bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{testModeInput ? 'Test SMS (Dry-run)' : 'Test SMS OTP (Live)'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleTestNextSms('whatsapp')}
            disabled={testing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] text-slate-700 dark:text-slate-300 text-xs font-semibold disabled:opacity-50"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>Test WhatsApp</span>
          </button>
        </div>
      </div>

      {/* Tabbed History: Live NextSMS Logs & Local OTP Delivery Logs */}
      <div className="border-t border-slate-200 dark:border-white/10 pt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setHistoryTab('remote')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                historyTab === 'remote'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-slate-50 dark:bg-[#060B16] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>
                Historia ya NextSMS ({dashboard?.remoteLogs.items.length ?? 0})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setHistoryTab('local')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                historyTab === 'local'
                  ? 'bg-[#0B57D0] text-white border-[#0B57D0]'
                  : 'bg-slate-50 dark:bg-[#060B16] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>OTP Logs ({logs.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {historyTab === 'remote' && (
              <>
                <input
                  type="date"
                  value={filterFromDate}
                  onChange={(e) => setFilterFromDate(e.target.value)}
                  className="px-2 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                  title="Kuanzia tarehe"
                />
                <input
                  type="date"
                  value={filterToDate}
                  onChange={(e) => setFilterToDate(e.target.value)}
                  className="px-2 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16]"
                  title="Hadi tarehe"
                />
              </>
            )}
            <button
              type="button"
              onClick={() => void handleRefreshLogs()}
              disabled={refreshingLogs || loadingDashboard}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B57D0] hover:text-blue-500 disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3 h-3 ${refreshingLogs || loadingDashboard ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
          </div>
        </div>

        {historyTab === 'remote' ? (
          loadingDashboard && !dashboard ? (
            <div className="flex items-center gap-2 text-xs text-slate-500 py-3">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
              <span>Inapakia historia ya SMS kutoka NextSMS API...</span>
            </div>
          ) : !dashboard?.remoteLogs.ok ? (
            <div className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#060B16] p-3 text-xs text-slate-600 dark:text-slate-300">
              {dashboard?.remoteLogs.errorSummary ||
                'Weka API Token au Username/Password ya NextSMS kuona historia ya SMS na credits zilizotumika.'}
            </div>
          ) : dashboard.remoteLogs.items.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              Hakuna ujumbe uliopatikana kutoka NextSMS ({dashboard.remoteLogs.endpointUsed || 'logs'}).
            </p>
          ) : (
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-left text-[11px]">
                <thead className="text-slate-500 border-b border-slate-200 dark:border-white/10">
                  <tr>
                    <th className="py-1.5 pr-3">Sender ID</th>
                    <th className="py-1.5 pr-3">Destination</th>
                    <th className="py-1.5 pr-3">Status</th>
                    <th className="py-1.5 pr-3">Credits</th>
                    <th className="py-1.5 pr-3">Ujumbe (OTP imefichwa)</th>
                    <th className="py-1.5">Muda</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {dashboard.remoteLogs.items.map((item, idx) => {
                    const g = item.statusGroup.toUpperCase();
                    const isOk = g.includes('DELIVER') || g.includes('ACCEPT') || g.includes('SENT');
                    const isFail = g.includes('REJECT') || g.includes('UNDELIV') || g.includes('FAIL');
                    return (
                      <tr key={item.messageId || `rem-${idx}`}>
                        <td className="py-1.5 pr-3 font-mono font-semibold text-slate-800 dark:text-slate-200">
                          {item.from}
                        </td>
                        <td className="py-1.5 pr-3 font-mono">{item.toMasked}</td>
                        <td className="py-1.5 pr-3">
                          <span
                            className={`font-semibold ${
                              isOk
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : isFail
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-600 dark:text-amber-400'
                            }`}
                            title={item.statusDescription || item.statusName}
                          >
                            {item.statusName || item.statusGroup}
                          </span>
                        </td>
                        <td className="py-1.5 pr-3 font-mono font-semibold text-blue-600 dark:text-blue-400">
                          {isFail ? '0' : item.smsCount}
                        </td>
                        <td className="py-1.5 pr-3 text-slate-500 truncate max-w-[240px]">
                          {item.textPreview || item.statusDescription || '—'}
                        </td>
                        <td className="py-1.5 text-slate-400 whitespace-nowrap">
                          {(() => {
                            const d = item.sentAt ? new Date(item.sentAt) : null;
                            return d && !Number.isNaN(d.getTime()) ? d.toLocaleString() : '—';
                          })()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : logs.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">Hakuna kumbukumbu za utumaji wa OTP bado.</p>
        ) : (
          <div className="overflow-x-auto max-h-72">
            <table className="w-full text-left text-[11px]">
              <thead className="text-slate-500 border-b border-slate-200 dark:border-white/10">
                <tr>
                  <th className="py-1.5 pr-3">Channel</th>
                  <th className="py-1.5 pr-3">Destination</th>
                  <th className="py-1.5 pr-3">Purpose</th>
                  <th className="py-1.5 pr-3">Credits</th>
                  <th className="py-1.5 pr-3">Status</th>
                  <th className="py-1.5 pr-3">Detail</th>
                  <th className="py-1.5">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-1.5 pr-3 font-medium">
                      {log.provider === 'nextsms_sms'
                        ? log.senderId
                          ? `SMS (${log.senderId})`
                          : 'SMS'
                        : log.provider === 'nextsms_whatsapp'
                          ? 'WhatsApp'
                          : 'Email'}
                      {log.isTest ? ' (test)' : ''}
                    </td>
                    <td className="py-1.5 pr-3 font-mono">{log.destinationMasked}</td>
                    <td className="py-1.5 pr-3 text-slate-500">{log.purpose}</td>
                    <td className="py-1.5 pr-3 font-mono text-blue-600 dark:text-blue-400">
                      {log.provider === 'nextsms_sms' && !log.isTest && log.status !== 'failed'
                        ? log.smsCount || 1
                        : '—'}
                    </td>
                    <td className="py-1.5 pr-3">
                      <span
                        className={`font-semibold ${
                          log.status === 'delivered' || log.status === 'read' || log.status === 'sent'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : log.status === 'failed'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="py-1.5 pr-3 text-slate-500 truncate max-w-[220px]">
                      {log.errorSummary || log.errorCode || '—'}
                    </td>
                    <td className="py-1.5 text-slate-400 whitespace-nowrap">
                      {(() => {
                        const d = log.createdAt ? new Date(log.createdAt) : null;
                        return d && !Number.isNaN(d.getTime()) ? d.toLocaleString() : '—';
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
