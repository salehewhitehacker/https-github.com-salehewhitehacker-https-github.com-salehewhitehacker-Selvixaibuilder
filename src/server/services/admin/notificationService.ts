import crypto from 'node:crypto';
import { and, desc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { withRlsContext } from '../../../db/index.ts';
import {
  inAppNotifications,
  notificationMediaAssets,
  notificationSettings,
  userNotificationStates,
  users,
} from '../../../db/schema.ts';
import type {
  AdminNotificationRecordDTO,
  AdminNotificationsOverviewDTO,
  InAppNotificationKind,
  NotificationSoundSettingsDTO,
  UserNotificationItemDTO,
  UserNotificationsFeedDTO,
} from '../../../shared/types/models.ts';

const SETTINGS_ID = 'default';
const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB
const MAX_AUDIO_BYTES = 2.5 * 1024 * 1024; // 2.5 MB

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'audio/webm',
]);

export function sanitizeNotificationUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().slice(0, 600);
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }
  try {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeNotificationImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().slice(0, 600);
  if (!trimmed) return null;
  if (
    trimmed.startsWith('/api/media/notification/') ||
    trimmed.startsWith('/api/media/email/') ||
    trimmed.startsWith('/api/media/generated/')
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function parseBase64DataUrl(
  dataUrlOrBase64: string,
  fallbackMime: string
): { mimeType: string; buffer: Buffer } {
  const trimmed = dataUrlOrBase64.trim();
  const dataUrlMatch = trimmed.match(/^data:([a-z0-9.+/-]+);base64,([a-z0-9+/=\s]+)$/i);
  if (dataUrlMatch) {
    const mimeType = dataUrlMatch[1].toLowerCase().trim();
    const base64Clean = dataUrlMatch[2].replace(/\s+/g, '');
    return { mimeType, buffer: Buffer.from(base64Clean, 'base64') };
  }
  const clean = trimmed.replace(/\s+/g, '');
  if (!/^[a-z0-9+/=]+$/i.test(clean)) {
    throw new Error('Invalid base64 media payload.');
  }
  return { mimeType: fallbackMime.toLowerCase().trim(), buffer: Buffer.from(clean, 'base64') };
}

function formatSettingsDto(
  row: typeof notificationSettings.$inferSelect | null | undefined
): NotificationSoundSettingsDTO {
  const assetId = row?.ringtoneAssetId || null;
  return {
    soundEnabled: row ? Boolean(row.soundEnabled) : true,
    ringtoneAssetId: assetId,
    ringtoneName: row?.ringtoneName || null,
    ringtoneMimeType: row?.ringtoneMimeType || null,
    ringtoneUrl: assetId ? `/api/media/notification/${encodeURIComponent(assetId)}` : null,
    updatedBy: row?.updatedBy ?? null,
    updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

export async function getNotificationSoundSettings(): Promise<NotificationSoundSettingsDTO> {
  try {
    const row = await withRlsContext('public', 'system_auth', async (tx) => {
      const rows = await tx
        .select()
        .from(notificationSettings)
        .where(eq(notificationSettings.id, SETTINGS_ID))
        .limit(1);
      return rows[0] ?? null;
    });
    return formatSettingsDto(row);
  } catch {
    return formatSettingsDto(null);
  }
}

export async function updateNotificationSoundSettings(params: {
  soundEnabled: boolean;
  actorEmail: string;
}): Promise<NotificationSoundSettingsDTO> {
  const saved = await withRlsContext('system', 'system_auth', async (tx) => {
    const existingRows = await tx
      .select()
      .from(notificationSettings)
      .where(eq(notificationSettings.id, SETTINGS_ID))
      .limit(1);
    const existing = existingRows[0];
    const [row] = await tx
      .insert(notificationSettings)
      .values({
        id: SETTINGS_ID,
        soundEnabled: Boolean(params.soundEnabled),
        ringtoneAssetId: existing?.ringtoneAssetId ?? null,
        ringtoneName: existing?.ringtoneName ?? null,
        ringtoneMimeType: existing?.ringtoneMimeType ?? null,
        updatedBy: params.actorEmail,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: notificationSettings.id,
        set: {
          soundEnabled: Boolean(params.soundEnabled),
          updatedBy: params.actorEmail,
          updatedAt: new Date(),
        },
      })
      .returning();
    return row;
  });
  return formatSettingsDto(saved);
}

export async function saveNotificationImageAsset(params: {
  dataUrl: string;
  mimeType?: string;
  originalName?: string;
  actorEmail: string;
}): Promise<{ assetId: string; url: string; mimeType: string; byteSize: number }> {
  const parsed = parseBase64DataUrl(params.dataUrl, params.mimeType || 'image/png');
  const mimeType = parsed.mimeType === 'image/jpg' ? 'image/jpeg' : parsed.mimeType;
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    throw new Error('Aina ya picha haikubaliki. Tumia PNG, JPG, WebP, au GIF.');
  }
  if (parsed.buffer.length === 0 || parsed.buffer.length > MAX_IMAGE_BYTES) {
    throw new Error('Ukubwa wa picha unapaswa kuwa chini ya 3 MB.');
  }

  const assetId = `img_${crypto.randomBytes(10).toString('hex')}`;
  const safeName = (params.originalName || 'notification-image').slice(0, 120);

  await withRlsContext('system', 'system_auth', async (tx) => {
    await tx.insert(notificationMediaAssets).values({
      id: assetId,
      assetKind: 'image',
      mimeType,
      originalName: safeName,
      base64Data: parsed.buffer.toString('base64'),
      byteSize: parsed.buffer.length,
      uploadedBy: params.actorEmail,
      createdAt: new Date(),
    });
  });

  return {
    assetId,
    url: `/api/media/notification/${assetId}`,
    mimeType,
    byteSize: parsed.buffer.length,
  };
}

export async function saveNotificationRingtoneAsset(params: {
  dataUrl: string;
  mimeType?: string;
  originalName?: string;
  actorEmail: string;
}): Promise<NotificationSoundSettingsDTO> {
  const parsed = parseBase64DataUrl(params.dataUrl, params.mimeType || 'audio/mpeg');
  const normalizedMime = parsed.mimeType === 'audio/mp3' ? 'audio/mpeg' : parsed.mimeType;
  if (!ALLOWED_AUDIO_MIME_TYPES.has(normalizedMime)) {
    throw new Error('Aina ya sauti haikubaliki. Tumia MP3, WAV, OGG, M4A, AAC, au WebM.');
  }
  if (parsed.buffer.length === 0 || parsed.buffer.length > MAX_AUDIO_BYTES) {
    throw new Error('Ukubwa wa ringtone unapaswa kuwa chini ya 2.5 MB.');
  }

  const assetId = `snd_${crypto.randomBytes(10).toString('hex')}`;
  const safeName = (params.originalName || 'ringtone.mp3').replace(/[^\w.\- ()]/g, '_').slice(0, 120);

  const updated = await withRlsContext('system', 'system_auth', async (tx) => {
    const prevRows = await tx
      .select()
      .from(notificationSettings)
      .where(eq(notificationSettings.id, SETTINGS_ID))
      .limit(1);
    const prevAssetId = prevRows[0]?.ringtoneAssetId || null;

    await tx.insert(notificationMediaAssets).values({
      id: assetId,
      assetKind: 'audio',
      mimeType: normalizedMime,
      originalName: safeName,
      base64Data: parsed.buffer.toString('base64'),
      byteSize: parsed.buffer.length,
      uploadedBy: params.actorEmail,
      createdAt: new Date(),
    });

    const [row] = await tx
      .insert(notificationSettings)
      .values({
        id: SETTINGS_ID,
        soundEnabled: prevRows[0] ? Boolean(prevRows[0].soundEnabled) : true,
        ringtoneAssetId: assetId,
        ringtoneName: safeName,
        ringtoneMimeType: normalizedMime,
        updatedBy: params.actorEmail,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: notificationSettings.id,
        set: {
          ringtoneAssetId: assetId,
          ringtoneName: safeName,
          ringtoneMimeType: normalizedMime,
          updatedBy: params.actorEmail,
          updatedAt: new Date(),
        },
      })
      .returning();

    if (prevAssetId && prevAssetId !== assetId) {
      await tx
        .delete(notificationMediaAssets)
        .where(eq(notificationMediaAssets.id, prevAssetId))
        .catch(() => {});
    }

    return row;
  });

  return formatSettingsDto(updated);
}

export async function removeNotificationRingtone(
  actorEmail: string
): Promise<NotificationSoundSettingsDTO> {
  const updated = await withRlsContext('system', 'system_auth', async (tx) => {
    const prevRows = await tx
      .select()
      .from(notificationSettings)
      .where(eq(notificationSettings.id, SETTINGS_ID))
      .limit(1);
    const prevAssetId = prevRows[0]?.ringtoneAssetId || null;

    const [row] = await tx
      .insert(notificationSettings)
      .values({
        id: SETTINGS_ID,
        soundEnabled: prevRows[0] ? Boolean(prevRows[0].soundEnabled) : true,
        ringtoneAssetId: null,
        ringtoneName: null,
        ringtoneMimeType: null,
        updatedBy: actorEmail,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: notificationSettings.id,
        set: {
          ringtoneAssetId: null,
          ringtoneName: null,
          ringtoneMimeType: null,
          updatedBy: actorEmail,
          updatedAt: new Date(),
        },
      })
      .returning();

    if (prevAssetId) {
      await tx
        .delete(notificationMediaAssets)
        .where(eq(notificationMediaAssets.id, prevAssetId))
        .catch(() => {});
    }

    return row;
  });

  return formatSettingsDto(updated);
}

export async function readNotificationMediaAsset(
  assetId: string
): Promise<{ buffer: Buffer; mimeType: string; assetKind: string; originalName: string } | null> {
  const cleanId = assetId.trim();
  if (!/^[a-z0-9_]+$/i.test(cleanId)) return null;

  try {
    const row = await withRlsContext('public', 'system_auth', async (tx) => {
      const rows = await tx
        .select({
          mimeType: notificationMediaAssets.mimeType,
          base64Data: notificationMediaAssets.base64Data,
          assetKind: notificationMediaAssets.assetKind,
          originalName: notificationMediaAssets.originalName,
        })
        .from(notificationMediaAssets)
        .where(eq(notificationMediaAssets.id, cleanId))
        .limit(1);
      return rows[0] ?? null;
    });
    if (!row?.base64Data || !row?.mimeType) return null;
    return {
      buffer: Buffer.from(row.base64Data, 'base64'),
      mimeType: row.mimeType,
      assetKind: row.assetKind,
      originalName: row.originalName,
    };
  } catch {
    return null;
  }
}

export async function ensureWelcomeNotificationForUser(params: {
  uid: string;
  fullName?: string | null;
}): Promise<void> {
  const cleanUid = params.uid.trim();
  if (!cleanUid) return;
  const firstName = (params.fullName || '').trim().split(/\s+/)[0] || '';
  const greeting = firstName ? `Karibu ${firstName} kwenye Selvix AI Builder!` : 'Karibu kwenye Selvix AI Builder!';
  const notifId = `welcome_${cleanUid}`;

  try {
    await withRlsContext(cleanUid, 'system_auth', async (tx) => {
      await tx
        .insert(inAppNotifications)
        .values({
          id: notifId,
          title: greeting,
          message:
            'Akaunti yako iko tayari! Eleza tu wazo lako la website au web application na Selvix AI itakuundia kwa haraka. Unaweza pia kufungua miradi yako, ku-preview live, na ku-publish kwenye subdomain yako ya kipekee (*.builder.selvixtech.online).',
          imageUrl: null,
          ctaLabel: 'Anza Kujenga',
          ctaUrl: '/',
          kind: 'welcome',
          targetMode: 'selected',
          targetUidsJson: [cleanUid],
          createdBy: 'system',
          createdAt: new Date(),
        })
        .onConflictDoNothing({ target: inAppNotifications.id });
    });
  } catch {
    // Non-fatal so signup never fails if notification insert hits a transient issue
  }
}

export async function createAdminNotification(params: {
  title: string;
  message: string;
  imageUrl?: string | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  targetMode: 'all' | 'selected';
  targetUids?: string[];
  kind?: InAppNotificationKind;
  createdBy: string;
}): Promise<AdminNotificationRecordDTO> {
  const title = params.title.trim().slice(0, 140);
  const message = params.message.trim().slice(0, 3000);
  if (!title) throw new Error('Kichwa cha notification (Title) kinahitajika.');
  if (!message) throw new Error('Ujumbe wa notification (Message) unahitajika.');

  const targetMode: 'all' | 'selected' = params.targetMode === 'selected' ? 'selected' : 'all';
  const cleanTargetUids = Array.from(
    new Set(
      (Array.isArray(params.targetUids) ? params.targetUids : [])
        .map((u) => String(u || '').trim())
        .filter(Boolean)
    )
  ).slice(0, 1000);

  if (targetMode === 'selected' && cleanTargetUids.length === 0) {
    throw new Error('Chagua angalau mtumiaji mmoja (Select at least one recipient).');
  }

  const imageUrl = sanitizeNotificationImageUrl(params.imageUrl);
  const ctaUrl = sanitizeNotificationUrl(params.ctaUrl);
  const ctaLabel =
    ctaUrl && typeof params.ctaLabel === 'string' && params.ctaLabel.trim()
      ? params.ctaLabel.trim().slice(0, 48)
      : ctaUrl
      ? 'Fungua Link'
      : null;

  const id = `ntf_${crypto.randomBytes(8).toString('hex')}`;
  const kind: InAppNotificationKind =
    params.kind || (targetMode === 'selected' ? 'personal' : 'announcement');

  const inserted = await withRlsContext('system', 'system_auth', async (tx) => {
    const [row] = await tx
      .insert(inAppNotifications)
      .values({
        id,
        title,
        message,
        imageUrl,
        ctaLabel,
        ctaUrl,
        kind,
        targetMode,
        targetUidsJson: targetMode === 'selected' ? cleanTargetUids : null,
        createdBy: params.createdBy,
        createdAt: new Date(),
      })
      .returning();

    const activeUsersCount =
      targetMode === 'all'
        ? (
            await tx
              .select({ uid: users.uid })
              .from(users)
          ).length
        : cleanTargetUids.length;

    return { row, recipientCount: activeUsersCount };
  });

  return {
    id: inserted.row.id,
    title: inserted.row.title,
    message: inserted.row.message,
    imageUrl: inserted.row.imageUrl ?? null,
    ctaLabel: inserted.row.ctaLabel ?? null,
    ctaUrl: inserted.row.ctaUrl ?? null,
    kind: (inserted.row.kind as InAppNotificationKind) || 'announcement',
    targetMode: inserted.row.targetMode === 'selected' ? 'selected' : 'all',
    targetUids: Array.isArray(inserted.row.targetUidsJson) ? inserted.row.targetUidsJson : [],
    recipientCount: inserted.recipientCount,
    readCount: 0,
    createdBy: inserted.row.createdBy,
    createdAt: inserted.row.createdAt.toISOString(),
  };
}

function isNotificationVisibleToUser(
  row: typeof inAppNotifications.$inferSelect,
  userUid: string
): boolean {
  if (row.targetMode === 'all') return true;
  const targets = Array.isArray(row.targetUidsJson) ? row.targetUidsJson : [];
  return targets.includes(userUid);
}

export async function getUserNotificationsFeed(userUid: string): Promise<UserNotificationsFeedDTO> {
  const cleanUid = userUid.trim();
  const soundSettings = await getNotificationSoundSettings();
  if (!cleanUid) {
    return { notifications: [], unreadCount: 0, soundSettings };
  }

  const result = await withRlsContext(cleanUid, 'system_auth', async (tx) => {
    const [allRows, stateRows] = await Promise.all([
      tx
        .select()
        .from(inAppNotifications)
        .orderBy(desc(inAppNotifications.createdAt))
        .limit(120),
      tx
        .select()
        .from(userNotificationStates)
        .where(eq(userNotificationStates.userUid, cleanUid)),
    ]);

    const stateMap = new Map<string, typeof userNotificationStates.$inferSelect>();
    for (const s of stateRows) {
      stateMap.set(s.notificationId, s);
    }

    const items: UserNotificationItemDTO[] = [];
    let unreadCount = 0;

    for (const row of allRows) {
      if (!isNotificationVisibleToUser(row, cleanUid)) continue;
      const state = stateMap.get(row.id);
      if (state?.deletedAt) continue;

      const isRead = Boolean(state?.readAt);
      if (!isRead) unreadCount += 1;

      items.push({
        id: row.id,
        title: row.title,
        message: row.message,
        imageUrl: row.imageUrl ?? null,
        ctaLabel: row.ctaLabel ?? null,
        ctaUrl: row.ctaUrl ?? null,
        kind: (row.kind as InAppNotificationKind) || 'announcement',
        isRead,
        readAt: state?.readAt ? state.readAt.toISOString() : null,
        createdAt: row.createdAt.toISOString(),
      });
    }

    return { notifications: items.slice(0, 60), unreadCount };
  });

  return {
    notifications: result.notifications,
    unreadCount: result.unreadCount,
    soundSettings,
  };
}

export async function markNotificationRead(userUid: string, notificationId: string): Promise<void> {
  const cleanUid = userUid.trim();
  const cleanId = notificationId.trim();
  if (!cleanUid || !cleanId) return;

  const stateId = `${cleanId}:${cleanUid}`;
  await withRlsContext(cleanUid, 'system_auth', async (tx) => {
    await tx
      .insert(userNotificationStates)
      .values({
        id: stateId,
        notificationId: cleanId,
        userUid: cleanUid,
        readAt: new Date(),
        deletedAt: null,
        createdAt: new Date(),
      })
      .onConflictDoUpdate({
        target: userNotificationStates.id,
        set: {
          readAt: new Date(),
        },
      });
  });
}

export async function markAllNotificationsRead(userUid: string): Promise<number> {
  const cleanUid = userUid.trim();
  if (!cleanUid) return 0;

  const feed = await getUserNotificationsFeed(cleanUid);
  const unreadIds = feed.notifications.filter((n) => !n.isRead).map((n) => n.id);
  if (unreadIds.length === 0) return 0;

  const now = new Date();
  await withRlsContext(cleanUid, 'system_auth', async (tx) => {
    for (const notifId of unreadIds) {
      const stateId = `${notifId}:${cleanUid}`;
      await tx
        .insert(userNotificationStates)
        .values({
          id: stateId,
          notificationId: notifId,
          userUid: cleanUid,
          readAt: now,
          deletedAt: null,
          createdAt: now,
        })
        .onConflictDoUpdate({
          target: userNotificationStates.id,
          set: { readAt: now },
        });
    }
  });
  return unreadIds.length;
}

export async function deleteNotificationForUser(
  userUid: string,
  notificationId: string
): Promise<void> {
  const cleanUid = userUid.trim();
  const cleanId = notificationId.trim();
  if (!cleanUid || !cleanId) return;

  const stateId = `${cleanId}:${cleanUid}`;
  const now = new Date();
  await withRlsContext(cleanUid, 'system_auth', async (tx) => {
    await tx
      .insert(userNotificationStates)
      .values({
        id: stateId,
        notificationId: cleanId,
        userUid: cleanUid,
        readAt: now,
        deletedAt: now,
        createdAt: now,
      })
      .onConflictDoUpdate({
        target: userNotificationStates.id,
        set: {
          readAt: now,
          deletedAt: now,
        },
      });
  });
}

export async function clearReadNotificationsForUser(userUid: string): Promise<number> {
  const cleanUid = userUid.trim();
  if (!cleanUid) return 0;

  const feed = await getUserNotificationsFeed(cleanUid);
  const readIds = feed.notifications.filter((n) => n.isRead).map((n) => n.id);
  if (readIds.length === 0) return 0;

  const now = new Date();
  await withRlsContext(cleanUid, 'system_auth', async (tx) => {
    for (const notifId of readIds) {
      const stateId = `${notifId}:${cleanUid}`;
      await tx
        .insert(userNotificationStates)
        .values({
          id: stateId,
          notificationId: notifId,
          userUid: cleanUid,
          readAt: now,
          deletedAt: now,
          createdAt: now,
        })
        .onConflictDoUpdate({
          target: userNotificationStates.id,
          set: {
            deletedAt: now,
          },
        });
    }
  });
  return readIds.length;
}

export async function getAdminNotificationsOverview(): Promise<AdminNotificationsOverviewDTO> {
  const soundSettings = await getNotificationSoundSettings();

  const data = await withRlsContext('system', 'system_auth', async (tx) => {
    const [notifRows, userRows] = await Promise.all([
      tx
        .select()
        .from(inAppNotifications)
        .orderBy(desc(inAppNotifications.createdAt))
        .limit(80),
      tx
        .select({
          uid: users.uid,
          email: users.email,
          fullName: users.fullName,
          planTier: users.planTier,
          status: users.status,
        })
        .from(users)
        .orderBy(desc(users.createdAt)),
    ]);

    const notifIds = notifRows.map((n) => n.id);
    const readStates =
      notifIds.length > 0
        ? await tx
            .select({
              notificationId: userNotificationStates.notificationId,
            })
            .from(userNotificationStates)
            .where(
              and(
                inArray(userNotificationStates.notificationId, notifIds),
                isNotNull(userNotificationStates.readAt),
                isNull(userNotificationStates.deletedAt)
              )
            )
        : [];

    const readCounts = new Map<string, number>();
    for (const s of readStates) {
      readCounts.set(s.notificationId, (readCounts.get(s.notificationId) ?? 0) + 1);
    }

    const totalUsersCount = userRows.length;
    const notifications: AdminNotificationRecordDTO[] = notifRows.map((row) => {
      const targetUids = Array.isArray(row.targetUidsJson) ? row.targetUidsJson : [];
      const targetMode: 'all' | 'selected' = row.targetMode === 'selected' ? 'selected' : 'all';
      return {
        id: row.id,
        title: row.title,
        message: row.message,
        imageUrl: row.imageUrl ?? null,
        ctaLabel: row.ctaLabel ?? null,
        ctaUrl: row.ctaUrl ?? null,
        kind: (row.kind as InAppNotificationKind) || 'announcement',
        targetMode,
        targetUids,
        recipientCount: targetMode === 'all' ? totalUsersCount : targetUids.length,
        readCount: readCounts.get(row.id) ?? 0,
        createdBy: row.createdBy,
        createdAt: row.createdAt.toISOString(),
      };
    });

    return { notifications, users: userRows };
  });

  return {
    soundSettings,
    notifications: data.notifications,
    users: data.users,
  };
}

export async function deleteAdminNotification(notificationId: string): Promise<void> {
  const cleanId = notificationId.trim();
  if (!cleanId) return;
  await withRlsContext('system', 'system_auth', async (tx) => {
    await tx
      .delete(userNotificationStates)
      .where(eq(userNotificationStates.notificationId, cleanId));
    await tx.delete(inAppNotifications).where(eq(inAppNotifications.id, cleanId));
  });
}
