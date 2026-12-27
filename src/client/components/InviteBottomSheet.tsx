import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Gift,
  Link2,
  Mail,
  MessageCircle,
  QrCode,
  Share2,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { ReferralSummaryDTO } from '../../shared/types/models.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { fetchReferralSummary } from '../services/platformApi.ts';

interface InviteBottomSheetProps {
  open: boolean;
  userId: string;
  userEmail: string;
  onClose: () => void;
}

interface BurstToken {
  id: number;
  text: string;
  dx: number;
  dy: number;
  rot: number;
}

export const InviteBottomSheet: React.FC<InviteBottomSheetProps> = ({
  open,
  userId,
  onClose,
}) => {
  const [summary, setSummary] = useState<ReferralSummaryDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [copied, setCopied] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);
  const [burstTokens, setBurstTokens] = useState<BurstToken[]>([]);

  const [showQr, setShowQr] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    if (!open || !userId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchReferralSummary(userId)
      .then((data) => {
        if (!cancelled) setSummary(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load invite details.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, userId]);

  const inviteUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://selvix.app';
    const code = summary?.code || 'SELVIX';
    return `${origin}/invite/${code}`;
  }, [summary?.code]);

  useEffect(() => {
    if (!showQr || !inviteUrl) return;
    let cancelled = false;

    const buildBrandedQr = async () => {
      const size = 512;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;

      await QRCode.toCanvas(canvas, inviteUrl, {
        width: size,
        margin: 2,
        errorCorrectionLevel: 'H',
        color: { dark: '#06142E', light: '#FFFFFF' },
      });

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        if (!cancelled) setQrDataUrl(canvas.toDataURL('image/png'));
        return;
      }

      const drawRoundedRect = (
        x: number,
        y: number,
        w: number,
        h: number,
        r: number
      ) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
      };

      // White quiet-zone halo so QR scanners always stay reliable around the center emblem
      const outerSize = Math.round(size * 0.255);
      const outerX = Math.round((size - outerSize) / 2);
      const outerY = Math.round((size - outerSize) / 2);
      ctx.save();
      drawRoundedRect(outerX, outerY, outerSize, outerSize, Math.round(outerSize * 0.24));
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#E2E8F0';
      ctx.stroke();
      ctx.restore();

      // Dark navy badge matching the top hero emblem container
      const innerSize = Math.round(size * 0.215);
      const innerX = Math.round((size - innerSize) / 2);
      const innerY = Math.round((size - innerSize) / 2);
      ctx.save();
      drawRoundedRect(innerX, innerY, innerSize, innerSize, Math.round(innerSize * 0.22));
      ctx.fillStyle = '#081228';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#155EEF';
      ctx.stroke();
      ctx.restore();

      // Exact Selvix AI Builder BrandLogo SVG rendered onto the canvas center
      const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 80 80" fill="none">
        <defs>
          <linearGradient id="svx-qr-blue-top" x1="20" y1="8" x2="62" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#38BDF8" />
            <stop offset="48%" stop-color="#2563EB" />
            <stop offset="100%" stop-color="#1E3A8A" />
          </linearGradient>
          <linearGradient id="svx-qr-blue-inner" x1="22" y1="18" x2="54" y2="66" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#60A5FA" />
            <stop offset="100%" stop-color="#1D4ED8" />
          </linearGradient>
          <linearGradient id="svx-qr-orbit" x1="12" y1="62" x2="68" y2="14" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#EA580C" />
            <stop offset="50%" stop-color="#F97316" />
            <stop offset="100%" stop-color="#FDE047" />
          </linearGradient>
        </defs>
        <path d="M27 25H16L12 20M26 32H11M25 39H14L10 44M27 46H17" stroke="#2563EB" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
        <circle cx="11" cy="19" r="3" stroke="#38BDF8" stroke-width="2" fill="#0B152E" />
        <circle cx="9.5" cy="32" r="3" stroke="#38BDF8" stroke-width="2" fill="#0B152E" />
        <circle cx="9" cy="45" r="3" stroke="#2563EB" stroke-width="2" fill="#0B152E" />
        <circle cx="15.5" cy="46" r="2.3" fill="#38BDF8" />
        <path d="M55 19.5C55 14.5 50.8 11 44.5 11H32.5C25.5 11 21 15.2 21 21.2C21 26.8 25.2 30.2 32.8 32L45.5 35C53 36.8 58 40.8 58 48.2C58 55.8 51.8 61.5 42.5 61.5H28.5C23 61.5 19.2 58.6 18.2 54.5" stroke="url(#svx-qr-blue-top)" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M52 20C52 16.6 49 14.5 44.2 14.5H33C28 14.5 24.8 17.4 24.8 21.2C24.8 24.8 27.8 27 33.8 28.4L46.5 31.4" stroke="url(#svx-qr-blue-inner)" stroke-width="3.2" stroke-linecap="round" />
        <path d="M15 57.5C24.5 66 43 62 56.5 47.5C68 35.2 70.5 21 63 14.5" stroke="url(#svx-qr-orbit)" stroke-width="4.4" stroke-linecap="round" />
        <circle cx="63" cy="14.5" r="3.2" fill="#FDBA74" />
      </svg>`;

      const logoDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(logoSvg)}`;
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const logoSize = Math.round(innerSize * 0.78);
          const logoX = Math.round((size - logoSize) / 2);
          const logoY = Math.round((size - logoSize) / 2);
          ctx.drawImage(img, logoX, logoY, logoSize, logoSize);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = logoDataUrl;
      });

      if (!cancelled) {
        setQrDataUrl(canvas.toDataURL('image/png'));
      }
    };

    buildBrandedQr().catch(() => {
      QRCode.toDataURL(inviteUrl, {
        width: 512,
        margin: 2,
        errorCorrectionLevel: 'H',
        color: { dark: '#06142E', light: '#FFFFFF' },
      })
        .then((url) => {
          if (!cancelled) setQrDataUrl(url);
        })
        .catch(() => {});
    });

    return () => {
      cancelled = true;
    };
  }, [showQr, inviteUrl]);

  const triggerToast = (msg: string) => {
    setToastText(msg);
    window.setTimeout(() => {
      setToastText((curr) => (curr === msg ? null : curr));
    }, 2600);
  };

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
    } catch {
      // Fallback hidden textarea copy
      const ta = document.createElement('textarea');
      ta.value = inviteUrl;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }

    setCopied(true);
    triggerToast('Referral link copied successfully!');

    const fragments = [
      summary?.code || 'SLV',
      `+${summary?.settings.referrerRewardCredits ?? 100} credits`,
      '/invite/',
      'selvix.ai',
      inviteUrl.replace(/^https?:\/\//, '').slice(0, 18),
      'Copied!',
    ];
    const now = Date.now();
    setBurstTokens(
      fragments.map((text, idx) => ({
        id: now + idx,
        text,
        dx: (idx % 2 === 0 ? -1 : 1) * (24 + idx * 14),
        dy: -(36 + idx * 16),
        rot: (idx % 2 === 0 ? -1 : 1) * (6 + idx * 3),
      }))
    );

    window.setTimeout(() => setBurstTokens([]), 1000);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleNativeShare = async () => {
    const reward = summary?.settings.referrerRewardCredits ?? 100;
    const shareText = `Build AI apps with SELVIX AI Builder. Sign up with my invite link and start using AI so we both earn ${reward} free credits: ${inviteUrl}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'SELVIX AI — Invite Friends. Earn Rewards.',
          text: shareText,
          url: inviteUrl,
        });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }
    await handleCopyInvite();
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `selvix-invite-${summary?.code || 'code'}.png`;
    a.click();
  };

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 110 || info.velocity.y > 600) {
      onClose();
    }
  };

  const rewardCredits = summary?.settings.referrerRewardCredits ?? 100;
  const inviteeBonus = summary?.settings.inviteeBonusCredits ?? 100;
  const offerEnabled = summary?.settings.enabled ?? true;
  const requireFirstAiUse = summary?.settings.requireFirstAiUse ?? true;

  const encodedUrl = encodeURIComponent(inviteUrl);
  const encodedShareMsg = encodeURIComponent(
    `Join SELVIX AI Builder and start creating apps! Sign up using my link: ${inviteUrl}`
  );

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invite-sheet-title"
        >
          {/* Blurred backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#040814]/70 backdrop-blur-md"
          />

          {/* Slide-Up Draggable Bottom Sheet */}
          <motion.div
            initial={{ y: '100%', opacity: 0.85 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.85 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.35 }}
            onDragEnd={handleDragEnd}
            className="relative z-10 w-full max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0B1221] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
          >
            {/* Drag Handle & Close */}
            <div className="pt-3 pb-1 px-5 flex items-center justify-between shrink-0">
              <div className="w-8" />
              <div className="w-11 h-1.5 rounded-full bg-slate-300 dark:bg-white/20 cursor-grab active:cursor-grabbing" />
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                aria-label="Close invite sheet"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 sm:px-6 pb-6 space-y-5">
              {/* Hero Banner with Custom Animated SELVIX Orbital Emblem (No pink flower) */}
              <div className="relative rounded-2xl bg-gradient-to-br from-[#06142E] via-[#0B224D] to-[#11316E] p-5 text-white overflow-hidden border border-[#155EEF]/40">
                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-2.5 min-w-0">
                    {offerEnabled ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-500/20 border border-orange-400/40 text-orange-300 text-[11px] font-semibold">
                        <Gift className="w-3.5 h-3.5" />
                        <span>Earn {rewardCredits} free credits</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-slate-300 text-[11px] font-semibold">
                        <span>Referral offer currently paused</span>
                      </span>
                    )}

                    <h2
                      id="invite-sheet-title"
                      className="font-display text-xl sm:text-2xl font-bold tracking-tight leading-tight"
                    >
                      Invite Friends. Earn Rewards.
                    </h2>
                    <p className="text-xs text-slate-300 leading-relaxed max-w-[270px]">
                      {offerEnabled
                        ? `Share SELVIX AI Builder. Earn ${rewardCredits} bonus credits when your friend joins and starts building with AI.`
                        : 'Share SELVIX AI Builder with your network and track referrals.'}
                    </p>
                  </div>

                  {/* Animated SELVIX Orbital Brand Emblem */}
                  <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
                      className="absolute inset-0 rounded-full border border-dashed border-[#FF9500]/55"
                    />
                    <motion.div
                      animate={{ rotate: -360 }}
                      transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
                      className="absolute inset-2 rounded-full border border-[#155EEF]/70"
                    />
                    <motion.div
                      animate={{ scale: [1, 1.07, 1] }}
                      transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                      className="relative w-14 h-14 rounded-2xl bg-[#081228] border border-white/15 shadow-lg flex items-center justify-center"
                    >
                      <BrandLogo size={36} />
                    </motion.div>
                    <motion.span
                      animate={{ y: [-3, 3, -3], opacity: [0.6, 1, 0.6] }}
                      transition={{ duration: 2.4, repeat: Infinity }}
                      className="absolute -top-0.5 right-2 w-2.5 h-2.5 rounded-full bg-[#FF9500] shadow-sm shadow-orange-500/80"
                    />
                    <motion.span
                      animate={{ y: [3, -3, 3], opacity: [0.6, 1, 0.6] }}
                      transition={{ duration: 3, repeat: Infinity }}
                      className="absolute bottom-1 left-1 w-2 h-2 rounded-full bg-[#60A5FA]"
                    />
                  </div>
                </div>
              </div>

              {/* Toast Feedback */}
              <AnimatePresence>
                {toastText && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    className="rounded-xl border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                  >
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{toastText}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* How It Works */}
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  How it works
                </div>
                <div className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-[#155EEF]/10 text-[#155EEF] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                      <Zap className="w-3.5 h-3.5" />
                    </span>
                    <span>Share your personal SELVIX invite link with friends or teammates</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                      <Users className="w-3.5 h-3.5" />
                    </span>
                    <span>
                      They register and receive{' '}
                      <strong className="font-semibold text-slate-900 dark:text-white">
                        {inviteeBonus} starter credits
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Sparkles className="w-3.5 h-3.5" />
                    </span>
                    <span>
                      You earn{' '}
                      <strong className="font-semibold text-slate-900 dark:text-white">
                        {rewardCredits} credits
                      </strong>{' '}
                      {requireFirstAiUse
                        ? 'as soon as they start using SELVIX AI'
                        : 'when they join'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Referral Link Box with Lovable Copy-Link Burst Animation */}
              <div className="space-y-2 relative">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Your unique referral link</span>
                  <span className="tabular-nums font-medium text-slate-700 dark:text-slate-200">
                    Used by {summary?.stats.totalInvitations ?? 0} users
                  </span>
                </div>

                <div className="relative rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#060B16] p-1.5 pl-3 flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    readOnly
                    value={loading ? 'Generating your invite link...' : inviteUrl}
                    aria-label="Referral invite link"
                    onClick={(e) => (e.currentTarget as HTMLInputElement).select()}
                    className="flex-1 min-w-0 bg-transparent text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none truncate"
                  />

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={handleCopyInvite}
                    disabled={loading}
                    className={`relative px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                      copied
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#06142E] dark:bg-white text-white dark:text-slate-950 hover:bg-[#155EEF] dark:hover:bg-[#155EEF] dark:hover:text-white'
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy link</span>
                      </>
                    )}
                  </motion.button>

                  {/* Playful Lovable Text Fragmentation Duplication Particles */}
                  <div className="pointer-events-none absolute inset-0 overflow-visible flex items-center justify-center">
                    <AnimatePresence>
                      {burstTokens.map((tok) => (
                        <motion.span
                          key={tok.id}
                          initial={{ opacity: 0.95, x: 0, y: 0, scale: 0.85, rotate: 0 }}
                          animate={{
                            opacity: [1, 1, 0],
                            x: tok.dx,
                            y: tok.dy,
                            scale: [0.95, 1.15, 0.78],
                            rotate: tok.rot,
                          }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.85, ease: 'easeOut' }}
                          className="absolute px-2 py-0.5 rounded-md bg-[#155EEF] text-white font-mono text-[10px] font-semibold shadow-md whitespace-nowrap"
                        >
                          {tok.text}
                        </motion.span>
                      ))}
                    </AnimatePresence>
                  </div>
                </div>
              </div>

              {/* Social & QR Sharing Options */}
              <div className="grid grid-cols-5 gap-2">
                <a
                  href={`https://wa.me/?text=${encodedShareMsg}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1526] hover:border-emerald-500/60 text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-500" />
                  <span className="text-[10px] font-medium">WhatsApp</span>
                </a>

                <a
                  href={`https://twitter.com/intent/tweet?text=${encodedShareMsg}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1526] hover:border-[#155EEF]/60 text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <span className="text-sm font-bold leading-none">𝕏</span>
                  <span className="text-[10px] font-medium">X</span>
                </a>

                <a
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1526] hover:border-[#155EEF]/60 text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <span className="text-xs font-extrabold text-[#155EEF] leading-none">in</span>
                  <span className="text-[10px] font-medium">LinkedIn</span>
                </a>

                <a
                  href={`mailto:?subject=${encodeURIComponent(
                    'Invite to SELVIX AI Builder'
                  )}&body=${encodedShareMsg}`}
                  className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1526] hover:border-orange-500/60 text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <Mail className="w-4 h-4 text-orange-500" />
                  <span className="text-[10px] font-medium">Email</span>
                </a>

                <button
                  type="button"
                  onClick={() => setShowQr((v) => !v)}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-xl border transition-colors ${
                    showQr
                      ? 'border-[#155EEF] bg-[#155EEF]/10 text-[#155EEF] dark:text-[#60A5FA]'
                      : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1526] hover:border-[#155EEF]/60 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <QrCode className="w-4 h-4" />
                  <span className="text-[10px] font-medium">QR Code</span>
                </button>
              </div>

              {/* Interactive QR Code Drawer */}
              <AnimatePresence>
                {showQr && qrDataUrl && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1526] p-4 flex items-center gap-4">
                      <img
                        src={qrDataUrl}
                        alt="SELVIX AI Builder Invite QR Code"
                        className="w-28 h-28 rounded-xl bg-white p-1.5 border border-slate-200 shadow-sm shrink-0"
                      />
                      <div className="space-y-2 min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Scan to Join SELVIX AI
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Friends scanning this QR code automatically apply your referral code{' '}
                          <span className="font-mono font-semibold text-[#155EEF]">
                            {summary?.code}
                          </span>
                          .
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleDownloadQr}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#155EEF] text-white text-[11px] font-semibold"
                          >
                            <Download className="w-3 h-3" />
                            <span>Save PNG</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleNativeShare}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                          >
                            <Share2 className="w-3 h-3" />
                            <span>Share</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Full-Width Primary Share Button */}
              <button
                type="button"
                onClick={handleNativeShare}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#155EEF] to-[#0B47C7] hover:from-[#1252D6] hover:to-[#083AA8] text-white text-sm font-semibold shadow-sm flex items-center justify-center gap-2 transition-all"
              >
                <Share2 className="w-4 h-4" />
                <span>Share Invite</span>
              </button>

              {/* Referral Rewards Dashboard Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1526] p-3">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Invitations</div>
                  <div className="text-base font-bold tabular-nums text-slate-900 dark:text-white">
                    {summary?.stats.totalInvitations ?? 0}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1526] p-3">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Successful</div>
                  <div className="text-base font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {summary?.stats.successfulReferrals ?? 0}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1526] p-3">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Pending AI</div>
                  <div className="text-base font-bold tabular-nums text-amber-600 dark:text-amber-400">
                    {summary?.stats.pendingReferrals ?? 0}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1526] p-3">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Earned</div>
                  <div className="text-base font-bold tabular-nums text-[#FF9500]">
                    +{(summary?.stats.earnedCredits ?? 0).toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Referral History */}
              {summary && summary.history.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Referral History
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
                    {summary.history.slice(0, 5).map((item) => (
                      <div
                        key={item.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-white dark:bg-[#090F1E]"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 dark:text-slate-100 truncate">
                            {item.referredEmail}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {new Date(item.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize shrink-0 ${
                            item.status === 'rewarded'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : item.status === 'blocked'
                              ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {item.status === 'rewarded'
                            ? `+${item.rewardCredits} credits`
                            : item.status === 'pending'
                            ? 'Awaiting AI use'
                            : 'Blocked'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {error && (
                <div className="text-xs text-red-600 dark:text-red-400 text-center">{error}</div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
