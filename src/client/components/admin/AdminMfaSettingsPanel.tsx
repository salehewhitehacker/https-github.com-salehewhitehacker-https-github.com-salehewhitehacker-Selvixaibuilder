import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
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
  fetchOtpDeliveryLogs,
  testNextSmsDispatch,
  updateAdminMfaSettings,
  updateNextSmsConfig,
  type AdminMfaSettingsDTO,
  type NextSmsConfigStatusDTO,
  type OtpDeliveryLogDTO,
} from '../../services/adminApi.ts';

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
  const [logs, setLogs] = useState<OtpDeliveryLogDTO[]>([]);

  // MFA destination inputs (never pre-populate unmasked phones/emails)
  const [primaryWhatsappInput, setPrimaryWhatsappInput] = useState('');
  const [backupWhatsappInput, setBackupWhatsappInput] = useState('');
  const [backupEmailInput, setBackupEmailInput] = useState('');
  const [testPhoneInput, setTestPhoneInput] = useState('');

  // NextSMS SMS OTP (Sender ID) inputs — works immediately while WhatsApp is pending
  const [smsOtpEnabledInput, setSmsOtpEnabledInput] = useState(false);
  const [smsSenderIdInput, setSmsSenderIdInput] = useState('');
  const [smsLivePathInput, setSmsLivePathInput] = useState('/api/sms/v1/text/single');
  const [smsTestPathInput, setSmsTestPathInput] = useState('/api/sms/v1/test/text/single');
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
    setSmsLivePathInput(cfg.smsLivePath || '/api/sms/v1/text/single');
    setSmsTestPathInput(cfg.smsTestPath || '/api/sms/v1/test/text/single');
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

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [mfaRes, logsRes] = await Promise.all([
        fetchAdminMfaSettings(token),
        fetchOtpDeliveryLogs(token, 25).catch(() => ({ logs: [] as OtpDeliveryLogDTO[] })),
      ]);
      setSettings(mfaRes.settings);
      setNextsms(mfaRes.nextsms);
      hydrateNextSmsForm(mfaRes.nextsms);
      setLogs(Array.isArray(logsRes.logs) ? logsRes.logs : []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load MFA settings.';
      setLoadError(msg);
      onNotifyRef.current('err', msg);
    } finally {
      setLoading(false);
    }
  }, [token, hydrateNextSmsForm]);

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
          `NextSMS ${label} test imefanikiwa kwenda ${res.maskedPhone} (${res.status}).`
        );
      } else {
        onNotify(
          'err',
          `NextSMS ${label} test imeshindwa (${res.errorCode || 'ERR'}): ${res.errorSummary || 'Angalia mipangilio ya NextSMS API.'}`
        );
      }
      const logsRes = await fetchOtpDeliveryLogs(token, 25);
      setLogs(logsRes.logs || []);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'NextSMS test failed.');
    } finally {
      setTesting(false);
    }
  };

  const handleRefreshLogs = async () => {
    setRefreshingLogs(true);
    try {
      const logsRes = await fetchOtpDeliveryLogs(token, 25);
      setLogs(logsRes.logs || []);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to refresh delivery logs.');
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
            Tumia SMS OTP kupitia Sender ID yako iliyoidhinishwa wakati WhatsApp template bado iko <strong>pending</strong>. Ikiwa ON, OTP zote (Admin Login, User Signup/Login/Reset) zitatumwa kwa SMS mara moja kupitia <code className="font-mono">/api/sms/v1/text/single</code>.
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
                placeholder="/api/sms/v1/text/single"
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
                placeholder="/api/sms/v1/test/text/single"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322]"
              />
            </div>
            <div className="space-y-1 md:col-span-2 lg:col-span-4">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                SMS OTP Message Template (lazima iwe na <code className="font-mono">{'{{code}}'}</code>)
              </label>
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700/60 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>Test SMS OTP</span>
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

      {/* Delivery Logs */}
      <div className="border-t border-slate-200 dark:border-white/10 pt-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Recent OTP Delivery &amp; Callback Logs ({logs.length})
          </span>
          <button
            type="button"
            onClick={() => void handleRefreshLogs()}
            disabled={refreshingLogs}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B57D0] hover:text-blue-500 disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${refreshingLogs ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {logs.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">Hakuna kumbukumbu za utumaji wa OTP bado.</p>
        ) : (
          <div className="overflow-x-auto max-h-56">
            <table className="w-full text-left text-[11px]">
              <thead className="text-slate-500 border-b border-slate-200 dark:border-white/10">
                <tr>
                  <th className="py-1.5 pr-3">Channel</th>
                  <th className="py-1.5 pr-3">Destination</th>
                  <th className="py-1.5 pr-3">Purpose</th>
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
                        ? 'SMS'
                        : log.provider === 'nextsms_whatsapp'
                          ? 'WhatsApp'
                          : 'Email'}
                      {log.isTest ? ' (test)' : ''}
                    </td>
                    <td className="py-1.5 pr-3 font-mono">{log.destinationMasked}</td>
                    <td className="py-1.5 pr-3 text-slate-500">{log.purpose}</td>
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
