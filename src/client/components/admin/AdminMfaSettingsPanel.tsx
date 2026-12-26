import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import {
  fetchAdminMfaSettings,
  fetchOtpDeliveryLogs,
  testNextSmsDispatch,
  updateAdminMfaSettings,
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
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [refreshingLogs, setRefreshingLogs] = useState(false);

  const [settings, setSettings] = useState<AdminMfaSettingsDTO | null>(null);
  const [nextsms, setNextsms] = useState<NextSmsConfigStatusDTO | null>(null);
  const [logs, setLogs] = useState<OtpDeliveryLogDTO[]>([]);

  // Form inputs (never pre-populate unmasked secrets/phones)
  const [primaryWhatsappInput, setPrimaryWhatsappInput] = useState('');
  const [backupWhatsappInput, setBackupWhatsappInput] = useState('');
  const [backupEmailInput, setBackupEmailInput] = useState('');
  const [testPhoneInput, setTestPhoneInput] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [mfaRes, logsRes] = await Promise.all([
        fetchAdminMfaSettings(token),
        fetchOtpDeliveryLogs(token, 25),
      ]);
      setSettings(mfaRes.settings);
      setNextsms(mfaRes.nextsms);
      setLogs(logsRes.logs || []);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Failed to load MFA settings.');
    } finally {
      setLoading(false);
    }
  }, [token, onNotify]);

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

  const handleTestNextSms = async () => {
    if (testing) return;
    setTesting(true);
    try {
      const res = await testNextSmsDispatch(token, testPhoneInput.trim() || undefined);
      if (res.ok) {
        onNotify('ok', `NextSMS test imefanikiwa kwenda ${res.maskedPhone} (${res.status}).`);
      } else {
        onNotify(
          'err',
          `NextSMS test imeshindwa (${res.errorCode || 'ERR'}): ${res.errorSummary || 'Angalia NEXTSMS secrets.'}`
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

  if (loading || !settings) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 flex items-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-[#0B57D0]" />
        <span>Inapakia mipangilio ya NextSMS WhatsApp OTP &amp; Dual-Channel MFA...</span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-5">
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
          {nextsms?.configured ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50">
              <CheckCircle2 className="w-3.5 h-3.5" />
              NextSMS Connected
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50">
              <AlertTriangle className="w-3.5 h-3.5" />
              NextSMS Secrets Missing
            </span>
          )}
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

      {/* Toggles Grid */}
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
              WhatsApp OTP (NextSMS)
            </div>
            <div className="text-[11px] text-slate-500">
              Tuma code kwenye WhatsApp kupitia NextSMS v2.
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
            onClick={() => void handleTestNextSms()}
            disabled={testing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 text-xs font-semibold disabled:opacity-50"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>Test NextSMS</span>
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
                      {log.provider === 'nextsms_whatsapp' ? 'WhatsApp' : 'Email'}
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
                    <td className="py-1.5 pr-3 text-slate-500 truncate max-w-[180px]">
                      {log.errorSummary || log.errorCode || '—'}
                    </td>
                    <td className="py-1.5 text-slate-400 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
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
