import { Router } from 'express';
import { isDatabaseUnavailableError, logDatabaseUnavailableOnce } from '../../db/index.ts';
import {
  clearReadNotificationsForUser,
  deleteNotificationForUser,
  getUserNotificationsFeed,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/admin/notificationService.ts';
import { resolveAuthenticatedPublicUser } from '../services/publicSessionService.ts';

export const notificationsRouter = Router();

/**
 * GET /api/notifications
 * Returns authenticated user's visible notifications, unread count, and global sound settings.
 */
notificationsRouter.get('/', async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to view notifications.' });
      return;
    }
    const feed = await getUserNotificationsFeed(caller.uid);
    res.json({ ok: true, ...feed });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      logDatabaseUnavailableOnce('Notifications Feed', err);
      res.status(503).json({ error: 'Database temporarily unavailable.' });
      return;
    }
    console.error('[Notifications Feed Error]', err);
    res.status(500).json({ error: 'Failed to load notifications.' });
  }
});

/**
 * POST /api/notifications/:id/read
 * Marks a single notification as read for the authenticated user.
 */
notificationsRouter.post('/:id/read', async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const notifId = String(req.params.id || '').trim();
    if (!notifId) {
      res.status(400).json({ error: 'Notification ID is required.' });
      return;
    }
    await markNotificationRead(caller.uid, notifId);
    const feed = await getUserNotificationsFeed(caller.uid);
    res.json({ ok: true, ...feed });
  } catch (err) {
    console.error('[Notification Mark Read Error]', err);
    res.status(500).json({ error: 'Failed to mark notification as read.' });
  }
});

/**
 * POST /api/notifications/read-all
 * Marks all visible notifications as read for the authenticated user.
 */
notificationsRouter.post('/read-all', async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const markedCount = await markAllNotificationsRead(caller.uid);
    const feed = await getUserNotificationsFeed(caller.uid);
    res.json({ ok: true, markedCount, ...feed });
  } catch (err) {
    console.error('[Notifications Read All Error]', err);
    res.status(500).json({ error: 'Failed to mark all notifications as read.' });
  }
});

/**
 * DELETE /api/notifications/clear-read
 * Deletes all read notifications for the authenticated user (soft-delete per user).
 */
notificationsRouter.delete('/clear-read', async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const deletedCount = await clearReadNotificationsForUser(caller.uid);
    const feed = await getUserNotificationsFeed(caller.uid);
    res.json({ ok: true, deletedCount, ...feed });
  } catch (err) {
    console.error('[Notifications Clear Read Error]', err);
    res.status(500).json({ error: 'Failed to clear read notifications.' });
  }
});

/**
 * DELETE /api/notifications/:id
 * Deletes a notification for the authenticated user (does not affect other recipients).
 */
notificationsRouter.delete('/:id', async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const notifId = String(req.params.id || '').trim();
    if (!notifId) {
      res.status(400).json({ error: 'Notification ID is required.' });
      return;
    }
    await deleteNotificationForUser(caller.uid, notifId);
    const feed = await getUserNotificationsFeed(caller.uid);
    res.json({ ok: true, ...feed });
  } catch (err) {
    console.error('[Notification Delete Error]', err);
    res.status(500).json({ error: 'Failed to delete notification.' });
  }
});
