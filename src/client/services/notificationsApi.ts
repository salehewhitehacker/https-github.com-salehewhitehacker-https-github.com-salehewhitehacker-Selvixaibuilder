import type { UserNotificationsFeedDTO } from '../../shared/types/models.ts';
import { getPublicAuthBearerHeader } from './sessionTokenStore.ts';

async function buildHeaders(json = false): Promise<Record<string, string>> {
  const auth = await getPublicAuthBearerHeader();
  return {
    'X-Requested-With': 'XMLHttpRequest',
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...auth,
  };
}

export async function fetchUserNotifications(): Promise<UserNotificationsFeedDTO | null> {
  try {
    const headers = await buildHeaders(false);
    const res = await fetch('/api/notifications', {
      credentials: 'include',
      headers,
    });
    if (res.status === 401) return null;
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data) return null;
    return {
      notifications: Array.isArray(data.notifications) ? data.notifications : [],
      unreadCount: typeof data.unreadCount === 'number' ? data.unreadCount : 0,
      soundSettings: data.soundSettings ?? {
        soundEnabled: true,
        ringtoneAssetId: null,
        ringtoneName: null,
        ringtoneMimeType: null,
        ringtoneUrl: null,
      },
    };
  } catch {
    return null;
  }
}

export async function markNotificationReadApi(id: string): Promise<UserNotificationsFeedDTO | null> {
  const headers = await buildHeaders(true);
  const res = await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
    method: 'POST',
    credentials: 'include',
    headers,
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  return data
    ? {
        notifications: Array.isArray(data.notifications) ? data.notifications : [],
        unreadCount: typeof data.unreadCount === 'number' ? data.unreadCount : 0,
        soundSettings: data.soundSettings,
      }
    : null;
}

export async function markAllNotificationsReadApi(): Promise<UserNotificationsFeedDTO | null> {
  const headers = await buildHeaders(true);
  const res = await fetch('/api/notifications/read-all', {
    method: 'POST',
    credentials: 'include',
    headers,
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  return data
    ? {
        notifications: Array.isArray(data.notifications) ? data.notifications : [],
        unreadCount: typeof data.unreadCount === 'number' ? data.unreadCount : 0,
        soundSettings: data.soundSettings,
      }
    : null;
}

export async function deleteNotificationApi(id: string): Promise<UserNotificationsFeedDTO | null> {
  const headers = await buildHeaders(false);
  const res = await fetch(`/api/notifications/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers,
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  return data
    ? {
        notifications: Array.isArray(data.notifications) ? data.notifications : [],
        unreadCount: typeof data.unreadCount === 'number' ? data.unreadCount : 0,
        soundSettings: data.soundSettings,
      }
    : null;
}

export async function clearReadNotificationsApi(): Promise<UserNotificationsFeedDTO | null> {
  const headers = await buildHeaders(false);
  const res = await fetch('/api/notifications/clear-read', {
    method: 'DELETE',
    credentials: 'include',
    headers,
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  return data
    ? {
        notifications: Array.isArray(data.notifications) ? data.notifications : [],
        unreadCount: typeof data.unreadCount === 'number' ? data.unreadCount : 0,
        soundSettings: data.soundSettings,
      }
    : null;
}
