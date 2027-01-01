import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router, type NextFunction, type Response } from 'express';
import { eq } from 'drizzle-orm';
import { checkDatabaseHealth, createPool, withRlsContext } from '../../db/index.ts';
import {
  adminAlertStates,
  adminSessions,
  discountCoupons,
  enterpriseRoleProfiles,
  platformAnnouncements,
  platformFeatureFlags,
  securityEvents,
  supportTicketMessages,
  supportTickets,
} from '../../db/schema.ts';
import {
  type AdminRequest,
  requireAdminAuth,
  requireAdminRole,
} from '../middleware/adminAuth.ts';
import {
  answerAdminAssistantQuestion,
  type AssistantHistoryMessage,
  getAdminAssistantStatus,
} from '../services/admin/aiAdminAssistantService.ts';
import { recordAuditLog } from '../services/admin/auditService.ts';
import { notifySuperAdminRoleChanged } from '../services/admin/securityAlertEmailService.ts';
import {
  checkPublicDnsTxtRecord,
  createMetadataBackupLog,
  ENTERPRISE_ROLE_MATRIX,
  type EnterpriseRoleKey,
  type ExecutiveTimeframe,
  getAdminSupportTickets,
  getAiOpsAndCostData,
  getExecutiveDashboardData,
  getGlobalUserDistribution,
  getSecurityCenterData,
  getServerAndBackupHealth,
  getUserIntelligenceDetail,
  getUserIntelligenceList,
  listCoupons,
  resolveEnterpriseRoleForAdmin,
  revokeUserAdminSessions,
  updateAiBudgetSettings,
} from '../services/admin/enterpriseIntelligenceService.ts';
import {
  DELEGATABLE_CUSTOM_PERMISSIONS,
  type DelegatablePermissionKey,
  getSecurityLockdownState,
  getUserCustomPermissions,
  hasEffectivePermission,
  invalidateUserStatusCache,
  sanitizeCustomPermissions,
  setEmergencyLockdown,
  setUserCustomPermissions,
} from '../services/admin/securityControlService.ts';

export const enterpriseAdminRouter = Router();

enterpriseAdminRouter.use(requireAdminAuth);
enterpriseAdminRouter.use(requireAdminRole(['super_admin', 'admin', 'support']));

function requirePermission(permission: DelegatablePermissionKey) {
  return async (req: AdminRequest, res: Response, next: NextFunction): Promise<void> => {
    const user = req.adminUser;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }
    const allowed = await hasEffectivePermission(user.uid, user.role, permission);
    if (!allowed) {
      res.status(403).json({
        error: `Forbidden: Your account does not have the "${permission}" permission.`,
      });
      return;
    }
    next();
  };
}

function requireEnterpriseWrite(allowedRoles: EnterpriseRoleKey[]) {
  return async (req: AdminRequest, res: Response, next: NextFunction): Promise<void> => {
    const user = req.adminUser;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }
    const entRole = await resolveEnterpriseRoleForAdmin(user.uid, user.role);
    if (entRole === 'read_only_analyst') {
      res.status(403).json({ error: 'Forbidden: Read-only analysts cannot modify platform state.' });
      return;
    }
    if (entRole !== 'super_admin' && !allowedRoles.includes(entRole)) {
      res.status(403).json({
        error: `Forbidden: Enterprise role "${entRole}" does not permit this action.`,
      });
      return;
    }
    next();
  };
}

function normalizeTimeframe(raw: unknown): ExecutiveTimeframe {
  if (raw === 'daily' || raw === 'weekly' || raw === 'monthly' || raw === 'yearly') {
    return raw;
  }
  return 'monthly';
}

// 1. Executive Dashboard
enterpriseAdminRouter.get('/executive', requirePermission('view_analytics'), async (req: AdminRequest, res) => {
  try {
    const user = req.adminUser!;
    const timeframe = normalizeTimeframe(req.query.timeframe);
    const data = await getExecutiveDashboardData(user.uid, user.role, timeframe);
    const enterpriseRole = await resolveEnterpriseRoleForAdmin(user.uid, user.role);
    res.json({ ok: true, enterpriseRole, ...data });
  } catch (err) {
    console.error('[Enterprise Executive Error]', err);
    res.status(500).json({ error: 'Failed to load executive dashboard metrics.' });
  }
});

// Acknowledge alert
enterpriseAdminRouter.post(
  '/alerts/:alertId/ack',
  requireEnterpriseWrite(['system_admin', 'support_admin', 'finance_admin']),
  async (req: AdminRequest, res) => {
    try {
      const user = req.adminUser!;
      const alertId = String(req.params.alertId || '').trim().slice(0, 120);
      if (!alertId) {
        res.status(400).json({ error: 'Alert ID is required.' });
        return;
      }
      await withRlsContext(user.uid, user.role, async (tx) => {
        await tx
          .insert(adminAlertStates)
          .values({ alertId, acknowledgedBy: user.email, acknowledgedAt: new Date() })
          .onConflictDoUpdate({
            target: adminAlertStates.alertId,
            set: { acknowledgedBy: user.email, acknowledgedAt: new Date() },
          });
      });
      res.json({ ok: true, alertId });
    } catch (err) {
      console.error('[Enterprise Alert Ack Error]', err);
      res.status(500).json({ error: 'Failed to acknowledge alert.' });
    }
  }
);

// 2. Advanced User Intelligence Center
enterpriseAdminRouter.get('/users-intelligence', requirePermission('view_users'), async (req: AdminRequest, res) => {
  try {
    const user = req.adminUser!;
    const data = await getUserIntelligenceList(user.uid, user.role, {
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      provider: typeof req.query.provider === 'string' ? req.query.provider : undefined,
      country: typeof req.query.country === 'string' ? req.query.country : undefined,
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
      page: Number(req.query.page || 1),
      pageSize: Number(req.query.pageSize || 25),
    });
    res.json({ ok: true, ...data });
  } catch (err) {
    console.error('[User Intelligence List Error]', err);
    res.status(500).json({ error: 'Failed to load user intelligence records.' });
  }
});

enterpriseAdminRouter.get('/users-intelligence/:uid', requirePermission('view_users'), async (req: AdminRequest, res) => {
  try {
    const user = req.adminUser!;
    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid) {
      res.status(400).json({ error: 'User UID is required.' });
      return;
    }
    const detail = await getUserIntelligenceDetail(user.uid, user.role, targetUid);
    if (!detail) {
      res.status(404).json({ error: 'User record not found.' });
      return;
    }
    res.json({ ok: true, ...detail });
  } catch (err) {
    console.error('[User Intelligence Detail Error]', err);
    res.status(500).json({ error: 'Failed to load user profile detail.' });
  }
});

enterpriseAdminRouter.post(
  '/users-intelligence/:uid/revoke-sessions',
  requireEnterpriseWrite(['system_admin', 'support_admin']),
  async (req: AdminRequest, res) => {
    try {
      const user = req.adminUser!;
      const targetUid = String(req.params.uid || '').trim();
      if (!targetUid) {
        res.status(400).json({ error: 'User UID is required.' });
        return;
      }
      const revokedCount = await revokeUserAdminSessions(user.uid, user.role, targetUid);
      await recordAuditLog(
        { uid: user.uid, email: user.email, role: user.role },
        'enterprise.revoke_user_sessions',
        'security_event',
        targetUid,
        { revokedCount },
        user.ipAddress
      );
      res.json({ ok: true, revokedCount });
    } catch (err) {
      console.error('[Revoke Sessions Error]', err);
      res.status(500).json({ error: 'Failed to revoke user sessions.' });
    }
  }
);

// 3. Global User Analytics & Map
enterpriseAdminRouter.get('/global-map', requirePermission('view_analytics'), async (req: AdminRequest, res) => {
  try {
    const user = req.adminUser!;
    const data = await getGlobalUserDistribution(user.uid, user.role);
    res.json({ ok: true, ...data });
  } catch (err) {
    console.error('[Global Map Error]', err);
    res.status(500).json({ error: 'Failed to load global user analytics.' });
  }
});

// Safe map configuration — never exposes ARCGIS_API_KEY to the browser
const ESRI_PROXY_LAYERS: Record<string, { arcgisPath: string; publicPath: string }> = {
  satellite: {
    arcgisPath: 'World_Imagery/MapServer/tile',
    publicPath: 'World_Imagery/MapServer/tile',
  },
  streets: {
    arcgisPath: 'World_Street_Map/MapServer/tile',
    publicPath: 'World_Street_Map/MapServer/tile',
  },
  labels: {
    arcgisPath: 'Reference/World_Boundaries_and_Places/MapServer/tile',
    publicPath: 'Reference/World_Boundaries_and_Places/MapServer/tile',
  },
};

enterpriseAdminRouter.get('/map-config', (_req: AdminRequest, res) => {
  const hasArcGisKey = Boolean(process.env.ARCGIS_API_KEY?.trim());
  res.json({
    ok: true,
    hasArcGisKey,
    provider: hasArcGisKey ? 'arcgis_authenticated_proxy' : 'esri_public_raster',
    maxNativeZoom: 18,
    maxZoom: 19,
  });
});

// Authenticated server-side proxy for Esri ArcGIS tiles so private ARCGIS_API_KEY never leaks to frontend
enterpriseAdminRouter.get('/map-tiles/:layer/:z/:y/:x', async (req: AdminRequest, res) => {
  const layer = String(req.params.layer || '').toLowerCase();
  const layerSpec = ESRI_PROXY_LAYERS[layer];
  if (!layerSpec) {
    res.status(400).json({ error: 'Invalid map layer.' });
    return;
  }

  const zRaw = String(req.params.z || '');
  const yRaw = String(req.params.y || '');
  const xRaw = String(req.params.x || '');
  if (!/^\d+$/.test(zRaw) || !/^\d+$/.test(yRaw) || !/^\d+$/.test(xRaw)) {
    res.status(400).json({ error: 'Invalid tile coordinates.' });
    return;
  }

  const z = Number(zRaw);
  const y = Number(yRaw);
  const x = Number(xRaw);
  if (z < 0 || z > 19) {
    res.status(400).json({ error: 'Zoom level out of range.' });
    return;
  }
  const maxIndex = Math.pow(2, z);
  if (x < 0 || x >= maxIndex || y < 0 || y >= maxIndex) {
    res.status(400).json({ error: 'Tile index out of bounds.' });
    return;
  }

  const apiKey = process.env.ARCGIS_API_KEY?.trim();
  const isAuthenticatedImagery = Boolean(apiKey && layer === 'satellite');
  const upstreamUrl = isAuthenticatedImagery
    ? `https://ibasemaps-api.arcgis.com/arcgis/rest/services/${layerSpec.arcgisPath}/${z}/${y}/${x}?token=${encodeURIComponent(apiKey!)}`
    : `https://server.arcgisonline.com/ArcGIS/rest/services/${layerSpec.publicPath}/${z}/${y}/${x}`;

  try {
    const upstream = await fetch(upstreamUrl, {
      signal: AbortSignal.timeout(10000),
      headers: {
        Accept: 'image/jpeg,image/png,image/webp,*/*',
      },
    });
    if (!upstream.ok) {
      res.status(upstream.status === 404 ? 404 : 502).json({ error: 'Upstream imagery tile unavailable.' });
      return;
    }
    const contentType = upstream.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) {
      res.status(502).json({ error: 'Invalid imagery response from provider.' });
      return;
    }
    const arrayBuffer = await upstream.arrayBuffer();
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.status(200).send(Buffer.from(arrayBuffer));
  } catch {
    res.status(504).json({ error: 'Imagery tile request timed out.' });
  }
});

// 4 & 5. AI Operations & Cost Intelligence
enterpriseAdminRouter.get('/ai-ops', requirePermission('view_ai_ops'), async (req: AdminRequest, res) => {
  try {
    const user = req.adminUser!;
    const data = await getAiOpsAndCostData(user.uid, user.role);
    res.json({ ok: true, ...data });
  } catch (err) {
    console.error('[AI Ops Error]', err);
    res.status(500).json({ error: 'Failed to load AI operations & cost intelligence.' });
  }
});

enterpriseAdminRouter.put(
  '/ai-budget',
  requireEnterpriseWrite(['system_admin', 'finance_admin']),
  async (req: AdminRequest, res) => {
    try {
      const user = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const saved = await updateAiBudgetSettings(user.uid, user.role, {
        monthlyBudgetUsd: typeof body.monthlyBudgetUsd === 'number' ? body.monthlyBudgetUsd : undefined,
        alertThresholdPct: typeof body.alertThresholdPct === 'number' ? body.alertThresholdPct : undefined,
        perUserDailyLimit: typeof body.perUserDailyLimit === 'number' ? body.perUserDailyLimit : undefined,
        requestTimeoutMs: typeof body.requestTimeoutMs === 'number' ? body.requestTimeoutMs : undefined,
        disabledModels: Array.isArray(body.disabledModels) ? body.disabledModels.map(String) : undefined,
        fallbackOrder: Array.isArray(body.fallbackOrder) ? body.fallbackOrder.map(String) : undefined,
        providerPricing:
          body.providerPricing && typeof body.providerPricing === 'object'
            ? (body.providerPricing as Record<string, { inputPer1MTokensUsd: number; outputPer1MTokensUsd: number }>)
            : undefined,
      });
      await recordAuditLog(
        { uid: user.uid, email: user.email, role: user.role },
        'enterprise.ai_budget_updated',
        'ai_budget',
        'default',
        {
          monthlyBudgetUsd: saved.monthlyBudgetUsd,
          alertThresholdPct: saved.alertThresholdPct,
          perUserDailyLimit: saved.perUserDailyLimit,
        },
        user.ipAddress
      );
      res.json({ ok: true, budget: saved });
    } catch (err) {
      console.error('[AI Budget Update Error]', err);
      res.status(500).json({ error: 'Failed to update AI budget settings.' });
    }
  }
);

// 8 & 15. Security Operations Center, Emergency Lockdown & RBAC
enterpriseAdminRouter.get('/security-center', requireAdminRole(['super_admin', 'admin']), async (req: AdminRequest, res) => {
  try {
    const user = req.adminUser!;
    const [data, lockdown, customPermsEntries] = await Promise.all([
      getSecurityCenterData(user.uid, user.role),
      getSecurityLockdownState(),
      Promise.resolve([] as Array<{ uid: string; permissions: string[] }>),
    ]);
    const customPermissionsByUid: Record<string, string[]> = {};
    for (const member of data.adminTeam ?? []) {
      customPermissionsByUid[member.uid] = await getUserCustomPermissions(member.uid);
    }
    void customPermsEntries;
    res.json({
      ok: true,
      ...data,
      lockdown,
      delegatablePermissions: DELEGATABLE_CUSTOM_PERMISSIONS,
      customPermissionsByUid,
    });
  } catch (err) {
    console.error('[Security Center Error]', err);
    res.status(500).json({ error: 'Failed to load security operations data.' });
  }
});

// Owner-Controlled Emergency Lockdown
enterpriseAdminRouter.get('/security/lockdown', requireAdminRole(['super_admin', 'admin']), async (_req: AdminRequest, res) => {
  const lockdown = await getSecurityLockdownState(true);
  res.json({ ok: true, lockdown });
});

enterpriseAdminRouter.post(
  '/security/lockdown',
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res) => {
    try {
      const user = req.adminUser!;
      const enabled = Boolean(req.body?.enabled);
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 400) : '';
      const result = await setEmergencyLockdown({
        enabled,
        reason,
        actor: {
          uid: user.uid,
          email: user.email,
          role: user.role,
          ipAddress: user.ipAddress,
        },
      });
      res.json({ ok: true, lockdown: result.state, revokedSessions: result.revokedSessions });
    } catch (err) {
      console.error('[Emergency Lockdown Error]', err);
      res.status(500).json({ error: 'Failed to update Emergency Lockdown state.' });
    }
  }
);

// Revoke a single active admin session (Super Admin only)
enterpriseAdminRouter.post(
  '/sessions/:id/revoke',
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res) => {
    try {
      const user = req.adminUser!;
      const sessionId = Number(req.params.id);
      if (!Number.isInteger(sessionId) || sessionId <= 0) {
        res.status(400).json({ error: 'Valid session ID required.' });
        return;
      }
      const revoked = await withRlsContext('system', 'system_auth', async (tx) => {
        const rows = await tx
          .update(adminSessions)
          .set({ revokedAt: new Date() })
          .where(eq(adminSessions.id, sessionId))
          .returning({ id: adminSessions.id, userUid: adminSessions.userUid });
        return rows[0] ?? null;
      });
      if (!revoked) {
        res.status(404).json({ error: 'Session not found.' });
        return;
      }
      invalidateUserStatusCache(revoked.userUid);
      await recordAuditLog(
        { uid: user.uid, email: user.email, role: user.role },
        'enterprise.session_revoked',
        'admin_session',
        String(sessionId),
        { targetUid: revoked.userUid },
        user.ipAddress
      );
      res.json({ ok: true, sessionId });
    } catch (err) {
      console.error('[Revoke Admin Session Error]', err);
      res.status(500).json({ error: 'Failed to revoke session.' });
    }
  }
);

enterpriseAdminRouter.patch(
  '/security-events/:id/resolve',
  requireEnterpriseWrite(['system_admin']),
  async (req: AdminRequest, res) => {
    try {
      const user = req.adminUser!;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Valid security event ID required.' });
        return;
      }
      await withRlsContext(user.uid, user.role, async (tx) => {
        await tx.update(securityEvents).set({ status: 'resolved' }).where(eq(securityEvents.id, id));
      });
      await recordAuditLog(
        { uid: user.uid, email: user.email, role: user.role },
        'enterprise.security_event_resolved',
        'security_event',
        String(id),
        {},
        user.ipAddress
      );
      res.json({ ok: true, id, status: 'resolved' });
    } catch (err) {
      console.error('[Resolve Security Event Error]', err);
      res.status(500).json({ error: 'Failed to resolve security event.' });
    }
  }
);

enterpriseAdminRouter.put(
  '/rbac/:uid',
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res) => {
    try {
      const user = req.adminUser!;
      const targetUid = String(req.params.uid || '').trim();
      const enterpriseRole = String(req.body?.enterpriseRole || '').trim();
      if (!targetUid || !(enterpriseRole in ENTERPRISE_ROLE_MATRIX)) {
        res.status(400).json({ error: 'Valid target UID and enterpriseRole are required.' });
        return;
      }
      if (enterpriseRole === 'super_admin') {
        res.status(403).json({
          error: 'Forbidden: Use core Super Admin role promotion for full ownership elevation.',
        });
        return;
      }
      await withRlsContext(user.uid, user.role, async (tx) => {
        await tx
          .insert(enterpriseRoleProfiles)
          .values({ userUid: targetUid, enterpriseRole, assignedBy: user.email, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: enterpriseRoleProfiles.userUid,
            set: { enterpriseRole, assignedBy: user.email, updatedAt: new Date() },
          });
      });
      await recordAuditLog(
        { uid: user.uid, email: user.email, role: user.role },
        'enterprise.rbac_updated',
        'rbac',
        targetUid,
        { enterpriseRole },
        user.ipAddress
      );
      void notifySuperAdminRoleChanged({
        actorEmail: user.email,
        actorRole: user.role,
        targetEmail: targetUid,
        targetUid,
        previousRole: 'previous_profile',
        newRole: enterpriseRole,
        scope: 'enterprise_rbac',
        ipAddress: user.ipAddress,
      }).catch(() => undefined);
      res.json({ ok: true, userUid: targetUid, enterpriseRole });
    } catch (err) {
      console.error('[RBAC Update Error]', err);
      res.status(500).json({ error: 'Failed to update enterprise role.' });
    }
  }
);

// Super Admin-only Custom Permissions (strictly non-escalating allowlist)
enterpriseAdminRouter.put(
  '/rbac/:uid/permissions',
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res) => {
    try {
      const user = req.adminUser!;
      const targetUid = String(req.params.uid || '').trim();
      if (!targetUid) {
        res.status(400).json({ error: 'Target UID is required.' });
        return;
      }
      const { allowed, rejected } = sanitizeCustomPermissions(req.body?.permissions);
      if (rejected.length > 0) {
        await recordAuditLog(
          { uid: user.uid, email: user.email, role: user.role },
          'enterprise.custom_permissions_rejected',
          'rbac',
          targetUid,
          { rejected },
          user.ipAddress
        );
        res.status(400).json({
          error: `Core security permissions cannot be delegated via custom overrides: ${rejected.join(', ')}`,
          rejected,
        });
        return;
      }
      const saved = await setUserCustomPermissions({
        actorUid: user.uid,
        actorEmail: user.email,
        actorRole: user.role,
        targetUid,
        permissions: allowed,
      });
      if (!saved.ok) {
        res.status(503).json({
          error: 'Custom permissions require database migration 0004_security_hardening_rls_and_lockdown.sql to be run by the database owner.',
        });
        return;
      }
      await recordAuditLog(
        { uid: user.uid, email: user.email, role: user.role },
        'enterprise.custom_permissions_updated',
        'rbac',
        targetUid,
        { permissions: allowed },
        user.ipAddress
      );
      void notifySuperAdminRoleChanged({
        actorEmail: user.email,
        actorRole: user.role,
        targetEmail: targetUid,
        targetUid,
        previousRole: 'custom_override',
        newRole: allowed.length > 0 ? allowed.join(', ') : 'none',
        scope: 'custom_permissions',
        ipAddress: user.ipAddress,
      }).catch(() => undefined);
      res.json({ ok: true, userUid: targetUid, permissions: allowed });
    } catch (err) {
      console.error('[Custom Permissions Update Error]', err);
      res.status(500).json({ error: 'Failed to update custom permissions.' });
    }
  }
);

// 9, 13 & 14. Server Health, Backups, Announcements, Feature Flags
enterpriseAdminRouter.get('/system-health', requirePermission('view_system_health'), async (req: AdminRequest, res) => {
  try {
    const user = req.adminUser!;
    const data = await getServerAndBackupHealth(user.uid, user.role);
    res.json({ ok: true, ...data });
  } catch (err) {
    console.error('[System Health Error]', err);
    res.status(500).json({ error: 'Failed to load server & backup health.' });
  }
});

enterpriseAdminRouter.post(
  '/backups/snapshot',
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res) => {
    try {
      const user = req.adminUser!;
      const confirmed = req.body?.confirmed === true;
      if (!confirmed) {
        res.status(400).json({ error: 'Explicit confirmation is required to create a snapshot log.' });
        return;
      }
      const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 240) : '';
      const created = await createMetadataBackupLog(user.uid, user.role, notes);
      await recordAuditLog(
        { uid: user.uid, email: user.email, role: user.role },
        'enterprise.backup_snapshot',
        'backup',
        created.id,
        { sizeBytes: created.sizeBytes },
        user.ipAddress
      );
      res.json({ ok: true, backup: created });
    } catch (err) {
      console.error('[Backup Snapshot Error]', err);
      res.status(500).json({ error: 'Failed to record metadata snapshot.' });
    }
  }
);

enterpriseAdminRouter.post(
  '/announcements',
  requireEnterpriseWrite(['system_admin']),
  async (req: AdminRequest, res) => {
    try {
      const user = req.adminUser!;
      const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
      const bodyText = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 1200) : '';
      const severity = ['info', 'warning', 'critical', 'success'].includes(req.body?.severity)
        ? req.body.severity
        : 'info';
      const showBanner = Boolean(req.body?.showBanner);
      if (!title || !bodyText) {
        res.status(400).json({ error: 'Title and message are required.' });
        return;
      }
      const id = `ann-${crypto.randomBytes(6).toString('hex')}`;
      const [created] = await withRlsContext(user.uid, user.role, async (tx) => {
        return tx
          .insert(platformAnnouncements)
          .values({ id, title, body: bodyText, severity, showBanner, isActive: true, createdBy: user.email })
          .returning();
      });
      await recordAuditLog(
        { uid: user.uid, email: user.email, role: user.role },
        'enterprise.announcement_created',
        'announcement',
        id,
        { title, severity },
        user.ipAddress
      );
      res.status(201).json({ ok: true, announcement: created });
    } catch (err) {
      console.error('[Create Announcement Error]', err);
      res.status(500).json({ error: 'Failed to create announcement.' });
    }
  }
);

enterpriseAdminRouter.delete(
  '/announcements/:id',
  requireEnterpriseWrite(['system_admin']),
  async (req: AdminRequest, res) => {
    try {
      const user = req.adminUser!;
      const id = String(req.params.id || '').trim();
      await withRlsContext(user.uid, user.role, async (tx) => {
        await tx.delete(platformAnnouncements).where(eq(platformAnnouncements.id, id));
      });
      res.json({ ok: true, id });
    } catch (err) {
      console.error('[Delete Announcement Error]', err);
      res.status(500).json({ error: 'Failed to delete announcement.' });
    }
  }
);

enterpriseAdminRouter.put(
  '/feature-flags',
  requireEnterpriseWrite(['system_admin']),
  async (req: AdminRequest, res) => {
    try {
      const user = req.adminUser!;
      const key = typeof req.body?.key === 'string' ? req.body.key.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 64) : '';
      const label = typeof req.body?.label === 'string' ? req.body.label.trim().slice(0, 100) : key;
      const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 260) : '';
      const category = ['platform', 'ai', 'billing', 'security'].includes(req.body?.category) ? req.body.category : 'platform';
      const enabled = Boolean(req.body?.enabled);
      if (!key) {
        res.status(400).json({ error: 'Valid feature flag key is required.' });
        return;
      }
      const [saved] = await withRlsContext(user.uid, user.role, async (tx) => {
        return tx
          .insert(platformFeatureFlags)
          .values({ key, label, description, category, enabled, updatedBy: user.email, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: platformFeatureFlags.key,
            set: { label, description, category, enabled, updatedBy: user.email, updatedAt: new Date() },
          })
          .returning();
      });
      await recordAuditLog(
        { uid: user.uid, email: user.email, role: user.role },
        'enterprise.feature_flag_updated',
        'feature_flag',
        key,
        { enabled },
        user.ipAddress
      );
      res.json({ ok: true, flag: saved });
    } catch (err) {
      console.error('[Feature Flag Update Error]', err);
      res.status(500).json({ error: 'Failed to update feature flag.' });
    }
  }
);

// 11. Customer Support Center
enterpriseAdminRouter.get('/support/tickets', async (req: AdminRequest, res) => {
  try {
    const user = req.adminUser!;
    const data = await getAdminSupportTickets(user.uid, user.role);
    res.json({ ok: true, ...data });
  } catch (err) {
    console.error('[Support Tickets Error]', err);
    res.status(500).json({ error: 'Failed to load support tickets.' });
  }
});

enterpriseAdminRouter.patch(
  '/support/tickets/:id',
  requireEnterpriseWrite(['support_admin', 'system_admin']),
  async (req: AdminRequest, res) => {
    try {
      const user = req.adminUser!;
      const id = String(req.params.id || '').trim();
      const status = ['open', 'in_progress', 'resolved', 'closed'].includes(req.body?.status)
        ? req.body.status
        : undefined;
      const priority = ['low', 'medium', 'high', 'urgent'].includes(req.body?.priority)
        ? req.body.priority
        : undefined;
      if (!status && !priority) {
        res.status(400).json({ error: 'Status or priority is required.' });
        return;
      }
      await withRlsContext(user.uid, user.role, async (tx) => {
        await tx
          .update(supportTickets)
          .set({
            ...(status ? { status } : {}),
            ...(priority ? { priority } : {}),
            assignedTo: user.email,
            updatedAt: new Date(),
          })
          .where(eq(supportTickets.id, id));
      });
      await recordAuditLog(
        { uid: user.uid, email: user.email, role: user.role },
        'enterprise.ticket_updated',
        'support_ticket',
        id,
        { status, priority },
        user.ipAddress
      );
      res.json({ ok: true, id, status, priority });
    } catch (err) {
      console.error('[Ticket Update Error]', err);
      res.status(500).json({ error: 'Failed to update ticket.' });
    }
  }
);

enterpriseAdminRouter.post(
  '/support/tickets/:id/reply',
  requireEnterpriseWrite(['support_admin', 'system_admin']),
  async (req: AdminRequest, res) => {
    try {
      const user = req.adminUser!;
      const ticketId = String(req.params.id || '').trim();
      const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';
      if (!ticketId || !message) {
        res.status(400).json({ error: 'Ticket ID and reply message are required.' });
        return;
      }
      const msgId = `msg-${crypto.randomBytes(6).toString('hex')}`;
      await withRlsContext(user.uid, user.role, async (tx) => {
        await tx.insert(supportTicketMessages).values({
          id: msgId,
          ticketId,
          senderUid: user.uid,
          senderEmail: user.email,
          senderRole: user.role === 'support' ? 'support' : 'admin',
          message,
        });
        await tx
          .update(supportTickets)
          .set({ status: 'in_progress', assignedTo: user.email, updatedAt: new Date() })
          .where(eq(supportTickets.id, ticketId));
      });
      res.status(201).json({ ok: true, messageId: msgId });
    } catch (err) {
      console.error('[Ticket Reply Error]', err);
      res.status(500).json({ error: 'Failed to send reply.' });
    }
  }
);

// 7. Discount Codes & Coupons
enterpriseAdminRouter.get('/coupons', requirePermission('manage_coupons'), async (req: AdminRequest, res) => {
  try {
    const user = req.adminUser!;
    const coupons = await listCoupons(user.uid, user.role);
    res.json({ ok: true, coupons });
  } catch (err) {
    console.error('[List Coupons Error]', err);
    res.status(500).json({ error: 'Failed to load discount coupons.' });
  }
});

enterpriseAdminRouter.post(
  '/coupons',
  requireEnterpriseWrite(['finance_admin', 'system_admin']),
  async (req: AdminRequest, res) => {
    try {
      const user = req.adminUser!;
      const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32) : '';
      const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 200) : '';
      const discountType = ['percent', 'fixed_usd', 'credits'].includes(req.body?.discountType)
        ? req.body.discountType
        : 'percent';
      const discountValue = Math.max(1, Math.min(100000, Math.round(Number(req.body?.discountValue || 10))));
      const maxUses = Math.max(1, Math.min(1_000_000, Math.round(Number(req.body?.maxUses || 100))));
      if (!code || code.length < 3) {
        res.status(400).json({ error: 'Coupon code must be at least 3 alphanumeric characters.' });
        return;
      }
      if (discountType === 'percent' && discountValue > 100) {
        res.status(400).json({ error: 'Percentage discount cannot exceed 100%.' });
        return;
      }
      const [created] = await withRlsContext(user.uid, user.role, async (tx) => {
        return tx
          .insert(discountCoupons)
          .values({ code, description, discountType, discountValue, maxUses, isActive: true, createdBy: user.email })
          .returning();
      });
      await recordAuditLog(
        { uid: user.uid, email: user.email, role: user.role },
        'enterprise.coupon_created',
        'coupon',
        code,
        { discountType, discountValue, maxUses },
        user.ipAddress
      );
      res.status(201).json({ ok: true, coupon: created });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('unique') || msg.toLowerCase().includes('duplicate')) {
        res.status(409).json({ error: 'Coupon code already exists.' });
        return;
      }
      console.error('[Create Coupon Error]', err);
      res.status(500).json({ error: 'Failed to create coupon.' });
    }
  }
);

enterpriseAdminRouter.patch(
  '/coupons/:id',
  requireEnterpriseWrite(['finance_admin', 'system_admin']),
  async (req: AdminRequest, res) => {
    try {
      const user = req.adminUser!;
      const id = Number(req.params.id);
      const isActive = Boolean(req.body?.isActive);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Valid coupon ID is required.' });
        return;
      }
      await withRlsContext(user.uid, user.role, async (tx) => {
        await tx.update(discountCoupons).set({ isActive }).where(eq(discountCoupons.id, id));
      });
      res.json({ ok: true, id, isActive });
    } catch (err) {
      console.error('[Toggle Coupon Error]', err);
      res.status(500).json({ error: 'Failed to update coupon.' });
    }
  }
);

// 12. AI Admin Assistant (uses the platform's configured AI APIs grounded in real PostgreSQL data)
enterpriseAdminRouter.get('/assistant/status', async (_req: AdminRequest, res) => {
  try {
    const status = await getAdminAssistantStatus();
    res.json({ ok: true, ...status });
  } catch (err) {
    console.error('[AI Admin Assistant Status Error]', err);
    res.status(500).json({ error: 'Unable to check AI provider status.' });
  }
});

enterpriseAdminRouter.post('/assistant/ask', async (req: AdminRequest, res) => {
  try {
    const user = req.adminUser!;
    const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 600) : '';
    if (!question) {
      res.status(400).json({ error: 'Please enter a question for the AI Admin Assistant.' });
      return;
    }
    const rawHistory = Array.isArray(req.body?.history) ? (req.body.history as AssistantHistoryMessage[]) : undefined;
    const reply = await answerAdminAssistantQuestion(user.uid, user.role, question, rawHistory);
    res.json({ ok: true, ...reply });
  } catch (err) {
    console.error('[AI Admin Assistant Error]', err);
    res.status(500).json({ error: 'Unable to answer right now. Please try again.' });
  }
});

// Safe read-only DNS-01 TXT record verification helper for cPanel Wildcard SSL
enterpriseAdminRouter.post('/ssl/check-txt', async (req: AdminRequest, res) => {
  try {
    const domain = typeof req.body?.domain === 'string' ? req.body.domain : '';
    const result = await checkPublicDnsTxtRecord(domain);
    res.json({ ok: true, ...result });
  } catch (err) {
    console.error('[SSL TXT Check Error]', err);
    res.status(500).json({ error: 'DNS TXT lookup failed.' });
  }
});

// Read-only deployment & database migration monitoring report (zero secrets exposed)
enterpriseAdminRouter.get('/deployment-status', requirePermission('view_system_health'), async (_req: AdminRequest, res) => {
  try {
    const reportDir = path.resolve(process.cwd(), 'deployments');
    const latestPath = path.join(reportDir, 'latest.json');
    const historyPath = path.join(reportDir, 'history.jsonl');

    let latest: Record<string, unknown> | null = null;
    if (fs.existsSync(latestPath)) {
      try {
        latest = JSON.parse(fs.readFileSync(latestPath, 'utf8')) as Record<string, unknown>;
      } catch {
        latest = null;
      }
    }

    let history: Array<Record<string, unknown>> = [];
    if (fs.existsSync(historyPath)) {
      try {
        history = fs
          .readFileSync(historyPath, 'utf8')
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(-20)
          .reverse()
          .map((l) => {
            try {
              return JSON.parse(l) as Record<string, unknown>;
            } catch {
              return null;
            }
          })
          .filter((item): item is Record<string, unknown> => item !== null);
      } catch {
        history = [];
      }
    }

    const dbHealth = await checkDatabaseHealth();
    let appliedMigrations: Array<{ id: string; applied_at: string; execution_ms: number }> = [];
    let catalogRequiredColumnsPresent: string[] = [];
    let catalogTotalColumns = 0;

    if (dbHealth.connected) {
      try {
        const pool = createPool();
        const migCheck = await pool.query<{ exists: boolean }>(`
          SELECT EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = 'schema_migrations'
          ) AS exists
        `);
        if (migCheck.rows[0]?.exists) {
          const mRows = await pool.query<{ id: string; applied_at: string; execution_ms: number }>(
            'SELECT id, applied_at::text, execution_ms FROM public.schema_migrations ORDER BY id DESC LIMIT 25'
          );
          appliedMigrations = mRows.rows;
        }
        const colRows = await pool.query<{ column_name: string }>(
          `SELECT column_name
           FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = 'workspace_integrations_catalog'`
        );
        catalogTotalColumns = colRows.rowCount ?? 0;
        const required = ['docs_url', 'terms_url', 'pricing_url', 'provider_rules_url', 'credentials_url'];
        const presentSet = new Set(colRows.rows.map((r) => r.column_name));
        catalogRequiredColumnsPresent = required.filter((c) => presentSet.has(c));
      } catch {
        // Keep read-only report resilient even if schema metadata lookup fails
      }
    }

    res.json({
      ok: true,
      latest,
      history,
      database: {
        connected: dbHealth.connected,
        configured: dbHealth.configured,
        appliedMigrations,
        workspaceIntegrationsCatalog: {
          totalColumns: catalogTotalColumns,
          requiredColumnsPresent: catalogRequiredColumnsPresent,
          allRequiredColumnsPresent: catalogRequiredColumnsPresent.length === 5,
        },
      },
    });
  } catch (err) {
    console.error('[Deployment Status Error]', err);
    res.status(500).json({ error: 'Unable to load deployment status.' });
  }
});
