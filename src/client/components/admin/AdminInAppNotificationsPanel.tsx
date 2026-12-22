import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  Image as ImageIcon,
  Loader2,
  Music,
  Play,
  Search,
  Send,
  Trash2,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AdminEmailRecipientSummary,
  AdminNotificationRecordDTO,
  NotificationSoundSettingsDTO,
} from '../../../shared/types/models.ts';
import {
  deleteAdminInAppNotificationApi,
  fetchAdminInAppNotifications,
  removeAdminNotificationRingtoneApi,
  sendAdminInAppNotificationApi,
  updateAdminNotificationSoundApi,
  uploadAdminNotificationImageApi,
  uploadAdminNotificationRingtoneApi,
} from '../../services/adminApi.ts';
import { playNotificationSound } from '../../services/notificationSound.ts';

interface AdminInAppNotificationsPanelProps {
  token: string;
  canEdit: boolean;
  onNotify: (kind: 'ok' | 'err', text: string) => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Imeshindwa kusoma faili.'));
    reader.readAsDataURL(file);
  });
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const AdminInAppNotificationsPanel: React.FC<AdminInAppNotificationsPanelProps> = ({
  token,
  canEdit,
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [soundSettings, setSoundSettings] = useState<NotificationSoundSettingsDTO>({
    soundEnabled: true,
    ringtoneAssetId: null,
    ringtoneName: null,
    ringtoneMimeType: null,
    ringtoneUrl: null,
  });
  const [notifications, setNotifications] = useState<AdminNotificationRecordDTO[]>([]);
  const [usersPool, setUsersPool] = useState<AdminEmailRecipientSummary[]>([]);

  const [togglingSound, setTogglingSound] = useState(false);
  const [uploadingRingtone, setUploadingRingtone] = useState(false);
  const [removingRingtone, setRemovingRingtone] = useState(false);
  const [testingSound, setTestingSound] = useState(false);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');
  const [targetMode, setTargetMode] = useState<'all' | 'selected'>('all');
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const ringtoneInputRef = useRef<HTMLInputElement | null>(null);
  const onNotifyRef = useRef(onNotify);
  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminInAppNotifications(token);
      setSoundSettings(data.soundSettings);
      setNotifications(data.notifications);
      setUsersPool(data.users);
    } catch (err) {
      onNotifyRef.current(
        'err',
        err instanceof Error ? err.message : 'Imeshindwa kupakia in-app notifications.'
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return usersPool;
    return usersPool.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
    );
  }, [usersPool, userSearch]);

  const toggleUserSelection = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleToggleSound = async () => {
    if (!canEdit) return;
    setTogglingSound(true);
    try {
      const next = await updateAdminNotificationSoundApi(token, !soundSettings.soundEnabled);
      setSoundSettings(next);
      onNotify(
        'ok',
        next.soundEnabled
          ? 'Sauti ya notification imewashwa kwa watumiaji wote.'
          : 'Sauti ya notification imezimwa.'
      );
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Imeshindwa kubadili mipangilio ya sauti.');
    } finally {
      setTogglingSound(false);
    }
  };

  const handleRingtoneUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canEdit) return;
    if (file.size > 2.5 * 1024 * 1024) {
      onNotify('err', 'Ukubwa wa ringtone usizidi 2.5 MB.');
      return;
    }
    setUploadingRingtone(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const next = await uploadAdminNotificationRingtoneApi(token, {
        dataUrl,
        mimeType: file.type || 'audio/mpeg',
        fileName: file.name,
      });
      setSoundSettings(next);
      onNotify('ok', `Ringtone mpya imepakiwa: ${next.ringtoneName || file.name}`);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Imeshindwa kupakia ringtone.');
    } finally {
      setUploadingRingtone(false);
    }
  };

  const handleRemoveRingtone = async () => {
    if (!canEdit) return;
    setRemovingRingtone(true);
    try {
      const next = await removeAdminNotificationRingtoneApi(token);
      setSoundSettings(next);
      onNotify('ok', 'Ringtone imeondolewa — mfumo umerudi kwenye mlio wa kawaida (default chime).');
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Imeshindwa kuondoa ringtone.');
    } finally {
      setRemovingRingtone(false);
    }
  };

  const handleTestSound = async () => {
    setTestingSound(true);
    try {
      await playNotificationSound(soundSettings.ringtoneUrl, { queueOnAutoplayBlock: false });
    } finally {
      setTimeout(() => setTestingSound(false), 500);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canEdit) return;
    if (file.size > 3 * 1024 * 1024) {
      onNotify('err', 'Ukubwa wa picha usizidi 3 MB.');
      return;
    }
    setUploadingImage(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const saved = await uploadAdminNotificationImageApi(token, {
        dataUrl,
        mimeType: file.type || 'image/png',
        fileName: file.name,
      });
      setImageUrl(saved.url);
      onNotify('ok', 'Picha ya notification imepakiwa vizuri.');
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Imeshindwa kupakia picha.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!title.trim() || !message.trim()) {
      onNotify('err', 'Tafadhali jaza kichwa (title) na ujumbe (message).');
      return;
    }
    if (targetMode === 'selected' && selectedUids.length === 0) {
      onNotify('err', 'Chagua angalau mtumiaji mmoja.');
      return;
    }
    setSending(true);
    try {
      const res = await sendAdminInAppNotificationApi(token, {
        title: title.trim(),
        message: message.trim(),
        imageUrl: imageUrl.trim() || null,
        ctaLabel: ctaLabel.trim() || null,
        ctaUrl: ctaUrl.trim() || null,
        targetMode,
        targetUids: targetMode === 'selected' ? selectedUids : [],
      });
      setNotifications(res.notifications);
      setSoundSettings(res.soundSettings);
      setUsersPool(res.users);
      setTitle('');
      setMessage('');
      setImageUrl('');
      setCtaLabel('');
      setCtaUrl('');
      setSelectedUids([]);
      onNotify(
        'ok',
        targetMode === 'all'
          ? `Notification imetumwa kwa watumiaji wote (${res.record.recipientCount})!`
          : `Notification imetumwa kwa watumiaji ${res.record.recipientCount} waliochaguliwa!`
      );
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Imeshindwa kutuma notification.');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteSent = async (id: string) => {
    if (!canEdit) return;
    setDeletingId(id);
    try {
      const res = await deleteAdminInAppNotificationApi(token, id);
      setNotifications(res.notifications);
      onNotify('ok', 'Notification imefutwa.');
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Imeshindwa kufuta notification.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Bell className="w-6 h-6 text-[#0B57D0]" />
            <span>In-App Notifications &amp; Sound Control</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Tuma notification za ndani ya mfumo (kama Lovable) pamoja na picha kwa mtumiaji mmoja mmoja au watumiaji wote, washa/zima sauti, na pakia ringtone yako mpya.
          </p>
        </div>

        <button
          type="button"
          onClick={handleTestSound}
          disabled={testingSound}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1322] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
        >
          <Play className="w-3.5 h-3.5 text-[#0B57D0]" />
          <span>{testingSound ? 'Inapiga...' : 'Jaribu Sauti (Test Sound)'}</span>
        </button>
      </div>

      {/* Sound & Ringtone Controls Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                soundSettings.soundEnabled
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'bg-slate-100 dark:bg-white/10 text-slate-500'
              }`}
            >
              {soundSettings.soundEnabled ? (
                <Volume2 className="w-5 h-5" />
              ) : (
                <VolumeX className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Mlio wa Notification &amp; Ringtone (Sound Settings)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {soundSettings.soundEnabled
                  ? 'IMEWASHWA — Watumiaji watasikia sauti pindi wanapopokea notification mpya (pamoja na welcome notification wakijisajili).'
                  : 'IMEZIMWA — Notification zitaingia kimya kimya bila mlio wa sauti.'}
              </p>
            </div>
          </div>

          {canEdit && (
            <button
              type="button"
              disabled={togglingSound}
              onClick={handleToggleSound}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors disabled:opacity-60 ${
                soundSettings.soundEnabled
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 text-white'
              }`}
            >
              {togglingSound ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : soundSettings.soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span>
                {soundSettings.soundEnabled ? 'Sauti: IMEWASHWA (Bonyeza Kuzima)' : 'Sauti: IMEZIMWA (Bonyeza Kuwasha)'}
              </span>
            </button>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
              <Music className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {soundSettings.ringtoneName
                  ? soundSettings.ringtoneName
                  : 'Default Selvix Chime (Mlio wa kawaida)'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {soundSettings.ringtoneUrl
                  ? 'Custom ringtone imehifadhiwa kwenye database (salama hata ukirestart VPS).'
                  : 'Pakia faili la MP3, WAV, OGG, au M4A (max 2.5 MB) ili kutumia ringtone yako mpya.'}
              </div>
            </div>
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={ringtoneInputRef}
                type="file"
                accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/x-m4a,audio/aac,audio/webm,.mp3,.wav,.ogg,.m4a"
                onChange={handleRingtoneUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingRingtone}
                onClick={() => ringtoneInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 text-white text-xs font-semibold transition-colors disabled:opacity-60"
              >
                {uploadingRingtone ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{uploadingRingtone ? 'Inapakia...' : 'Upload Ringtone'}</span>
              </button>

              {soundSettings.ringtoneUrl && (
                <button
                  type="button"
                  disabled={removingRingtone}
                  onClick={handleRemoveRingtone}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold transition-colors disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Ondoa</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Composer + Live Preview Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSend}
          className="xl:col-span-7 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-6 space-y-5"
        >
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-white/10">
            <div className="w-9 h-9 rounded-xl bg-[#0B57D0]/10 text-[#0B57D0] flex items-center justify-center">
              <Send className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Tuma Notification Mpya
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Watumiaji wataiona kwenye kengele (bell badge `1`) na kusikia mlio mara moja.
              </p>
            </div>
          </div>

          {/* Target Audience */}
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Wapokeaji (Recipients)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setTargetMode('all')}
                className={`px-3.5 py-2.5 rounded-xl border text-left transition-colors ${
                  targetMode === 'all'
                    ? 'border-[#0B57D0] bg-blue-50 dark:bg-[#0B57D0]/15 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                }`}
              >
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  <span>Watumiaji Wote ({usersPool.length})</span>
                </div>
                <div className="text-[11px] opacity-75 mt-0.5">
                  Tuma kwa akaunti zote zilizosajiliwa
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTargetMode('selected')}
                className={`px-3.5 py-2.5 rounded-xl border text-left transition-colors ${
                  targetMode === 'selected'
                    ? 'border-[#0B57D0] bg-blue-50 dark:bg-[#0B57D0]/15 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                }`}
              >
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Chagua User Mmoja / Wengi ({selectedUids.length})</span>
                </div>
                <div className="text-[11px] opacity-75 mt-0.5">
                  Tuma kwa watumiaji maalum tu
                </div>
              </button>
            </div>

            {targetMode === 'selected' && (
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070C18] p-3 space-y-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Tafuta jina au email ya user..."
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] text-slate-900 dark:text-white"
                  />
                </div>
                <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5">
                  {filteredUsers.map((u) => {
                    const checked = selectedUids.includes(u.uid);
                    return (
                      <button
                        key={u.uid}
                        type="button"
                        onClick={() => toggleUserSelection(u.uid)}
                        className="w-full flex items-center justify-between gap-2 px-2 py-2 text-left hover:bg-slate-100/70 dark:hover:bg-white/5 rounded-lg"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {u.fullName || u.email}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {u.email}
                          </div>
                        </div>
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-[#0B57D0] border-[#0B57D0] text-white'
                              : 'border-slate-300 dark:border-white/20'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                      </button>
                    );
                  })}
                  {filteredUsers.length === 0 && (
                    <div className="py-4 text-center text-xs text-slate-400">
                      Hakuna mtumiaji aliyepatikana.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Title */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Kichwa cha Notification (Title)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Mfano: Kipengele kipya cha Subdomain kimezinduliwa!"
              maxLength={140}
              disabled={!canEdit || sending}
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070C18] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
            />
          </div>

          {/* Message */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Ujumbe Kamili (Message)
            </label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={4}
              placeholder="Andika ujumbe unaotaka user ausome akifungua notification..."
              maxLength={3000}
              disabled={!canEdit || sending}
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070C18] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
            />
          </div>

          {/* Image Upload */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Picha ya Notification (Hiari / Optional — kama Lovable)
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleImageUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={!canEdit || uploadingImage}
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070C18] hover:bg-slate-100 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-60"
              >
                {uploadingImage ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ImageIcon className="w-3.5 h-3.5 text-[#0B57D0]" />
                )}
                <span>{uploadingImage ? 'Inapakia Picha...' : 'Pakia Picha (Upload Image)'}</span>
              </button>

              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="...au weka URL ya picha (https://...)"
                disabled={!canEdit}
                className="flex-1 min-w-[200px] px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070C18] text-slate-900 dark:text-white"
              />

              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="p-2 rounded-lg text-slate-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                  title="Ondoa picha"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Optional CTA */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Kitufe (Button Label — Hiari)
              </label>
              <input
                type="text"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder="Mfano: Jaribu Sasa"
                maxLength={48}
                disabled={!canEdit}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070C18] text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Link ya Kitufe (Button URL — Hiari)
              </label>
              <input
                type="text"
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                placeholder="https://... au /deployments"
                disabled={!canEdit}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#070C18] text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {canEdit && (
            <button
              type="submit"
              disabled={sending || !title.trim() || !message.trim()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-600 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{sending ? 'Inatuma...' : 'Tuma Notification Sasa'}</span>
            </button>
          )}
        </form>

        {/* Right Column: Live Lovable-Style User Preview */}
        <div className="xl:col-span-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#070C18] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Muonekano kwa Mtumiaji (Live Preview)
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span className="relative inline-flex">
                <Bell className="w-4 h-4" />
                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                  1
                </span>
              </span>
              <span>Unread Badge</span>
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] overflow-hidden shadow-lg">
            {imageUrl ? (
              <div className="w-full h-44 bg-slate-100 dark:bg-white/5 overflow-hidden">
                <img
                  src={imageUrl}
                  alt="Notification preview"
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div className="h-24 bg-gradient-to-br from-slate-100 to-slate-200 dark:from-white/5 dark:to-white/[0.02] flex items-center justify-center text-slate-400 text-xs gap-2">
                <ImageIcon className="w-4 h-4" />
                <span>Hakuna picha (unaweza kupakia picha)</span>
              </div>
            )}
            <div className="p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-rose-500">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  <span>Mpya · Sasa hivi</span>
                </span>
                <span className="text-[10px] text-slate-400">Selvix AI</span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                {title.trim() || 'Kichwa cha notification yako kitaonekana hapa'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {message.trim() ||
                  'Ujumbe kamili utaonekana hapa na user ataweza kubonyeza ili ausome wote na kuufuta akimaliza.'}
              </p>
              {ctaUrl.trim() && (
                <div className="pt-2">
                  <span className="inline-flex items-center px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold">
                    {ctaLabel.trim() || 'Fungua Link'}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Sent Notifications History */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1322] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Historia ya Notifications Zilizotumwa ({notifications.length})
          </h2>
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Inapakia...</span>
          </div>
        ) : notifications.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            Bado hakuna notification iliyotumwa. Tuma ya kwanza juu hapa.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/10">
            {notifications.map((item) => (
              <div
                key={item.id}
                className="py-3.5 flex flex-wrap sm:flex-nowrap items-start justify-between gap-4"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt=""
                      className="w-14 h-14 rounded-xl object-cover border border-slate-200 dark:border-white/10 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-500 flex items-center justify-center shrink-0">
                      <Bell className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                        {item.kind === 'welcome'
                          ? 'Welcome Auto'
                          : item.targetMode === 'all'
                          ? 'Watumiaji Wote'
                          : `${item.targetUids.length} User`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                      {item.message}
                    </p>
                    <div className="text-[11px] text-slate-400 mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span>{formatDateTime(item.createdAt)}</span>
                      <span>
                        Imesomwa: <strong className="text-slate-700 dark:text-slate-200">{item.readCount}</strong> / {item.recipientCount}
                      </span>
                    </div>
                  </div>
                </div>

                {canEdit && (
                  <button
                    type="button"
                    disabled={deletingId === item.id}
                    onClick={() => handleDeleteSent(item.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors shrink-0 disabled:opacity-50"
                    title="Futa notification"
                  >
                    {deletingId === item.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
