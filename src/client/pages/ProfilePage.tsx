import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Coins,
  Eye,
  EyeOff,
  FolderGit2,
  KeyRound,
  Loader2,
  Mail,
  Menu,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
  User as UserIcon,
} from 'lucide-react';
import type { PlanTier, UserProfile } from '../../shared/types/models.ts';
import {
  AVATAR_PRESETS,
  UserAvatar,
  renderPresetSvgArtwork,
} from '../components/UserAvatar.tsx';
import {
  changeUserPasswordApi,
  fetchUserProfileApi,
  updateUserProfileApi,
  type VerifiedPublicUserDTO,
} from '../services/platformApi.ts';

interface ProfilePageProps {
  profile: UserProfile;
  totalProjects?: number;
  totalTokensUsed?: number;
  onSaveProfile: (next: UserProfile) => void;
  onOpenMobileMenu: () => void;
}

function mergeDtoIntoProfile(prev: UserProfile, dto: VerifiedPublicUserDTO): UserProfile {
  return {
    ...prev,
    id: dto.uid || prev.id,
    email: dto.email || prev.email,
    fullName: dto.fullName || prev.fullName,
    workspaceName: dto.workspaceName || prev.workspaceName,
    region: dto.region || prev.region,
    planTier: (dto.planTier as PlanTier) || prev.planTier,
    monthlyCreditsLimit: dto.monthlyCreditsLimit ?? prev.monthlyCreditsLimit,
    topUpCredits: dto.topUpCredits ?? prev.topUpCredits,
    creditsBalance: dto.creditsBalance ?? prev.creditsBalance,
    templatesEnabled:
      typeof dto.templatesEnabled === 'boolean' ? dto.templatesEnabled : prev.templatesEnabled,
    role: dto.role || prev.role,
    avatarUrl: dto.avatarUrl !== undefined ? dto.avatarUrl : prev.avatarUrl,
    authProviders: dto.authProviders ?? prev.authProviders,
    hasPassword: dto.hasPassword ?? prev.hasPassword,
    emailVerified: dto.emailVerified ?? prev.emailVerified,
    githubUsername:
      dto.githubUsername !== undefined ? dto.githubUsername : prev.githubUsername,
    status: dto.status || prev.status,
    createdAt: dto.createdAt || prev.createdAt,
  };
}

async function resizeAvatarImageToDataUrl(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Please upload a PNG, JPG, or WebP image file.');
  }
  if (file.size > 6 * 1024 * 1024) {
    throw new Error('Selected photo is too large (max 6 MB before optimization).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the selected image.'));
    };
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid or corrupted image file.'));
    el.src = dataUrl;
  });

  const targetSize = 256;
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable for image processing.');
  }

  const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - minSide) / 2));
  const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - minSide) / 2));

  ctx.clearRect(0, 0, targetSize, targetSize);
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);

  const webp = canvas.toDataURL('image/webp', 0.88);
  if (webp.startsWith('data:image/webp;base64,')) {
    return webp;
  }
  return canvas.toDataURL('image/jpeg', 0.88);
}

function formatProviderLabel(provider: string): string {
  const lower = provider.toLowerCase();
  if (lower === 'google') return 'Google';
  if (lower === 'github') return 'GitHub';
  if (lower === 'apple') return 'Apple';
  if (lower === 'email') return 'Email & Password';
  return provider;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  profile,
  totalProjects = 0,
  totalTokensUsed = 0,
  onSaveProfile,
  onOpenMobileMenu,
}) => {
  const [form, setForm] = useState<UserProfile>(profile);
  const [serverProjectsCount, setServerProjectsCount] = useState<number | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(true);

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const profileRef = useRef(profile);
  const onSaveProfileRef = useRef(onSaveProfile);

  useEffect(() => {
    profileRef.current = profile;
    onSaveProfileRef.current = onSaveProfile;
  }, [profile, onSaveProfile]);

  useEffect(() => {
    setForm(profile);
  }, [profile]);

  useEffect(() => {
    let cancelled = false;
    setLoadingDetails(true);
    fetchUserProfileApi()
      .then(({ user, projectsCount }) => {
        if (cancelled) return;
        setServerProjectsCount(projectsCount);
        const merged = mergeDtoIntoProfile(profileRef.current, user);
        setForm(merged);
        onSaveProfileRef.current(merged);
      })
      .catch(() => {
        // Keep hydrated local/session profile if offline or token expired
      })
      .finally(() => {
        if (!cancelled) setLoadingDetails(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const persistAvatarChange = async (nextAvatarUrl: string | null) => {
    if (savingAvatar) return;
    setProfileError(null);
    setProfileMessage(null);
    setSavingAvatar(true);
    const previousAvatar = form.avatarUrl ?? null;
    setForm((prev) => ({ ...prev, avatarUrl: nextAvatarUrl }));
    try {
      const updatedDto = await updateUserProfileApi({ avatarUrl: nextAvatarUrl });
      const merged = mergeDtoIntoProfile(form, updatedDto);
      setForm(merged);
      onSaveProfile(merged);
      setProfileMessage(
        nextAvatarUrl ? 'Profile avatar updated and saved.' : 'Avatar reset to initials.'
      );
    } catch (err) {
      setForm((prev) => ({ ...prev, avatarUrl: previousAvatar }));
      setProfileError(
        err instanceof Error ? err.message : 'Failed to update profile avatar.'
      );
    } finally {
      setSavingAvatar(false);
    }
  };

  const handlePhotoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProfileError(null);
    setProfileMessage(null);
    setSavingAvatar(true);
    try {
      const optimizedDataUrl = await resizeAvatarImageToDataUrl(file);
      const updatedDto = await updateUserProfileApi({ avatarUrl: optimizedDataUrl });
      const merged = mergeDtoIntoProfile(form, updatedDto);
      setForm(merged);
      onSaveProfile(merged);
      setProfileMessage('Profile photo uploaded and saved to your account.');
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Failed to upload profile photo.'
      );
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setProfileError(null);
    setProfileMessage(null);
    setSavingProfile(true);
    try {
      const updatedDto = await updateUserProfileApi({
        fullName: form.fullName.trim(),
        workspaceName: form.workspaceName.trim(),
        region: form.region.trim(),
      });
      const merged = mergeDtoIntoProfile(form, updatedDto);
      setForm(merged);
      onSaveProfile(merged);
      setProfileMessage('Account details saved.');
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Failed to save account details.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingPassword) return;
    setPasswordError(null);
    setPasswordMessage(null);

    if (form.hasPassword && !currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await changeUserPasswordApi({
        currentPassword: form.hasPassword ? currentPassword : undefined,
        newPassword,
        confirmPassword,
      });
      const merged = mergeDtoIntoProfile(form, res.user);
      setForm(merged);
      onSaveProfile(merged);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage(res.message);
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : 'Failed to update password.'
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const connectedProviders =
    form.authProviders && form.authProviders.length > 0
      ? form.authProviders
      : form.hasPassword
      ? ['email']
      : [];

  const availableCredits =
    (form.creditsBalance ?? form.monthlyCreditsLimit ?? 30) + (form.topUpCredits ?? 0);

  const memberSince = form.createdAt
    ? new Date(form.createdAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : 'Active';

  return (
    <div className="flex-1 flex flex-col min-h-full bg-slate-50 dark:bg-[#050B1A]">
      <header className="h-14 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#070E21] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300"
            aria-label="Open menu"
          >
            <Menu className="w-4 h-4" />
          </button>
          <h1 className="text-base font-bold text-slate-900 dark:text-white">
            Account &amp; Profile
          </h1>
        </div>
        {loadingDetails && (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B57D0]" />
            <span>Syncing account...</span>
          </span>
        )}
      </header>

      <main className="max-w-4xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
        {/* Account Overview Summary */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#081026] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center gap-4 min-w-0">
              <div className="relative shrink-0">
                <UserAvatar
                  name={form.fullName}
                  avatarUrl={form.avatarUrl}
                  sizeClass="w-16 h-16"
                  textClass="text-lg"
                  className="ring-2 ring-[#0B57D0]/25"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={savingAvatar}
                  title="Upload new photo"
                  className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#0B57D0] hover:bg-blue-600 text-white flex items-center justify-center shadow-md border-2 border-white dark:border-[#081026] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {savingAvatar ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                    {form.fullName}
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#0B57D0]/10 text-[#0B57D0] dark:bg-[#0B57D0]/20 dark:text-[#60A5FA]">
                    {form.planTier}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                    {form.status === 'suspended' ? 'Suspended' : 'Active'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1 truncate">
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    {form.email}
                  </span>
                  {form.emailVerified && (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Verified
                    </span>
                  )}
                  {form.githubUsername && (
                    <span className="text-slate-500 dark:text-slate-400">
                      · GitHub @{form.githubUsername}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {connectedProviders.map((prov) => (
                <span
                  key={prov}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#060D1E] text-[11px] font-medium text-slate-700 dark:text-slate-200"
                >
                  {formatProviderLabel(prov)}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#060D1E] p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Coins className="w-3.5 h-3.5 text-orange-500" />
                <span>Available Credits</span>
              </div>
              <div className="mt-1 text-base font-bold text-slate-900 dark:text-white tabular-nums">
                {availableCredits.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Monthly limit: {(form.monthlyCreditsLimit ?? 30).toLocaleString()}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#060D1E] p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <FolderGit2 className="w-3.5 h-3.5 text-[#0B57D0]" />
                <span>Projects</span>
              </div>
              <div className="mt-1 text-base font-bold text-slate-900 dark:text-white tabular-nums">
                {Math.max(totalProjects, serverProjectsCount ?? 0)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {totalTokensUsed.toLocaleString()} tokens used
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#060D1E] p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <UserIcon className="w-3.5 h-3.5 text-emerald-500" />
                <span>Account Role</span>
              </div>
              <div className="mt-1 text-base font-bold text-slate-900 dark:text-white capitalize">
                {form.role || 'user'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate" title={form.id}>
                ID: {form.id}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#060D1E] p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Calendar className="w-3.5 h-3.5 text-violet-500" />
                <span>Member Since</span>
              </div>
              <div className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                {memberSince}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {form.region}
              </div>
            </div>
          </div>
        </section>

        {/* Avatar Picker & Photo Upload */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#081026] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#0B57D0]" />
                <span>Profile Avatar &amp; Photo</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Choose a built-in builder avatar or upload your own PNG, JPG, or WebP photo.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handlePhotoFileSelected}
                className="hidden"
              />
              <button
                type="button"
                disabled={savingAvatar}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {savingAvatar ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>Upload New Photo</span>
              </button>

              {form.avatarUrl && (
                <button
                  type="button"
                  disabled={savingAvatar}
                  onClick={() => persistAvatarChange(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Use Initials</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-8 gap-3 pt-1">
            {AVATAR_PRESETS.map((preset) => {
              const presetValue = `preset:${preset.id}`;
              const isSelected = form.avatarUrl === presetValue;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={savingAvatar}
                  onClick={() => persistAvatarChange(presetValue)}
                  className={`group flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-all cursor-pointer disabled:opacity-60 ${
                    isSelected
                      ? 'border-[#0B57D0] bg-blue-50/70 dark:bg-[#0B57D0]/15 ring-2 ring-[#0B57D0]/30'
                      : 'border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600 bg-slate-50/50 dark:bg-[#060D1E]'
                  }`}
                >
                  <div
                    className={`w-11 h-11 rounded-full bg-gradient-to-br ${preset.gradient} overflow-hidden flex items-center justify-center shadow-sm`}
                  >
                    {renderPresetSvgArtwork(preset)}
                  </div>
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Account Details Form */}
        <form
          onSubmit={handleProfileSubmit}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#081026] p-6 space-y-5"
        >
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Account &amp; Workspace Details
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Update your display name, workspace name, and primary region.
            </p>
          </div>

          {profileError && (
            <div className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{profileError}</span>
            </div>
          )}

          {profileMessage && (
            <div className="rounded-xl border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2.5 flex items-start gap-2 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{profileMessage}</span>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Full Name
              </label>
              <input
                required
                minLength={2}
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#060D1E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Email Address (Primary Account Email)
              </label>
              <input
                readOnly
                type="email"
                value={form.email}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-100/80 dark:bg-[#050A17] text-slate-600 dark:text-slate-300 cursor-not-allowed"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Workspace Name
              </label>
              <input
                required
                minLength={2}
                value={form.workspaceName}
                onChange={(e) => setForm({ ...form, workspaceName: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#060D1E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Primary Market / Region
              </label>
              <input
                value={form.region}
                onChange={(e) => setForm({ ...form, region: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#060D1E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {savingProfile ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>Save Account Details</span>
            </button>
          </div>
        </form>

        {/* Change / Set Password */}
        <form
          onSubmit={handleChangePassword}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#081026] p-6 space-y-4"
        >
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-orange-500" />
              <span>{form.hasPassword ? 'Change Password' : 'Set Account Password'}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {form.hasPassword
                ? 'Update your Selvix AI Builder login password.'
                : 'You signed in via Google or GitHub. Set a password if you would also like to sign in with your email and password.'}
            </p>
          </div>

          {passwordError && (
            <div className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{passwordError}</span>
            </div>
          )}

          {passwordMessage && (
            <div className="rounded-xl border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2.5 flex items-start gap-2 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{passwordMessage}</span>
            </div>
          )}

          {form.hasPassword && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Current Password
              </label>
              <div className="relative">
                <input
                  type={showCurrentPassword ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Enter your current password"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#060D1E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  aria-label={showCurrentPassword ? 'Hide password' : 'Show password'}
                >
                  {showCurrentPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                New Password (min 6 characters)
              </label>
              <div className="relative">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Enter new password"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#060D1E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                >
                  {showNewPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Confirm New Password
              </label>
              <input
                type={showNewPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="Re-enter new password"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#060D1E] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0B57D0]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end pt-1">
            <button
              type="submit"
              disabled={savingPassword}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-blue-600 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              {savingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{form.hasPassword ? 'Update Password' : 'Set Password'}</span>
            </button>
          </div>
        </form>
      </main>
    </div>
  );
};
