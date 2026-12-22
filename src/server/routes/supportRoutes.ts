import crypto from 'node:crypto';
import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { withRlsContext } from '../../db/index.ts';
import { supportTicketMessages, supportTickets } from '../../db/schema.ts';
import { resolveAuthenticatedPublicUser } from '../services/publicSessionService.ts';

export const supportRouter = Router();

supportRouter.get('/tickets', async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const tickets = await withRlsContext(caller.uid, 'user', async (tx) => {
      return tx
        .select()
        .from(supportTickets)
        .where(eq(supportTickets.userUid, caller.uid))
        .orderBy(desc(supportTickets.updatedAt))
        .limit(50);
    });
    res.json({ ok: true, tickets });
  } catch (err) {
    console.error('[Support List Error]', err);
    res.status(500).json({ error: 'Failed to load support tickets.' });
  }
});

supportRouter.post('/tickets', async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to submit a support ticket.' });
      return;
    }
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim().slice(0, 140) : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 2000) : '';
    const category = ['support', 'bug', 'feature', 'complaint', 'billing'].includes(req.body?.category)
      ? req.body.category
      : 'support';
    const priority = ['low', 'medium', 'high', 'urgent'].includes(req.body?.priority)
      ? req.body.priority
      : 'medium';
    if (!subject || !description) {
      res.status(400).json({ error: 'Subject and description are required.' });
      return;
    }

    const id = `tkt-${crypto.randomBytes(6).toString('hex')}`;
    const [created] = await withRlsContext(caller.uid, 'user', async (tx) => {
      return tx
        .insert(supportTickets)
        .values({
          id,
          userUid: caller.uid,
          userEmail: caller.email,
          userName: caller.email.split('@')[0] || 'User',
          category,
          priority,
          status: 'open',
          subject,
          description,
        })
        .returning();
    });
    res.status(201).json({ ok: true, ticket: created });
  } catch (err) {
    console.error('[Support Submit Error]', err);
    res.status(500).json({ error: 'Failed to submit support ticket.' });
  }
});

supportRouter.post('/tickets/:id/reply', async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const ticketId = String(req.params.id || '').trim();
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';
    if (!ticketId || !message) {
      res.status(400).json({ error: 'Ticket ID and message are required.' });
      return;
    }

    const result = await withRlsContext(caller.uid, 'user', async (tx) => {
      const owned = await tx
        .select({ id: supportTickets.id, userUid: supportTickets.userUid })
        .from(supportTickets)
        .where(eq(supportTickets.id, ticketId));
      if (!owned[0] || owned[0].userUid !== caller.uid) return null;

      const msgId = `msg-${crypto.randomBytes(6).toString('hex')}`;
      await tx.insert(supportTicketMessages).values({
        id: msgId,
        ticketId,
        senderUid: caller.uid,
        senderEmail: caller.email,
        senderRole: 'user',
        message,
      });
      await tx
        .update(supportTickets)
        .set({ updatedAt: new Date() })
        .where(eq(supportTickets.id, ticketId));
      return msgId;
    });

    if (!result) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    res.status(201).json({ ok: true, messageId: result });
  } catch (err) {
    console.error('[Support Reply Error]', err);
    res.status(500).json({ error: 'Failed to send reply.' });
  }
});

supportRouter.post('/tickets/:id/rate', async (req, res) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const ticketId = String(req.params.id || '').trim();
    const rating = Number(req.body?.rating);
    if (!ticketId || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
      return;
    }
    const updated = await withRlsContext(caller.uid, 'user', async (tx) => {
      const owned = await tx
        .select({ id: supportTickets.id, userUid: supportTickets.userUid })
        .from(supportTickets)
        .where(eq(supportTickets.id, ticketId));
      if (!owned[0] || owned[0].userUid !== caller.uid) return false;
      await tx
        .update(supportTickets)
        .set({ rating, updatedAt: new Date() })
        .where(eq(supportTickets.id, ticketId));
      return true;
    });
    if (!updated) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    res.json({ ok: true, rating });
  } catch (err) {
    console.error('[Support Rate Error]', err);
    res.status(500).json({ error: 'Failed to submit rating.' });
  }
});
