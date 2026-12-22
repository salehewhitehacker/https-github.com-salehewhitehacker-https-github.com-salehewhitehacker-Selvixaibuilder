import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Bell,
  CheckCheck,
  ExternalLink,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  NotificationSoundSettingsDTO,
  UserNotificationItemDTO,
} from '../../shared/types/models.ts';
import { playNotificationSound } from '../services/notificationSound.ts';

interface NotificationCenterModalProps {
  open: boolean;
  onClose: () => void;
  notifications: UserNotificationItemDTO[];
  unreadCount: number;
  soundSettings: NotificationSoundSettingsDTO;
  onMarkRead: (id: string) => Promise<void> | void;
  onMarkAllRead: () => Promise<void> | void;
  onDelete: (id: string) => Promise<void> | void;
  onClearRead: () => Promise<void> | void;
  onNavigatePath?: (path: string) => void;
}

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Sasa hivi';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Dakika ${diffMin} zilizopita`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Saa ${diffHr} zilizopita`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `Siku ${diffDay} zilizopita`;
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function isSafeCtaUrl(raw: string | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  open,
  onClose,
  notifications,
  unreadCount,
  soundSettings,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  onClearRead,
  onNavigatePath,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const selectedNotification = notifications.find((n) => n.id === selectedId) ?? null;
  const hasReadItems = notifications.some((n) => n.isRead);

  const handleOpenNotification = (item: UserNotificationItemDTO) => {
    setSelectedId(item.id);
    if (!item.isRead) {
      void onMarkRead(item.id);
    }
  };

  const handleDelete = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setBusyId(id);
    try {
      await onDelete(id);
      if (selectedId === id) {
        setSelectedId(null);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCtaClick = (ctaUrl: string) => {
    if (!isSafeCtaUrl(ctaUrl)) return;
    if (ctaUrl.startsWith('/') && !ctaUrl.startsWith('//')) {
      if (onNavigatePath) {
        onNavigatePath(ctaUrl);
      }
      onClose();
      return;
    }
    window.open(ctaUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[120] flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px]"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="relative z-10 w-full max-w-md h-full bg-white dark:bg-[#0B0F19] border-l border-slate-200 dark:border-white/10 shadow-2xl flex flex-col"
            role="dialog"
            aria-modal="true"
            aria-label="Notifications"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                {selectedNotification ? (
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="p-1.5 -ml-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10"
                    aria-label="Rudi nyuma"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                ) : (
                  <div className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-white/10 text-white flex items-center justify-center shrink-0">
                    <Bell className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                      {selectedNotification ? 'Soma Ujumbe' : 'Notifications'}
                    </h2>
                    {!selectedNotification && unreadCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums">
                        {unreadCount}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    {soundSettings.soundEnabled ? (
                      <>
                        <Volume2 className="w-3 h-3 text-emerald-500" />
                        <span>Sauti imewashwa</span>
                        <button
                          type="button"
                          onClick={() =>
                            void playNotificationSound(soundSettings.ringtoneUrl, {
                              queueOnAutoplayBlock: false,
                            })
                          }
                          className="text-[#0B57D0] dark:text-sky-400 hover:underline font-medium ml-1"
                        >
                          Sikiliza
                        </button>
                      </>
                    ) : (
                      <>
                        <VolumeX className="w-3 h-3 text-slate-400" />
                        <span>Sauti imezimwa</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10"
                aria-label="Funga notifications"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Action Bar */}
            {!selectedNotification && notifications.length > 0 && (
              <div className="px-5 py-2.5 border-b border-slate-100 dark:border-white/5 bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  disabled={unreadCount === 0}
                  onClick={() => void onMarkAllRead()}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B57D0] dark:text-sky-400 hover:underline disabled:opacity-40 disabled:no-underline"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Soma zote</span>
                </button>
                <button
                  type="button"
                  disabled={!hasReadItems}
                  onClick={() => void onClearRead()}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-red-500 dark:text-slate-400 dark:hover:text-red-400 disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Futa zilizosomwa</span>
                </button>
              </div>
            )}

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto p-4">
              {selectedNotification ? (
                <div className="space-y-4">
                  {selectedNotification.imageUrl && (
                    <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5">
                      <img
                        src={selectedNotification.imageUrl}
                        alt={selectedNotification.title}
                        className="w-full max-h-72 object-cover"
                      />
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200">
                        {selectedNotification.kind === 'welcome' && (
                          <Sparkles className="w-3 h-3 text-amber-500" />
                        )}
                        <span>
                          {selectedNotification.kind === 'welcome'
                            ? 'Karibu Selvix AI'
                            : selectedNotification.kind === 'personal'
                            ? 'Ujumbe Maalum'
                            : 'Taarifa'}
                        </span>
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatRelativeTime(selectedNotification.createdAt)}
                      </span>
                    </div>

                    <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white leading-snug">
                      {selectedNotification.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                      {selectedNotification.message}
                    </p>
                  </div>

                  <div className="pt-3 flex flex-wrap items-center gap-2.5">
                    {selectedNotification.ctaUrl && isSafeCtaUrl(selectedNotification.ctaUrl) && (
                      <button
                        type="button"
                        onClick={() => handleCtaClick(selectedNotification.ctaUrl!)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 text-white text-xs font-semibold transition-colors"
                      >
                        <span>{selectedNotification.ctaLabel || 'Fungua'}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busyId === selectedNotification.id}
                      onClick={() => void handleDelete(selectedNotification.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Futa Notification</span>
                    </button>
                  </div>
                </div>
              ) : notifications.length === 0 ? (
                <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center p-6 gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-white/5 text-slate-400 flex items-center justify-center">
                    <Bell className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Hakuna notifications kwa sasa
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                      Taarifa mpya kutoka Selvix AI zitaonekana hapa na utapata mlio pindi zitakapoingia.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {notifications.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleOpenNotification(item)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleOpenNotification(item);
                        }
                      }}
                      className={`group rounded-2xl border overflow-hidden cursor-pointer transition-all ${
                        item.isRead
                          ? 'border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#111623]/70 hover:border-slate-300 dark:hover:border-white/20'
                          : 'border-rose-200 dark:border-rose-500/30 bg-rose-50/40 dark:bg-rose-500/[0.06] shadow-sm hover:shadow-md'
                      }`}
                    >
                      {item.imageUrl && (
                        <div className="w-full h-36 bg-slate-100 dark:bg-white/5 overflow-hidden">
                          <img
                            src={item.imageUrl}
                            alt=""
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                          />
                        </div>
                      )}
                      <div className="p-3.5 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {!item.isRead && (
                              <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                            )}
                            <h3
                              className={`text-xs sm:text-sm truncate ${
                                item.isRead
                                  ? 'font-semibold text-slate-700 dark:text-slate-200'
                                  : 'font-bold text-slate-900 dark:text-white'
                              }`}
                            >
                              {item.title}
                            </h3>
                          </div>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={(e) => void handleDelete(item.id, e)}
                            className="p-1 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors shrink-0 disabled:opacity-50"
                            title="Futa notification"
                            aria-label="Futa notification"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                          {item.message}
                        </p>

                        <div className="pt-1 flex items-center justify-between text-[11px] text-slate-400">
                          <span>{formatRelativeTime(item.createdAt)}</span>
                          <span className="font-medium text-[#0B57D0] dark:text-sky-400">
                            {item.isRead ? 'Fungua tena' : 'Soma ujumbe'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
