import crypto from 'node:crypto';
import { Router, type Request } from 'express';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { withRlsContext } from '../../db/index.ts';
import { sanitizeWatermarkTargetUrl } from '../../shared/watermark/selvixBadge.ts';
import {
  adminCredentials,
  aiSystemSettings,
  auditLogs,
  paymentTransactions,
  planConfigs,
  platformIntegrations,
  platformTemplates,
  publishedDeployments,
  userAuthAccounts,
  userProjects,
  userRoles,
  users,
} from '../../db/schema.ts';
import type {
  AdminDeploymentRecord,
  AdminProjectRecord,
  AdminUserRecord,
  AnalyticsDateRange,
  CustomerStoryMetricDTO,
  GoogleWorkspaceServiceType,
  PlatformRole,
  WatermarkOverride,
  WorkspaceIntegrationAuthType,
} from '../../shared/types/models.ts';
import {
  AdminRequest,
  isValidPlatformRole,
  requireAdminAuth,
  requireAdminRole,
} from '../middleware/adminAuth.ts';
import { getAdminPlatformAnalytics } from '../services/admin/analyticsService.ts';
import { recordAuditLog } from '../services/admin/auditService.ts';
import { encryptSecret } from '../services/admin/cryptoSecurity.ts';
import {
  invalidateUserStatusCache,
  revokePrivilegedSessionsForUser,
} from '../services/admin/securityControlService.ts';
import {
  invalidateSuperAdminRecipientCache,
  notifySuperAdminRoleChanged,
  notifySuperAdminSecuritySettingChanged,
} from '../services/admin/securityAlertEmailService.ts';
import { maskEmailAddress } from '../services/nextsmsService.ts';
import {
  createAdminNotification,
  deleteAdminNotification,
  getAdminNotificationsOverview,
  removeNotificationRingtone,
  saveNotificationImageAsset,
  saveNotificationRingtoneAsset,
  updateNotificationSoundSettings,
} from '../services/admin/notificationService.ts';
import {
  ensurePlatformCatalogSeeded,
  getDecryptedIntegrationTokens,
  getEffectiveGeminiRuntimeConfig,
  getSafeAIConfigSummary,
  getSafeIntegrationsSummary,
  invalidatePublicCatalogCache,
  normalizeGatewayRules,
  normalizeSupportedGeminiModel,
  resolveEffectiveWatermark,
  restoreDefaultTemplates,
} from '../services/admin/platformCatalogService.ts';
import { STARTER_TEMPLATES } from '../../shared/templates/starterTemplates.ts';
import { buildCustomTemplateFiles } from '../../shared/templates/templateResolver.ts';
import {
  getAllReferralsAdmin,
  updateReferralSettingsAdmin,
  updateReferralStatusAdmin,
} from '../services/admin/referralService.ts';
import {
  getDecryptedHostingInfrastructure,
  isAllowedVpsAgentUrl,
  saveAdminHostingInfrastructure,
} from '../services/deployment/vpsInfrastructure.ts';
import {
  checkDomainConnectionAndSsl,
  getAdminDomainManagementData,
  getEffectiveDomainConfig,
  saveAdminDomainConfig,
} from '../services/deployment/domainManagementService.ts';
import { computeRevenueSummary } from '../services/payments/palmPesaService.ts';
import { getEnvDomainDefaults } from '../../shared/config/domainConfig.ts';
import { createGeminiClientWithKey } from '../services/ai/geminiClient.ts';
import {
  getRawLegalDocuments,
  isValidLegalDocumentId,
  resetAdminLegalDocument,
  saveAdminLegalDocument,
} from '../services/admin/legalDocumentsService.ts';
import {
  deleteAdminCustomerStory,
  getAdminCustomerStories,
  restoreDefaultCustomerStories,
  saveAdminCustomerStory,
} from '../services/admin/customerStoriesService.ts';
import {
  deleteAdminWorkspaceIntegration,
  getAdminWorkspaceIntegrationsCatalog,
  restoreDefaultWorkspaceIntegrations,
  saveAdminWorkspaceIntegration,
} from '../services/admin/workspaceIntegrationsService.ts';
import {
  deleteAdminSolutionPage,
  getAdminSolutionsPages,
  restoreDefaultSolutionsPages,
  saveAdminSolutionPage,
} from '../services/admin/solutionsService.ts';
import {
  getAdminLandingMarquee,
  restoreDefaultLandingMarquee,
  saveAdminLandingMarquee,
} from '../services/admin/landingMarqueeService.ts';
import {
  getAdminLandingStack,
  restoreDefaultLandingStack,
  saveAdminLandingStack,
} from '../services/admin/landingStackService.ts';
import {
  getAdminStackStudioLogos,
  resetAdminStackStudioLogos,
  saveAdminStackStudioLogos,
} from '../services/admin/stackStudioLogosService.ts';
import { mergeAndEncryptOAuthPair } from '../services/admin/oauthConfigHelper.ts';
import {
  appendEmailCampaignHistory,
  getEmailBrandingConfig,
  getEmailCampaignHistory,
  saveEmailBrandingConfig,
  saveUploadedEmailImageAsset,
} from '../services/admin/emailPlatformConfigService.ts';
import {
  getEmailDeliveryStatus,
  resolveResendFromAddress,
  sendAdminManualNotificationEmail,
  sendPaymentReceiptEmail,
} from '../services/emailService.ts';

async function resolvePublicMediaOrigin(req: Request): Promise<string> {
  const domainCfg = await getEffectiveDomainConfig().catch(() => null);
  const hostHeader = String(req.headers['x-forwarded-host'] || req.get('host') || '')
    .split(',')[0]
    .trim();
  if (hostHeader) {
    const isLocal = hostHeader.startsWith('localhost') || hostHeader.startsWith('127.0.0.1');
    const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const proto = isLocal ? (rawProto === 'https' ? 'https' : 'http') : 'https';
    return `${proto}://${hostHeader}`;
  }
  return domainCfg?.studioUrl || 'https://builder.selvixtech.online';
}

export const adminRouter = Router();

// Every single route under /api/admin requires verified backend authentication & admin-tier RBAC role
adminRouter.use(requireAdminAuth);
adminRouter.use(requireAdminRole(['super_admin', 'admin', 'support']));

function isSafeImageSrc(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true; // empty clears preview image cleanly
  if (
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/api/media/')
  ) {
    return true;
  }
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return true;
  try {
    const url = new URL(trimmed);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function slugifyTemplateId(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || `template-${Date.now()}`;
}

/**
 * GET /api/admin/overview
 */
adminRouter.get('/overview', requireAdminRole(['super_admin', 'admin']), async (req: AdminRequest, res) => {
  try {
    await ensurePlatformCatalogSeeded();
    const actor = req.adminUser!;
    const data = await withRlsContext(actor.uid, actor.role, async (tx) => {
      const userRows = await tx.select().from(users);
      const roleRows = await tx.select().from(userRoles);
      const tplRows = await tx.select().from(platformTemplates);
      const planRows = await tx.select().from(planConfigs);
      const recentAudits = await tx.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(10);

      const roleCounts = { super_admin: 0, admin: 0, support: 0, user: 0 };
      for (const r of roleRows) {
        if (r.role in roleCounts) {
          roleCounts[r.role as PlatformRole] += 1;
        }
      }

      const totalCreditsPool = userRows.reduce((sum, u) => sum + u.creditsBalance, 0);

      return {
        totalUsers: userRows.length,
        activeUsers: userRows.filter((u) => u.status === 'active').length,
        totalCreditsPool,
        activeTemplates: tplRows.filter((t) => t.isActive).length,
        totalPlans: planRows.length,
        roleCounts,
        recentAudits: recentAudits.map((a) => ({
          ...a,
          createdAt: a.createdAt.toISOString(),
        })),
      };
    });

    const aiConfig = await getSafeAIConfigSummary(actor.uid, actor.role);
    res.json({ ...data, aiConfig });
  } catch (err) {
    console.error('[Admin Overview Error]', err);
    res.status(500).json({ error: 'Failed to load admin overview.' });
  }
});

/**
 * GET /api/admin/users
 */
adminRouter.get('/users', requireAdminRole(['super_admin', 'admin']), async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const list: AdminUserRecord[] = await withRlsContext(actor.uid, actor.role, async (tx) => {
      const userRows = await tx.select().from(users).orderBy(desc(users.createdAt));
      const roleRows = await tx.select().from(userRoles);

      const roleByUserId = new Map<number, PlatformRole>();
      for (const r of roleRows) {
        roleByUserId.set(
          r.userId,
          isValidPlatformRole(r.role) ? r.role : 'user'
        );
      }

      return userRows.map((u) => ({
        id: u.id,
        uid: u.uid,
        email: u.email,
        fullName: u.fullName,
        workspaceName: u.workspaceName,
        region: u.region,
        planTier: u.planTier,
        creditsBalance: u.creditsBalance,
        monthlyCreditsLimit: u.monthlyCreditsLimit,
        topUpCredits: u.topUpCredits,
        status: u.status === 'suspended' ? 'suspended' : 'active',
        watermarkOverride:
          u.watermarkOverride === 'force_on'
            ? 'force_on'
            : u.watermarkOverride === 'force_off'
            ? 'force_off'
            : 'auto',
        templatesEnabled: Boolean(u.templatesEnabled),
        role: roleByUserId.get(u.id) ?? 'user',
        lastActiveAt: u.lastActiveAt ? u.lastActiveAt.toISOString() : null,
        createdAt: u.createdAt ? u.createdAt.toISOString() : null,
      }));
    });

    res.json({ users: list });
  } catch (err) {
    console.error('[Admin Users List Error]', err);
    res.status(500).json({ error: 'Failed to load user directory.' });
  }
});

/**
 * POST /api/admin/users
 * Admin / Super Admin only: Create or onboard a user with validated RBAC checks.
 */
adminRouter.post(
  '/users',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
      const planTier = typeof body.planTier === 'string' ? body.planTier.trim() : 'Free';
      const initialCredits =
        typeof body.creditsBalance === 'number' && Number.isFinite(body.creditsBalance)
          ? Math.max(0, Math.round(body.creditsBalance))
          : 30;
      const requestedRole = isValidPlatformRole(body.role) ? body.role : 'user';

      if (!email || !email.includes('@')) {
        res.status(400).json({ error: 'Valid email is required.' });
        return;
      }

      if (actor.role !== 'super_admin' && requestedRole !== 'user') {
        await recordAuditLog(
          actor,
          'PRIVILEGE_ESCALATION_BLOCKED',
          'user',
          email,
          { attemptedRole: requestedRole },
          actor.ipAddress
        );
        res.status(403).json({
          error: 'Forbidden: Only Super Admin can create privileged accounts (support, admin, super_admin).',
        });
        return;
      }

      const created = await withRlsContext(actor.uid, actor.role, async (tx) => {
        const existing = await tx.select().from(users).where(eq(users.email, email));
        if (existing[0]) {
          throw new Error('USER_EXISTS');
        }
        const uid = `usr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const inserted = await tx
          .insert(users)
          .values({
            uid,
            email,
            fullName: fullName || email.split('@')[0],
            workspaceName: `${fullName || email.split('@')[0]}'s Workspace`,
            planTier,
            creditsBalance: initialCredits,
            monthlyCreditsLimit: initialCredits,
            topUpCredits: 0,
            status: 'active',
          })
          .returning();

        await tx.insert(userRoles).values({
          userId: inserted[0].id,
          role: requestedRole,
          assignedByUid: actor.uid,
        });

        return inserted[0];
      });

      await recordAuditLog(
        actor,
        'USER_CREATED',
        'user',
        created.uid,
        { email, role: requestedRole, creditsBalance: initialCredits, planTier },
        actor.ipAddress
      );

      res.status(201).json({ ok: true, uid: created.uid });
    } catch (err) {
      if (err instanceof Error && err.message === 'USER_EXISTS') {
        res.status(409).json({ error: 'A user with this email already exists.' });
        return;
      }
      console.error('[Admin Create User Error]', err);
      res.status(500).json({ error: 'Failed to create user.' });
    }
  }
);

/**
 * PATCH /api/admin/users/:uid/credits
 * Add, subtract, or set exact credits for any user.
 */
adminRouter.patch('/users/:uid/credits', requireAdminRole(['super_admin', 'admin']), async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const targetUid = req.params.uid;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const delta =
      typeof body.delta === 'number' && Number.isFinite(body.delta)
        ? Math.round(body.delta)
        : undefined;
    const exactCredits =
      typeof body.creditsBalance === 'number' && Number.isFinite(body.creditsBalance)
        ? Math.max(0, Math.round(body.creditsBalance))
        : undefined;
    const planTier =
      typeof body.planTier === 'string' && body.planTier.trim() ? body.planTier.trim() : undefined;
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 200) : 'Admin adjustment';

    if (delta === undefined && exactCredits === undefined && !planTier) {
      res.status(400).json({ error: 'Provide delta, creditsBalance, or planTier.' });
      return;
    }

    const updated = await withRlsContext(actor.uid, actor.role, async (tx) => {
      const rows = await tx.select().from(users).where(eq(users.uid, targetUid));
      if (!rows[0]) return null;
      const current = rows[0];

      const nextBalance =
        exactCredits !== undefined
          ? exactCredits
          : Math.max(0, current.creditsBalance + (delta ?? 0));

      const nextTopUp =
        delta !== undefined && delta > 0
          ? current.topUpCredits + delta
          : current.topUpCredits;

      const saved = await tx
        .update(users)
        .set({
          creditsBalance: nextBalance,
          topUpCredits: nextTopUp,
          planTier: planTier ?? current.planTier,
        })
        .where(eq(users.id, current.id))
        .returning();

      return { previous: current, next: saved[0] };
    });

    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    await recordAuditLog(
      actor,
      'USER_CREDITS_UPDATED',
      'user',
      targetUid,
      {
        email: updated.next.email,
        previousCredits: updated.previous.creditsBalance,
        newCredits: updated.next.creditsBalance,
        delta: delta ?? null,
        planTier: updated.next.planTier,
        reason,
      },
      actor.ipAddress
    );

    res.json({ ok: true, user: updated.next });
  } catch (err) {
    console.error('[Admin Update Credits Error]', err);
    res.status(500).json({ error: 'Failed to update user credits.' });
  }
});

/**
 * PATCH /api/admin/users/:uid/role
 * Change a user's RBAC role in `user_roles` with strict escalation protection.
 */
adminRouter.patch(
  '/users/:uid/role',
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const targetUid = req.params.uid;
      const nextRole = req.body?.role;

      if (!isValidPlatformRole(nextRole)) {
        res.status(400).json({ error: 'Invalid role. Must be super_admin, admin, support, or user.' });
        return;
      }

      if (actor.role !== 'super_admin') {
        await recordAuditLog(
          actor,
          'PRIVILEGE_ESCALATION_BLOCKED',
          'user',
          targetUid,
          { attemptedRole: nextRole },
          actor.ipAddress
        );
        res.status(403).json({
          error: 'Forbidden: Only Super Admin can assign or modify user roles.',
        });
        return;
      }

      const result = await withRlsContext(actor.uid, actor.role, async (tx) => {
        const userRows = await tx.select().from(users).where(eq(users.uid, targetUid));
        if (!userRows[0]) return { error: 'NOT_FOUND' as const };
        const targetUser = userRows[0];

        const existingRoleRows = await tx
          .select()
          .from(userRoles)
          .where(eq(userRoles.userId, targetUser.id));
        const previousRole = existingRoleRows[0]?.role ?? 'user';

        if (actor.role !== 'super_admin' && previousRole === 'super_admin') {
          return { error: 'ESCALATION_BLOCKED' as const };
        }

        if (previousRole === 'super_admin' && nextRole !== 'super_admin') {
          const allSupers = await tx
            .select()
            .from(userRoles)
            .where(eq(userRoles.role, 'super_admin'));
          if (allSupers.length <= 1) {
            return { error: 'LAST_SUPER_ADMIN' as const };
          }
        }

        await tx
          .insert(userRoles)
          .values({
            userId: targetUser.id,
            role: nextRole,
            assignedByUid: actor.uid,
          })
          .onConflictDoUpdate({
            target: userRoles.userId,
            set: {
              role: nextRole,
              assignedByUid: actor.uid,
              updatedAt: new Date(),
            },
          });

        return { ok: true as const, email: targetUser.email, previousRole };
      });

      if ('error' in result) {
        if (result.error === 'NOT_FOUND') {
          res.status(404).json({ error: 'User not found.' });
          return;
        }
        if (result.error === 'LAST_SUPER_ADMIN') {
          res.status(400).json({ error: 'Cannot demote the last remaining Super Admin.' });
          return;
        }
        res.status(403).json({ error: 'Forbidden: Cannot modify a Super Admin role.' });
        return;
      }

      // Immediately revoke obsolete privileged sessions & invalidate cached auth status on role change
      const revokedSessions =
        result.previousRole !== nextRole ? await revokePrivilegedSessionsForUser(targetUid) : 0;

      await recordAuditLog(
        actor,
        'USER_ROLE_CHANGED',
        'user',
        targetUid,
        {
          email: result.email,
          previousRole: result.previousRole,
          newRole: nextRole,
          revokedSessions,
        },
        actor.ipAddress
      );
      if (result.previousRole === 'super_admin' || nextRole === 'super_admin') {
        invalidateSuperAdminRecipientCache();
      }
      if (result.previousRole !== nextRole) {
        void notifySuperAdminRoleChanged({
          actorEmail: actor.email,
          actorRole: actor.role,
          targetEmail: result.email,
          targetUid,
          previousRole: result.previousRole,
          newRole: nextRole,
          scope: 'platform_role',
          ipAddress: actor.ipAddress,
          revokedSessions,
        }).catch(() => undefined);
      }

      res.json({ ok: true, role: nextRole, revokedSessions });
    } catch (err) {
      console.error('[Admin Role Change Error]', err);
      res.status(500).json({ error: 'Failed to update user role.' });
    }
  }
);

/**
 * PATCH /api/admin/users/:uid/status
 */
adminRouter.patch(
  '/users/:uid/status',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const targetUid = req.params.uid;
      const status = req.body?.status === 'suspended' ? 'suspended' : 'active';

      if (targetUid === actor.uid && status === 'suspended') {
        res.status(400).json({ error: 'You cannot suspend your own active admin account.' });
        return;
      }

      const updated = await withRlsContext(actor.uid, actor.role, async (tx) => {
        const targetRows = await tx.select().from(users).where(eq(users.uid, targetUid)).limit(1);
        const target = targetRows[0];
        if (!target) return { notFound: true as const };

        if (actor.role !== 'super_admin') {
          const roleRows = await tx
            .select({ role: userRoles.role })
            .from(userRoles)
            .where(eq(userRoles.userId, target.id))
            .limit(1);
          const targetRole = roleRows[0]?.role ?? 'user';
          if (targetRole === 'super_admin' || targetRole === 'admin') {
            return { forbidden: true as const };
          }
        }

        const rows = await tx
          .update(users)
          .set({ status })
          .where(eq(users.id, target.id))
          .returning();
        return { ok: true as const, user: rows[0] };
      });

      if ('notFound' in updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      if ('forbidden' in updated) {
        res.status(403).json({ error: 'Forbidden: Only Super Admin can modify administrator account status.' });
        return;
      }

      if (status === 'suspended') {
        await revokePrivilegedSessionsForUser(targetUid);
      } else {
        invalidateUserStatusCache(targetUid);
      }

      await recordAuditLog(
        actor,
        'USER_STATUS_CHANGED',
        'user',
        targetUid,
        { email: updated.user.email, status },
        actor.ipAddress
      );

      res.json({ ok: true, status });
    } catch (err) {
      console.error('[Admin Status Update Error]', err);
      res.status(500).json({ error: 'Failed to update user status.' });
    }
  }
);

/**
 * DELETE /api/admin/users/:uid
 * Safely deletes a single user account and its owned app records while preserving revenue ledger rows.
 */
adminRouter.delete(
  '/users/:uid',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const targetUid = (req.params.uid ?? '').trim();
      if (!targetUid) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }
      if (targetUid === actor.uid) {
        res.status(400).json({ error: 'You cannot delete your own active admin account.' });
        return;
      }

      const deleted = await withRlsContext(actor.uid, actor.role, async (tx) => {
        const targetRows = await tx
          .select({ id: users.id, uid: users.uid, email: users.email })
          .from(users)
          .where(eq(users.uid, targetUid))
          .limit(1);
        const target = targetRows[0];
        if (!target) return { notFound: true as const };

        const roleRows = await tx
          .select({ role: userRoles.role })
          .from(userRoles)
          .where(eq(userRoles.userId, target.id));
        const targetRole = roleRows[0]?.role ?? 'user';
        if ((targetRole === 'super_admin' || targetRole === 'admin') && actor.role !== 'super_admin') {
          return { forbidden: true as const };
        }

        await tx.delete(publishedDeployments).where(eq(publishedDeployments.ownerUid, targetUid));
        await tx.delete(userProjects).where(eq(userProjects.ownerUid, targetUid));
        await tx.delete(userAuthAccounts).where(eq(userAuthAccounts.uid, targetUid));
        await tx.delete(userRoles).where(eq(userRoles.userId, target.id));
        await tx.delete(users).where(eq(users.id, target.id));
        return { ok: true as const, email: target.email, role: targetRole };
      });

      if ('notFound' in deleted) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      if ('forbidden' in deleted) {
        res.status(403).json({ error: 'Only a Super Admin can delete administrator accounts.' });
        return;
      }

      await revokePrivilegedSessionsForUser(targetUid);

      await recordAuditLog(
        actor,
        'USER_DELETED',
        'user',
        targetUid,
        { email: deleted.email, role: deleted.role },
        actor.ipAddress
      );

      res.json({ ok: true, deletedUid: targetUid });
    } catch (err) {
      console.error('[Admin Delete User Error]', err);
      res.status(500).json({ error: 'Failed to delete user.' });
    }
  }
);

/**
 * POST /api/admin/users/bulk-delete
 * Safely deletes multiple selected user accounts in a single transaction.
 */
adminRouter.post(
  '/users/bulk-delete',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const rawUids = Array.isArray(req.body?.uids) ? req.body.uids : [];
      const uniqueUids: string[] = Array.from(
        new Set(
          rawUids
            .map((v: unknown) => (typeof v === 'string' ? v.trim() : ''))
            .filter((v: string) => v.length > 0 && v.length <= 128)
        )
      );

      if (uniqueUids.length === 0) {
        res.status(400).json({ error: 'Select at least one user to delete.' });
        return;
      }

      const result = await withRlsContext(actor.uid, actor.role, async (tx) => {
        const candidates = await tx
          .select({ id: users.id, uid: users.uid, email: users.email })
          .from(users)
          .where(inArray(users.uid, uniqueUids));

        const candidateIds = candidates.map((c) => c.id);
        const roleRows =
          candidateIds.length > 0
            ? await tx
                .select({ userId: userRoles.userId, role: userRoles.role })
                .from(userRoles)
                .where(inArray(userRoles.userId, candidateIds))
            : [];
        const roleMap = new Map(roleRows.map((r) => [r.userId, r.role]));

        const deletable: typeof candidates = [];
        const skippedUids: string[] = [];

        for (const c of candidates) {
          const r = roleMap.get(c.id) ?? 'user';
          if (c.uid === actor.uid) {
            skippedUids.push(c.uid);
            continue;
          }
          if ((r === 'super_admin' || r === 'admin') && actor.role !== 'super_admin') {
            skippedUids.push(c.uid);
            continue;
          }
          deletable.push(c);
        }

        if (deletable.length > 0) {
          const delUids = deletable.map((d) => d.uid);
          const delIds = deletable.map((d) => d.id);
          await tx.delete(publishedDeployments).where(inArray(publishedDeployments.ownerUid, delUids));
          await tx.delete(userProjects).where(inArray(userProjects.ownerUid, delUids));
          await tx.delete(userAuthAccounts).where(inArray(userAuthAccounts.uid, delUids));
          await tx.delete(userRoles).where(inArray(userRoles.userId, delIds));
          await tx.delete(users).where(inArray(users.id, delIds));
        }

        return {
          deletedUids: deletable.map((d) => d.uid),
          deletedEmails: deletable.map((d) => d.email),
          skippedUids,
        };
      });

      for (const delUid of result.deletedUids) {
        await revokePrivilegedSessionsForUser(delUid);
      }

      await recordAuditLog(
        actor,
        'USERS_BULK_DELETED',
        'user',
        `bulk:${result.deletedUids.length}`,
        {
          deletedCount: result.deletedUids.length,
          skippedCount: result.skippedUids.length,
          deletedEmails: result.deletedEmails.slice(0, 25),
        },
        actor.ipAddress
      );

      res.json({
        ok: true,
        deletedCount: result.deletedUids.length,
        deletedUids: result.deletedUids,
        skippedUids: result.skippedUids,
      });
    } catch (err) {
      console.error('[Admin Bulk Delete Users Error]', err);
      res.status(500).json({ error: 'Failed to delete selected users.' });
    }
  }
);

/**
 * PATCH /api/admin/users/:uid/templates
 * Enable or disable starter templates access individually for a specific user account.
 */
adminRouter.patch(
  '/users/:uid/templates',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      await ensurePlatformCatalogSeeded();
      const actor = req.adminUser!;
      const targetUid = req.params.uid;
      const templatesEnabled = req.body?.templatesEnabled === true;

      const updated = await withRlsContext(actor.uid, actor.role, async (tx) => {
        const rows = await tx
          .update(users)
          .set({ templatesEnabled })
          .where(eq(users.uid, targetUid))
          .returning();
        return rows[0] ?? null;
      });

      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      await recordAuditLog(
        actor,
        'USER_TEMPLATES_ACCESS_CHANGED',
        'user',
        targetUid,
        { email: updated.email, templatesEnabled },
        actor.ipAddress
      );

      res.json({ ok: true, templatesEnabled });
    } catch (err) {
      console.error('[Admin User Templates Access Error]', err);
      res.status(500).json({ error: 'Failed to update user templates access.' });
    }
  }
);

/**
 * Templates Management (Add, edit preview images/details, delete one, delete selected/all, restore defaults)
 */
adminRouter.get('/templates', async (req: AdminRequest, res) => {
  try {
    await ensurePlatformCatalogSeeded();
    const actor = req.adminUser!;
    const rows = await withRlsContext(actor.uid, actor.role, async (tx) => {
      return tx.select().from(platformTemplates).orderBy(asc(platformTemplates.name));
    });
    const templates = rows.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      tagline: row.tagline,
      description: row.description,
      targetUseCase: row.targetUseCase,
      previewImage: row.previewImage,
      filesCount: row.filesJson ? Object.keys(row.filesJson).length : 2,
      isActive: row.isActive,
      updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
    }));
    res.json({ templates });
  } catch (err) {
    console.error('[Admin Templates Error]', err);
    res.status(500).json({ error: 'Failed to load templates.' });
  }
});

adminRouter.post(
  '/templates/restore-defaults',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const result = await restoreDefaultTemplates(actor.uid, actor.role);

      await recordAuditLog(
        actor,
        'TEMPLATES_DEFAULTS_RESTORED',
        'template',
        'defaults',
        { restoredCount: result.restoredCount, totalTemplates: result.templates.length },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true, ...result });
    } catch (err) {
      console.error('[Admin Restore Default Templates Error]', err);
      res.status(500).json({ error: 'Failed to restore default templates.' });
    }
  }
);

adminRouter.post(
  '/templates',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      await ensurePlatformCatalogSeeded();
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;

      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
      const category =
        typeof body.category === 'string' && body.category.trim()
          ? body.category.trim().slice(0, 60)
          : 'Custom';
      const tagline =
        typeof body.tagline === 'string' && body.tagline.trim()
          ? body.tagline.trim().slice(0, 140)
          : `${name} starter scaffold`;
      const description =
        typeof body.description === 'string' && body.description.trim()
          ? body.description.trim().slice(0, 500)
          : `Customizable ${name} template built for Selvix AI Builder.`;
      const targetUseCase =
        typeof body.targetUseCase === 'string' && body.targetUseCase.trim()
          ? body.targetUseCase.trim().slice(0, 200)
          : `${category} websites & web applications`;
      const previewImage =
        typeof body.previewImage === 'string' ? body.previewImage.trim() : '';
      const isActive = typeof body.isActive === 'boolean' ? body.isActive : false;
      const starterPresetId =
        typeof body.starterPresetId === 'string' ? body.starterPresetId.trim() : '';
      const appCode = typeof body.appCode === 'string' ? body.appCode : '';

      if (name.length < 2) {
        res.status(400).json({ error: 'Template name must be at least 2 characters.' });
        return;
      }
      if (!isSafeImageSrc(previewImage)) {
        res.status(400).json({
          error:
            'Invalid preview image URL or format. Use a valid HTTPS image URL or upload PNG/JPG/WEBP.',
        });
        return;
      }

      const presetMatch = STARTER_TEMPLATES.find((t) => t.id === starterPresetId);
      const filesJson =
        presetMatch && !appCode.trim()
          ? presetMatch.files
          : buildCustomTemplateFiles({
              name,
              category,
              tagline,
              description,
              appCode: appCode.trim() || undefined,
            });

      const baseSlug = slugifyTemplateId(name);

      const created = await withRlsContext(actor.uid, actor.role, async (tx) => {
        const existing = await tx
          .select({ id: platformTemplates.id })
          .from(platformTemplates)
          .where(eq(platformTemplates.id, baseSlug));

        const id =
          existing.length === 0
            ? baseSlug
            : `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

        const inserted = await tx
          .insert(platformTemplates)
          .values({
            id,
            name,
            category,
            tagline,
            description,
            targetUseCase,
            previewImage,
            filesJson,
            isActive,
            updatedBy: actor.email,
            updatedAt: new Date(),
          })
          .returning();

        return inserted[0];
      });

      await recordAuditLog(
        actor,
        'TEMPLATE_CREATED',
        'template',
        created.id,
        { name: created.name, category: created.category, isActive: created.isActive },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.status(201).json({
        ok: true,
        template: {
          id: created.id,
          name: created.name,
          category: created.category,
          tagline: created.tagline,
          description: created.description,
          targetUseCase: created.targetUseCase,
          previewImage: created.previewImage,
          filesCount: created.filesJson ? Object.keys(created.filesJson).length : 2,
          isActive: created.isActive,
          updatedAt: created.updatedAt ? created.updatedAt.toISOString() : null,
        },
      });
    } catch (err) {
      console.error('[Admin Create Template Error]', err);
      res.status(500).json({ error: 'Failed to create template.' });
    }
  }
);

adminRouter.patch(
  '/templates/:id',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      await ensurePlatformCatalogSeeded();
      const actor = req.adminUser!;
      const id = req.params.id;
      const body = (req.body ?? {}) as Record<string, unknown>;

      if (typeof body.previewImage === 'string' && !isSafeImageSrc(body.previewImage)) {
        res.status(400).json({
          error:
            'Invalid preview image URL or format. Use a valid HTTPS image URL or upload PNG/JPG/WEBP.',
        });
        return;
      }

      const updated = await withRlsContext(actor.uid, actor.role, async (tx) => {
        const existing = await tx
          .select()
          .from(platformTemplates)
          .where(eq(platformTemplates.id, id));
        if (!existing[0]) return null;

        const row = existing[0];
        const nextPreviewImage =
          typeof body.previewImage === 'string' ? body.previewImage.trim() : row.previewImage;

        const saved = await tx
          .update(platformTemplates)
          .set({
            name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : row.name,
            category:
              typeof body.category === 'string' && body.category.trim()
                ? body.category.trim()
                : row.category,
            tagline:
              typeof body.tagline === 'string' && body.tagline.trim()
                ? body.tagline.trim()
                : row.tagline,
            description:
              typeof body.description === 'string' && body.description.trim()
                ? body.description.trim()
                : row.description,
            targetUseCase:
              typeof body.targetUseCase === 'string' && body.targetUseCase.trim()
                ? body.targetUseCase.trim()
                : row.targetUseCase,
            previewImage: nextPreviewImage,
            isActive:
              typeof body.isActive === 'boolean' ? body.isActive : row.isActive,
            updatedBy: actor.email,
            updatedAt: new Date(),
          })
          .where(eq(platformTemplates.id, id))
          .returning();
        return saved[0];
      });

      if (!updated) {
        res.status(404).json({ error: 'Template not found.' });
        return;
      }

      await recordAuditLog(
        actor,
        'TEMPLATE_UPDATED',
        'template',
        id,
        { name: updated.name, isActive: updated.isActive, imageChanged: Boolean(body.previewImage) },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({
        ok: true,
        template: {
          id: updated.id,
          name: updated.name,
          category: updated.category,
          tagline: updated.tagline,
          description: updated.description,
          targetUseCase: updated.targetUseCase,
          previewImage: updated.previewImage,
          filesCount: updated.filesJson ? Object.keys(updated.filesJson).length : 2,
          isActive: updated.isActive,
          updatedAt: updated.updatedAt ? updated.updatedAt.toISOString() : null,
        },
      });
    } catch (err) {
      console.error('[Admin Update Template Error]', err);
      res.status(500).json({ error: 'Failed to update template.' });
    }
  }
);

adminRouter.delete(
  '/templates/:id',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      await ensurePlatformCatalogSeeded();
      const actor = req.adminUser!;
      const id = req.params.id;

      const deleted = await withRlsContext(actor.uid, actor.role, async (tx) => {
        const rows = await tx
          .delete(platformTemplates)
          .where(eq(platformTemplates.id, id))
          .returning();
        return rows[0] ?? null;
      });

      if (!deleted) {
        res.status(404).json({ error: 'Template not found.' });
        return;
      }

      await recordAuditLog(
        actor,
        'TEMPLATE_DELETED',
        'template',
        id,
        { name: deleted.name },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true, deletedId: id });
    } catch (err) {
      console.error('[Admin Delete Template Error]', err);
      res.status(500).json({ error: 'Failed to delete template.' });
    }
  }
);

adminRouter.delete(
  '/templates',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      await ensurePlatformCatalogSeeded();
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as { ids?: unknown };
      const ids = Array.isArray(body.ids)
        ? body.ids.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        : [];

      const deletedRows = await withRlsContext(actor.uid, actor.role, async (tx) => {
        if (ids.length > 0) {
          return tx
            .delete(platformTemplates)
            .where(inArray(platformTemplates.id, ids))
            .returning({ id: platformTemplates.id, name: platformTemplates.name });
        }
        return tx
          .delete(platformTemplates)
          .returning({ id: platformTemplates.id, name: platformTemplates.name });
      });

      await recordAuditLog(
        actor,
        ids.length > 0 ? 'TEMPLATES_BULK_DELETED' : 'TEMPLATES_CLEARED_ALL',
        'template',
        ids.length > 0 ? ids.join(',') : 'all',
        { deletedCount: deletedRows.length, deletedIds: deletedRows.map((d) => d.id) },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true, deletedCount: deletedRows.length });
    } catch (err) {
      console.error('[Admin Bulk/Clear Templates Error]', err);
      res.status(500).json({ error: 'Failed to delete templates.' });
    }
  }
);

/**
 * Plans & Features Management
 */
adminRouter.get('/plans', async (req: AdminRequest, res) => {
  try {
    await ensurePlatformCatalogSeeded();
    const actor = req.adminUser!;
    const rows = await withRlsContext(actor.uid, actor.role, async (tx) => {
      return tx.select().from(planConfigs);
    });

    const plans = rows.map((row) => ({
      id: row.id,
      name: row.name,
      subtitle: row.subtitle,
      monthlyPriceUsd: row.monthlyPriceUsd,
      defaultMonthlyCredits: row.defaultMonthlyCredits,
      features: row.featuresJson,
      tiers: row.tiersJson,
      highlighted: row.highlighted,
      updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
    }));

    res.json({ plans });
  } catch (err) {
    console.error('[Admin Plans Error]', err);
    res.status(500).json({ error: 'Failed to load plan configurations.' });
  }
});

adminRouter.patch(
  '/plans/:id',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      await ensurePlatformCatalogSeeded();
      const actor = req.adminUser!;
      const id = req.params.id;
      const body = (req.body ?? {}) as Record<string, unknown>;

      const updated = await withRlsContext(actor.uid, actor.role, async (tx) => {
        const existing = await tx.select().from(planConfigs).where(eq(planConfigs.id, id));
        if (!existing[0]) return null;
        const row = existing[0];

        const nextFeatures = Array.isArray(body.features)
          ? body.features.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
          : row.featuresJson;

        const nextTiers = Array.isArray(body.tiers)
          ? body.tiers
              .filter(
                (t): t is { credits: number; monthlyUsd: number } =>
                  Boolean(t) &&
                  typeof (t as { credits?: unknown }).credits === 'number' &&
                  typeof (t as { monthlyUsd?: unknown }).monthlyUsd === 'number'
              )
              .map((t) => ({
                credits: Math.max(0, Math.round(t.credits)),
                monthlyUsd: Math.max(0, Math.round(t.monthlyUsd)),
              }))
          : row.tiersJson;

        const saved = await tx
          .update(planConfigs)
          .set({
            name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : row.name,
            subtitle:
              typeof body.subtitle === 'string' && body.subtitle.trim()
                ? body.subtitle.trim()
                : row.subtitle,
            monthlyPriceUsd:
              typeof body.monthlyPriceUsd === 'number' && Number.isFinite(body.monthlyPriceUsd)
                ? Math.max(0, Math.round(body.monthlyPriceUsd))
                : row.monthlyPriceUsd,
            defaultMonthlyCredits:
              typeof body.defaultMonthlyCredits === 'number' &&
              Number.isFinite(body.defaultMonthlyCredits)
                ? Math.max(0, Math.round(body.defaultMonthlyCredits))
                : row.defaultMonthlyCredits,
            featuresJson: nextFeatures,
            tiersJson: nextTiers,
            highlighted:
              typeof body.highlighted === 'boolean' ? body.highlighted : row.highlighted,
            updatedBy: actor.email,
            updatedAt: new Date(),
          })
          .where(eq(planConfigs.id, id))
          .returning();

        return saved[0];
      });

      if (!updated) {
        res.status(404).json({ error: 'Plan configuration not found.' });
        return;
      }

      await recordAuditLog(
        actor,
        'PLAN_UPDATED',
        'plan',
        id,
        {
          name: updated.name,
          monthlyPriceUsd: updated.monthlyPriceUsd,
          defaultMonthlyCredits: updated.defaultMonthlyCredits,
          featuresCount: updated.featuresJson.length,
        },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({
        ok: true,
        plan: {
          id: updated.id,
          name: updated.name,
          subtitle: updated.subtitle,
          monthlyPriceUsd: updated.monthlyPriceUsd,
          defaultMonthlyCredits: updated.defaultMonthlyCredits,
          features: updated.featuresJson,
          tiers: updated.tiersJson,
          highlighted: updated.highlighted,
        },
      });
    } catch (err) {
      console.error('[Admin Update Plan Error]', err);
      res.status(500).json({ error: 'Failed to update plan package.' });
    }
  }
);

/**
 * AI API Configuration (View masked key/status, Update models/limits/key override, Test live Gemini)
 */
adminRouter.get('/ai-config', requireAdminRole(['super_admin', 'admin']), async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const summary = await getSafeAIConfigSummary(actor.uid, actor.role);
    res.json({ config: summary });
  } catch (err) {
    console.error('[Admin AI Config Get Error]', err);
    res.status(500).json({ error: 'Failed to load AI configuration.' });
  }
});

adminRouter.patch(
  '/ai-config',
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res) => {
    try {
      await ensurePlatformCatalogSeeded();
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;

      await withRlsContext(actor.uid, 'super_admin', async (tx) => {
        const rows = await tx
          .select()
          .from(aiSystemSettings)
          .where(eq(aiSystemSettings.id, 'default'));
        const row = rows[0];

        let nextEncryptedKey = row?.apiKeyOverrideEncrypted ?? null;
        if (body.clearApiKeyOverride === true) {
          nextEncryptedKey = null;
        } else if (typeof body.apiKeyOverride === 'string' && body.apiKeyOverride.trim()) {
          nextEncryptedKey = encryptSecret(body.apiKeyOverride.trim());
        }

        let nextOpenrouterKey = row?.openrouterKeyEncrypted ?? null;
        if (body.clearOpenrouterKey === true) nextOpenrouterKey = null;
        else if (typeof body.openrouterApiKey === 'string' && body.openrouterApiKey.trim()) {
          nextOpenrouterKey = encryptSecret(body.openrouterApiKey.trim());
        }

        let nextDeepseekKey = row?.deepseekKeyEncrypted ?? null;
        if (body.clearDeepseekKey === true) nextDeepseekKey = null;
        else if (typeof body.deepseekApiKey === 'string' && body.deepseekApiKey.trim()) {
          nextDeepseekKey = encryptSecret(body.deepseekApiKey.trim());
        }

        let nextGroqKey = row?.groqKeyEncrypted ?? null;
        if (body.clearGroqKey === true) nextGroqKey = null;
        else if (typeof body.groqApiKey === 'string' && body.groqApiKey.trim()) {
          nextGroqKey = encryptSecret(body.groqApiKey.trim());
        }

        await tx
          .update(aiSystemSettings)
          .set({
            activeModel: normalizeSupportedGeminiModel(
              typeof body.activeModel === 'string' && body.activeModel.trim()
                ? body.activeModel.trim()
                : row?.activeModel
            ),
            fallbackModel: normalizeSupportedGeminiModel(
              typeof body.fallbackModel === 'string' && body.fallbackModel.trim()
                ? body.fallbackModel.trim()
                : row?.fallbackModel
            ),
            freeTierModel: normalizeSupportedGeminiModel(
              typeof body.freeTierModel === 'string' && body.freeTierModel.trim()
                ? body.freeTierModel.trim()
                : row?.freeTierModel
            ),
            proTierModel: normalizeSupportedGeminiModel(
              typeof body.proTierModel === 'string' && body.proTierModel.trim()
                ? body.proTierModel.trim()
                : row?.proTierModel
            ),
            architectModel: normalizeSupportedGeminiModel(
              typeof body.architectModel === 'string' && body.architectModel.trim()
                ? body.architectModel.trim()
                : row?.architectModel
            ),
            coderModel:
              typeof body.coderModel === 'string' && body.coderModel.trim()
                ? body.coderModel.trim()
                : row?.coderModel ?? 'deepseek/deepseek-chat-v3-0324',
            debuggerModel: normalizeSupportedGeminiModel(
              typeof body.debuggerModel === 'string' && body.debuggerModel.trim()
                ? body.debuggerModel.trim()
                : row?.debuggerModel
            ),
            multiAgentEnabled:
              typeof body.multiAgentEnabled === 'boolean'
                ? body.multiAgentEnabled
                : row?.multiAgentEnabled ?? true,
            defaultWatermarkEnabled:
              typeof body.defaultWatermarkEnabled === 'boolean'
                ? body.defaultWatermarkEnabled
                : row?.defaultWatermarkEnabled ?? true,
            watermarkTargetUrl:
              typeof body.watermarkTargetUrl === 'string'
                ? body.watermarkTargetUrl.trim()
                  ? sanitizeWatermarkTargetUrl(body.watermarkTargetUrl, '') || null
                  : null
                : row?.watermarkTargetUrl ?? null,
            apiKeyOverrideEncrypted: nextEncryptedKey,
            openrouterKeyEncrypted: nextOpenrouterKey,
            deepseekKeyEncrypted: nextDeepseekKey,
            groqKeyEncrypted: nextGroqKey,
            maxTokensPerRequest:
              typeof body.maxTokensPerRequest === 'number' &&
              Number.isFinite(body.maxTokensPerRequest)
                ? Math.max(1024, Math.min(128000, Math.round(body.maxTokensPerRequest)))
                : row?.maxTokensPerRequest ?? 32000,
            dailyFreeCredits:
              typeof body.dailyFreeCredits === 'number' && Number.isFinite(body.dailyFreeCredits)
                ? Math.max(0, Math.round(body.dailyFreeCredits))
                : row?.dailyFreeCredits ?? 5,
            maintenanceMode:
              typeof body.maintenanceMode === 'boolean'
                ? body.maintenanceMode
                : row?.maintenanceMode ?? false,
            updatedBy: actor.email,
            updatedAt: new Date(),
          })
          .where(eq(aiSystemSettings.id, 'default'));
      });

      invalidatePublicCatalogCache();
      const summary = await getSafeAIConfigSummary(actor.uid, actor.role);

      await recordAuditLog(
        actor,
        'AI_CONFIG_UPDATED',
        'ai_config',
        'default',
        {
          activeModel: summary.activeModel,
          freeTierModel: summary.freeTierModel,
          proTierModel: summary.proTierModel,
          coderModel: summary.coderModel,
          multiAgentEnabled: summary.multiAgentEnabled,
          defaultWatermarkEnabled: summary.defaultWatermarkEnabled,
          watermarkTargetUrl: summary.watermarkTargetUrl ?? null,
          maintenanceMode: summary.maintenanceMode,
          keySource: summary.keySource,
        },
        actor.ipAddress
      );

      res.json({ ok: true, config: summary });
    } catch (err) {
      console.error('[Admin AI Config Update Error]', err);
      res.status(500).json({ error: 'Failed to update AI system configuration.' });
    }
  }
);

adminRouter.post(
  '/ai-config/test',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const cfg = await getEffectiveGeminiRuntimeConfig();
      if (!cfg.apiKey) {
        res.status(400).json({
          ok: false,
          error: 'No Gemini API key configured in environment or Admin override.',
        });
        return;
      }

      const started = Date.now();
      const client = createGeminiClientWithKey(cfg.apiKey);
      const ping = await client.models.generateContent({
        model: cfg.activeModel,
        contents: 'Reply with OK in one word.',
      });
      const latencyMs = Date.now() - started;

      await recordAuditLog(
        actor,
        'AI_API_TESTED',
        'ai_config',
        cfg.activeModel,
        { provider: 'gemini', latencyMs, ok: true },
        actor.ipAddress
      );

      res.json({
        ok: true,
        provider: 'gemini',
        model: cfg.activeModel,
        latencyMs,
        reply: (ping.text ?? 'OK').trim().slice(0, 60),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini test request failed.';
      res.status(502).json({ ok: false, error: message });
    }
  }
);

adminRouter.post(
  '/ai-config/test-provider',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const provider = typeof req.body?.provider === 'string' ? req.body.provider.trim().toLowerCase() : '';
      const cfg = await getEffectiveGeminiRuntimeConfig();
      const started = Date.now();

      if (provider === 'gemini') {
        if (!cfg.apiKey) {
          res.status(400).json({ ok: false, error: 'Gemini API key is not configured.' });
          return;
        }
        const client = createGeminiClientWithKey(cfg.apiKey);
        const ping = await client.models.generateContent({
          model: cfg.activeModel,
          contents: 'Reply with OK in one word.',
        });
        const latencyMs = Date.now() - started;
        await recordAuditLog(actor, 'AI_API_TESTED', 'ai_config', 'gemini', { latencyMs, ok: true }, actor.ipAddress);
        res.json({
          ok: true,
          provider: 'gemini',
          latencyMs,
          detail: `Connected (${cfg.activeModel}): "${(ping.text ?? 'OK').trim().slice(0, 40)}"`,
        });
        return;
      }

      if (provider === 'openrouter') {
        if (!cfg.openrouterApiKey) {
          res.status(400).json({ ok: false, error: 'OpenRouter API key is not configured.' });
          return;
        }
        const response = await fetch('https://openrouter.ai/api/v1/auth/key', {
          headers: { Authorization: `Bearer ${cfg.openrouterApiKey}` },
        });
        const data = (await response.json().catch(() => ({}))) as { data?: { label?: string }; error?: { message?: string } };
        if (!response.ok) {
          res.status(502).json({ ok: false, error: data.error?.message || `OpenRouter rejected key (${response.status}).` });
          return;
        }
        const latencyMs = Date.now() - started;
        await recordAuditLog(actor, 'AI_API_TESTED', 'ai_config', 'openrouter', { latencyMs, ok: true }, actor.ipAddress);
        res.json({
          ok: true,
          provider: 'openrouter',
          latencyMs,
          detail: `OpenRouter key verified${data.data?.label ? ` (${data.data.label})` : ''}`,
        });
        return;
      }

      if (provider === 'deepseek') {
        if (!cfg.deepseekApiKey) {
          res.status(400).json({ ok: false, error: 'DeepSeek Direct API key is not configured.' });
          return;
        }
        const response = await fetch('https://api.deepseek.com/models', {
          headers: { Authorization: `Bearer ${cfg.deepseekApiKey}` },
        });
        const data = (await response.json().catch(() => ({}))) as { error?: { message?: string }; data?: unknown[] };
        if (!response.ok) {
          res.status(502).json({ ok: false, error: data.error?.message || `DeepSeek rejected key (${response.status}).` });
          return;
        }
        const latencyMs = Date.now() - started;
        await recordAuditLog(actor, 'AI_API_TESTED', 'ai_config', 'deepseek', { latencyMs, ok: true }, actor.ipAddress);
        res.json({
          ok: true,
          provider: 'deepseek',
          latencyMs,
          detail: `DeepSeek API verified (${Array.isArray(data.data) ? data.data.length : 0} models available)`,
        });
        return;
      }

      if (provider === 'groq') {
        if (!cfg.groqApiKey) {
          res.status(400).json({ ok: false, error: 'Groq API key is not configured.' });
          return;
        }
        const response = await fetch('https://api.groq.com/openai/v1/models', {
          headers: { Authorization: `Bearer ${cfg.groqApiKey}` },
        });
        const data = (await response.json().catch(() => ({}))) as { error?: { message?: string }; data?: unknown[] };
        if (!response.ok) {
          res.status(502).json({ ok: false, error: data.error?.message || `Groq rejected key (${response.status}).` });
          return;
        }
        const latencyMs = Date.now() - started;
        await recordAuditLog(actor, 'AI_API_TESTED', 'ai_config', 'groq', { latencyMs, ok: true }, actor.ipAddress);
        res.json({
          ok: true,
          provider: 'groq',
          latencyMs,
          detail: `Groq API verified (${Array.isArray(data.data) ? data.data.length : 0} models available)`,
        });
        return;
      }

      res.status(400).json({ ok: false, error: 'Unsupported AI provider. Use gemini, openrouter, deepseek, or groq.' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Provider test request failed.';
      res.status(502).json({ ok: false, error: message });
    }
  }
);

/**
 * Immutable Audit Logs Viewer
 */
adminRouter.get('/audit-logs', requireAdminRole(['super_admin', 'admin']), async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const logs = await withRlsContext(actor.uid, actor.role, async (tx) => {
      return tx.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(150);
    });

    let protectedOwnerEmails = new Set<string>();
    try {
      const creds = await withRlsContext(actor.uid, actor.role, async (tx) => {
        return tx.select({ ownerEmail: adminCredentials.ownerEmail }).from(adminCredentials);
      });
      protectedOwnerEmails = new Set(
        creds
          .map((c) => (typeof c.ownerEmail === 'string' ? c.ownerEmail.trim().toLowerCase() : ''))
          .filter(Boolean)
      );
    } catch {
      // Non-super_admin roles may not have SELECT access to admin_credentials; ignore safely.
    }

    const redactProtectedEmail = (value: string): string => {
      let next = value;
      for (const ownerEmail of protectedOwnerEmails) {
        if (!ownerEmail) continue;
        const escaped = ownerEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        next = next.replace(new RegExp(escaped, 'gi'), maskEmailAddress(ownerEmail));
      }
      return next;
    };

    const sanitizeDetails = (input: unknown): unknown => {
      if (typeof input === 'string') return redactProtectedEmail(input);
      if (Array.isArray(input)) return input.map(sanitizeDetails);
      if (input && typeof input === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
          out[k] = sanitizeDetails(v);
        }
        return out;
      }
      return input;
    };

    res.json({
      logs: logs.map((l) => {
        const rawEmail = typeof l.actorEmail === 'string' ? l.actorEmail : '';
        const isProtectedOwner =
          (rawEmail && protectedOwnerEmails.has(rawEmail.trim().toLowerCase())) ||
          l.actorRole === 'super_admin';
        const safeEmail = isProtectedOwner
          ? maskEmailAddress(rawEmail)
          : redactProtectedEmail(rawEmail || 'unknown');
        const safeTargetId = redactProtectedEmail(typeof l.targetId === 'string' ? l.targetId : '');
        return {
          ...l,
          actorEmail: safeEmail,
          targetId: safeTargetId,
          details: l.details && typeof l.details === 'object' ? sanitizeDetails(l.details) : {},
          createdAt: l.createdAt instanceof Date ? l.createdAt.toISOString() : String(l.createdAt || ''),
        };
      }),
    });
  } catch (err) {
    console.error('[Admin Audit Logs Error]', err);
    res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

/**
 * GET /api/admin/analytics
 * Server-enforced Admin Analytics across users, projects, AI usage, MRR, and referrals.
 */
adminRouter.get('/analytics', requireAdminRole(['super_admin', 'admin']), async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const rawRange = typeof req.query.range === 'string' ? req.query.range : '30d';
    const range: AnalyticsDateRange =
      rawRange === '7d' || rawRange === '90d' || rawRange === 'custom' ? rawRange : '30d';

    const analytics = await getAdminPlatformAnalytics(actor.uid, actor.role, range);
    res.json({ analytics });
  } catch (err) {
    console.error('[Admin Analytics Error]', err);
    res.status(500).json({ error: 'Failed to load admin analytics.' });
  }
});

/**
 * GET /api/admin/referrals
 * View referral reward offer settings and referral conversion/fraud history.
 */
adminRouter.get('/referrals', requireAdminRole(['super_admin', 'admin']), async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const data = await getAllReferralsAdmin(actor.uid, actor.role);
    res.json(data);
  } catch (err) {
    console.error('[Admin Referrals Get Error]', err);
    res.status(500).json({ error: 'Failed to load referral settings and records.' });
  }
});

/**
 * PATCH /api/admin/referrals/settings
 * Enable/disable free credit referral offers and configure reward credit amounts.
 */
adminRouter.patch(
  '/referrals/settings',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const settings = await updateReferralSettingsAdmin(actor.uid, actor.role, {
        enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
        referrerRewardCredits:
          typeof body.referrerRewardCredits === 'number'
            ? body.referrerRewardCredits
            : undefined,
        inviteeBonusCredits:
          typeof body.inviteeBonusCredits === 'number' ? body.inviteeBonusCredits : undefined,
        requireFirstAiUse:
          typeof body.requireFirstAiUse === 'boolean' ? body.requireFirstAiUse : undefined,
      });

      await recordAuditLog(
        actor,
        'REFERRAL_SETTINGS_UPDATED',
        'referral_settings',
        'default',
        {
          enabled: settings.enabled,
          referrerRewardCredits: settings.referrerRewardCredits,
          inviteeBonusCredits: settings.inviteeBonusCredits,
          requireFirstAiUse: settings.requireFirstAiUse,
        },
        actor.ipAddress
      );

      res.json({ ok: true, settings });
    } catch (err) {
      console.error('[Admin Referrals Settings Update Error]', err);
      res.status(500).json({ error: 'Failed to update referral settings.' });
    }
  }
);

/**
 * PATCH /api/admin/referrals/:id
 * Block or unblock a specific referral entry.
 */
adminRouter.patch(
  '/referrals/:id',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const id = Number(req.params.id);
      const status = req.body?.status;
      if (!Number.isFinite(id) || (status !== 'blocked' && status !== 'pending' && status !== 'rewarded')) {
        res.status(400).json({ error: 'Valid referral ID and status are required.' });
        return;
      }

      const updated = await updateReferralStatusAdmin(actor.uid, actor.role, id, status);
      if (!updated) {
        res.status(404).json({ error: 'Referral record not found.' });
        return;
      }

      await recordAuditLog(
        actor,
        'REFERRAL_STATUS_UPDATED',
        'referral',
        String(id),
        { status, referredEmail: updated.referredEmail },
        actor.ipAddress
      );

      res.json({ ok: true, referral: updated });
    } catch (err) {
      console.error('[Admin Referral Status Error]', err);
      res.status(500).json({ error: 'Failed to update referral status.' });
    }
  }
);

/**
 * PATCH /api/admin/users/:uid/watermark
 * Override watermark badge per user ('auto' | 'force_on' | 'force_off').
 */
adminRouter.patch(
  '/users/:uid/watermark',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const targetUid = req.params.uid;
      const mode: WatermarkOverride =
        req.body?.watermarkOverride === 'force_on'
          ? 'force_on'
          : req.body?.watermarkOverride === 'force_off'
          ? 'force_off'
          : 'auto';

      const updated = await withRlsContext(actor.uid, actor.role, async (tx) => {
        const rows = await tx
          .update(users)
          .set({ watermarkOverride: mode })
          .where(eq(users.uid, targetUid))
          .returning();
        if (!rows[0]) return null;

        const settingsRows = await tx
          .select()
          .from(aiSystemSettings)
          .where(eq(aiSystemSettings.id, 'default'));
        const globalEnabled = settingsRows[0]?.defaultWatermarkEnabled ?? true;
        const projRows = await tx
          .select()
          .from(userProjects)
          .where(eq(userProjects.ownerUid, targetUid));
        const projOverrideById = new Map(projRows.map((p) => [p.projectId, p.watermarkOverride]));
        const depRows = await tx
          .select()
          .from(publishedDeployments)
          .where(eq(publishedDeployments.ownerUid, targetUid));

        for (const dep of depRows) {
          const nextShow = resolveEffectiveWatermark({
            globalEnabled,
            planTier: rows[0].planTier,
            userOverride: mode,
            projectOverride: projOverrideById.get(dep.projectId) ?? 'auto',
          });
          await tx
            .update(publishedDeployments)
            .set({ showWatermark: nextShow, updatedAt: new Date() })
            .where(eq(publishedDeployments.slug, dep.slug));
        }

        return rows[0];
      });

      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      await recordAuditLog(
        actor,
        'USER_WATERMARK_UPDATED',
        'user',
        targetUid,
        { email: updated.email, watermarkOverride: mode },
        actor.ipAddress
      );

      res.json({ ok: true, watermarkOverride: mode });
    } catch (err) {
      console.error('[Admin Watermark Override Error]', err);
      res.status(500).json({ error: 'Failed to update user watermark setting.' });
    }
  }
);

/**
 * GET /api/admin/projects
 * Lists all user workspace projects (drafts & published) with per-project watermark status.
 */
adminRouter.get('/projects', requireAdminRole(['super_admin', 'admin']), async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const result: AdminProjectRecord[] = await withRlsContext(actor.uid, actor.role, async (tx) => {
      const settingsRows = await tx.select().from(aiSystemSettings).where(eq(aiSystemSettings.id, 'default'));
      const userRows = await tx.select().from(users);
      const projRows = await tx.select().from(userProjects).orderBy(desc(userProjects.updatedAt)).limit(250);
      const depRows = await tx.select().from(publishedDeployments).orderBy(desc(publishedDeployments.updatedAt)).limit(250);

      const globalEnabled = settingsRows[0]?.defaultWatermarkEnabled ?? true;
      const userByUid = new Map(userRows.map((u) => [u.uid, u]));
      const depByProjectId = new Map(depRows.map((d) => [d.projectId, d]));
      const seenProjectIds = new Set<string>();

      const list: AdminProjectRecord[] = [];

      for (const p of projRows) {
        if (seenProjectIds.has(p.projectId)) continue;
        seenProjectIds.add(p.projectId);
        const owner = userByUid.get(p.ownerUid);
        const dep = depByProjectId.get(p.projectId);
        const projMode: WatermarkOverride =
          p.watermarkOverride === 'force_on'
            ? 'force_on'
            : p.watermarkOverride === 'force_off'
            ? 'force_off'
            : 'auto';

        const effectiveWatermark = resolveEffectiveWatermark({
          globalEnabled,
          planTier: owner?.planTier ?? 'Free',
          userOverride: owner?.watermarkOverride ?? 'auto',
          projectOverride: projMode,
          deploymentShowWatermark: dep?.showWatermark ?? null,
        });

        list.push({
          projectId: p.projectId,
          ownerUid: p.ownerUid,
          ownerEmail: p.ownerEmail || owner?.email || p.ownerUid,
          ownerPlanTier: owner?.planTier ?? 'Free',
          name: p.name,
          subdomainSlug: dep?.slug || p.subdomainSlug,
          filesCount: dep?.filesCount ?? p.filesCount,
          watermarkOverride: projMode,
          effectiveWatermark,
          deploymentSlug: dep?.slug ?? null,
          deploymentStatus: dep ? (dep.status === 'suspended' ? 'suspended' : 'active') : null,
          visitsCount: dep?.visitsCount ?? 0,
          updatedAt: p.updatedAt ? p.updatedAt.toISOString() : null,
          createdAt: p.createdAt ? p.createdAt.toISOString() : null,
        });
      }

      for (const dep of depRows) {
        if (seenProjectIds.has(dep.projectId)) continue;
        const owner = userByUid.get(dep.ownerUid);
        const projMode: WatermarkOverride = dep.showWatermark ? 'auto' : 'force_off';
        list.push({
          projectId: dep.projectId,
          ownerUid: dep.ownerUid,
          ownerEmail: owner?.email || dep.ownerUid,
          ownerPlanTier: owner?.planTier ?? 'Free',
          name: dep.title,
          subdomainSlug: dep.slug,
          filesCount: dep.filesCount,
          watermarkOverride: projMode,
          effectiveWatermark: resolveEffectiveWatermark({
            globalEnabled,
            planTier: owner?.planTier ?? 'Free',
            userOverride: owner?.watermarkOverride ?? 'auto',
            projectOverride: projMode,
            deploymentShowWatermark: dep.showWatermark,
          }),
          deploymentSlug: dep.slug,
          deploymentStatus: dep.status === 'suspended' ? 'suspended' : 'active',
          visitsCount: dep.visitsCount,
          updatedAt: dep.updatedAt ? dep.updatedAt.toISOString() : null,
          createdAt: dep.publishedAt ? dep.publishedAt.toISOString() : null,
        });
      }

      return list;
    });

    res.json({ projects: result });
  } catch (err) {
    console.error('[Admin Projects List Error]', err);
    res.status(500).json({ error: 'Failed to load user projects.' });
  }
});

/**
 * PATCH /api/admin/projects/:projectId/watermark
 * Override watermark badge per project ('auto' | 'force_on' | 'force_off') and sync matching deployment.
 */
adminRouter.patch(
  '/projects/:projectId/watermark',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const projectId = req.params.projectId;
      const mode: WatermarkOverride =
        req.body?.watermarkOverride === 'force_on'
          ? 'force_on'
          : req.body?.watermarkOverride === 'force_off'
          ? 'force_off'
          : 'auto';

      const updated = await withRlsContext(actor.uid, actor.role, async (tx) => {
        const projRows = await tx
          .select()
          .from(userProjects)
          .where(eq(userProjects.projectId, projectId));
        const depRows = await tx
          .select()
          .from(publishedDeployments)
          .where(eq(publishedDeployments.projectId, projectId));

        if (!projRows[0] && !depRows[0]) return null;

        let ownerUid = projRows[0]?.ownerUid || depRows[0]!.ownerUid;
        if (projRows[0]) {
          await tx
            .update(userProjects)
            .set({ watermarkOverride: mode, updatedAt: new Date() })
            .where(eq(userProjects.projectId, projectId));
        } else if (depRows[0]) {
          await tx.insert(userProjects).values({
            projectId,
            ownerUid: depRows[0].ownerUid,
            ownerEmail: '',
            name: depRows[0].title,
            subdomainSlug: depRows[0].slug,
            filesCount: depRows[0].filesCount,
            watermarkOverride: mode,
            updatedAt: new Date(),
          });
        }

        const settingsRows = await tx.select().from(aiSystemSettings).where(eq(aiSystemSettings.id, 'default'));
        const userRows = await tx.select().from(users).where(eq(users.uid, ownerUid));

        const effectiveWatermark = resolveEffectiveWatermark({
          globalEnabled: settingsRows[0]?.defaultWatermarkEnabled ?? true,
          planTier: userRows[0]?.planTier ?? 'Free',
          userOverride: userRows[0]?.watermarkOverride ?? 'auto',
          projectOverride: mode,
        });

        if (depRows[0]) {
          await tx
            .update(publishedDeployments)
            .set({ showWatermark: effectiveWatermark, updatedAt: new Date() })
            .where(eq(publishedDeployments.projectId, projectId));
        }

        return { projectId, watermarkOverride: mode, effectiveWatermark };
      });

      if (!updated) {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }

      await recordAuditLog(
        actor,
        'PROJECT_WATERMARK_UPDATED',
        'project',
        projectId,
        {
          watermarkOverride: updated.watermarkOverride,
          effectiveWatermark: updated.effectiveWatermark,
        },
        actor.ipAddress
      );

      res.json({ ok: true, ...updated });
    } catch (err) {
      console.error('[Admin Project Watermark Error]', err);
      res.status(500).json({ error: 'Failed to update project watermark setting.' });
    }
  }
);

/**
 * POST /api/admin/watermark/bulk
 * One-click control for ALL users & projects:
 * - 'disable_all': Turns OFF watermark across all users, all projects, and all live deployments
 * - 'enable_plan_policy': Turns ON watermark policy (auto-removed only for $25+ Pro plans)
 * - 'force_on_all': Forces watermark ON across all users and live sites
 */
adminRouter.patch(
  '/watermark/target-url',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const rawUrl =
        typeof req.body?.watermarkTargetUrl === 'string'
          ? req.body.watermarkTargetUrl.trim()
          : '';
      const normalized = rawUrl ? sanitizeWatermarkTargetUrl(rawUrl, '') : '';
      if (rawUrl && !normalized) {
        res.status(400).json({
          error: 'Please enter a valid website URL (for example: https://selvixtech.online).',
        });
        return;
      }

      await ensurePlatformCatalogSeeded();
      await withRlsContext(actor.uid, 'system_auth', async (tx) => {
        await tx
          .update(aiSystemSettings)
          .set({
            watermarkTargetUrl: normalized || null,
            updatedBy: actor.email,
            updatedAt: new Date(),
          })
          .where(eq(aiSystemSettings.id, 'default'));
      });

      invalidatePublicCatalogCache();
      await recordAuditLog(
        actor,
        'WATERMARK_TARGET_URL_UPDATED',
        'ai_config',
        'default',
        { watermarkTargetUrl: normalized || null },
        actor.ipAddress
      );

      res.json({ ok: true, watermarkTargetUrl: normalized || null });
    } catch (err) {
      console.error('[Admin Watermark Target URL Error]', err);
      res.status(500).json({ error: 'Failed to save watermark redirect URL.' });
    }
  }
);

adminRouter.post(
  '/watermark/bulk',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const mode =
        req.body?.mode === 'disable_all'
          ? 'disable_all'
          : req.body?.mode === 'force_on_all'
          ? 'force_on_all'
          : 'enable_plan_policy';

      await ensurePlatformCatalogSeeded();
      await withRlsContext(actor.uid, actor.role, async (tx) => {
        if (mode === 'disable_all') {
          await tx
            .update(aiSystemSettings)
            .set({ defaultWatermarkEnabled: false, updatedBy: actor.email, updatedAt: new Date() })
            .where(eq(aiSystemSettings.id, 'default'));
          await tx.update(users).set({ watermarkOverride: 'force_off' });
          await tx.update(userProjects).set({ watermarkOverride: 'force_off', updatedAt: new Date() });
          await tx.update(publishedDeployments).set({ showWatermark: false, updatedAt: new Date() });
        } else if (mode === 'force_on_all') {
          await tx
            .update(aiSystemSettings)
            .set({ defaultWatermarkEnabled: true, updatedBy: actor.email, updatedAt: new Date() })
            .where(eq(aiSystemSettings.id, 'default'));
          await tx.update(users).set({ watermarkOverride: 'force_on' });
          await tx.update(userProjects).set({ watermarkOverride: 'force_on', updatedAt: new Date() });
          await tx.update(publishedDeployments).set({ showWatermark: true, updatedAt: new Date() });
        } else {
          await tx
            .update(aiSystemSettings)
            .set({ defaultWatermarkEnabled: true, updatedBy: actor.email, updatedAt: new Date() })
            .where(eq(aiSystemSettings.id, 'default'));
          await tx.update(users).set({ watermarkOverride: 'auto' });
          await tx.update(userProjects).set({ watermarkOverride: 'auto', updatedAt: new Date() });

          const allUsers = await tx.select().from(users);
          const allDeps = await tx.select().from(publishedDeployments);
          const userByUid = new Map(allUsers.map((u) => [u.uid, u]));
          for (const dep of allDeps) {
            const owner = userByUid.get(dep.ownerUid);
            const show = resolveEffectiveWatermark({
              globalEnabled: true,
              planTier: owner?.planTier ?? 'Free',
              userOverride: 'auto',
              projectOverride: 'auto',
            });
            await tx
              .update(publishedDeployments)
              .set({ showWatermark: show, updatedAt: new Date() })
              .where(eq(publishedDeployments.slug, dep.slug));
          }
        }
      });

      await recordAuditLog(
        actor,
        'WATERMARK_BULK_POLICY',
        'watermark',
        'all',
        { mode },
        actor.ipAddress
      );

      res.json({ ok: true, mode });
    } catch (err) {
      console.error('[Admin Bulk Watermark Error]', err);
      res.status(500).json({ error: 'Failed to apply global watermark policy.' });
    }
  }
);

/**
 * GET /api/admin/deployments
 * Subdomains & Projects Monitor with dynamic hosting base domain and code inspection.
 */
adminRouter.get('/deployments', requireAdminRole(['super_admin', 'admin']), async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const domainCfg = await getEffectiveDomainConfig();
    const baseDomain = domainCfg.publishDomain;
    const rows: AdminDeploymentRecord[] = await withRlsContext(actor.uid, actor.role, async (tx) => {
      const depRows = await tx.select().from(publishedDeployments).orderBy(desc(publishedDeployments.updatedAt)).limit(100);
      const userRows = await tx.select({ uid: users.uid, email: users.email }).from(users);
      const emailByUid = new Map(userRows.map((u) => [u.uid, u.email]));

      return depRows.map((row) => ({
        slug: row.slug,
        projectId: row.projectId,
        ownerUid: row.ownerUid,
        ownerEmail: emailByUid.get(row.ownerUid) || row.ownerUid,
        title: row.title,
        livePath: `/app/${row.slug}`,
        subdomainAlias: `${row.slug}.${baseDomain}`,
        filesCount: row.filesCount,
        visitsCount: row.visitsCount,
        status: row.status === 'suspended' ? 'suspended' : 'active',
        isFeatured: row.isFeatured,
        deployEngine: row.deployEngine === 'selvix_vps' ? 'selvix_vps' : 'selvix_local_dev',
        activeRunId: row.activeRunId ?? null,
        framework: row.framework ?? 'react-vite',
        externalUrl: row.externalUrl ?? null,
        customDomain: row.customDomain ?? null,
        showWatermark: row.showWatermark,
        sourceFiles: Array.isArray(row.sourceFilesJson) ? row.sourceFilesJson : null,
        publishedAt: row.publishedAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      }));
    });
    res.json({ deployments: rows });
  } catch (err) {
    console.error('[Admin Deployments Error]', err);
    res.status(500).json({ error: 'Failed to load published subdomains.' });
  }
});

/**
 * PATCH /api/admin/deployments/:slug
 * Suspend/activate subdomain, toggle Featured, or toggle Watermark.
 */
adminRouter.patch(
  '/deployments/:slug',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const slug = req.params.slug;
      const body = (req.body ?? {}) as Record<string, unknown>;

      const updated = await withRlsContext(actor.uid, actor.role, async (tx) => {
        const rows = await tx
          .select()
          .from(publishedDeployments)
          .where(eq(publishedDeployments.slug, slug));
        if (!rows[0]) return null;
        const curr = rows[0];
        const saved = await tx
          .update(publishedDeployments)
          .set({
            status:
              body.status === 'suspended'
                ? 'suspended'
                : body.status === 'active'
                ? 'active'
                : curr.status,
            isFeatured:
              typeof body.isFeatured === 'boolean' ? body.isFeatured : curr.isFeatured,
            showWatermark:
              typeof body.showWatermark === 'boolean' ? body.showWatermark : curr.showWatermark,
            customDomain:
              typeof body.customDomain === 'string'
                ? body.customDomain.trim() || null
                : curr.customDomain,
            updatedAt: new Date(),
          })
          .where(eq(publishedDeployments.slug, slug))
          .returning();

        if (typeof body.showWatermark === 'boolean' && saved[0]) {
          await tx
            .update(userProjects)
            .set({
              watermarkOverride: body.showWatermark ? 'force_on' : 'force_off',
              updatedAt: new Date(),
            })
            .where(eq(userProjects.projectId, saved[0].projectId));
        }
        return saved[0];
      });

      if (!updated) {
        res.status(404).json({ error: 'Deployment slug not found.' });
        return;
      }

      await recordAuditLog(
        actor,
        'DEPLOYMENT_MODERATED',
        'deployment',
        slug,
        {
          status: updated.status,
          isFeatured: updated.isFeatured,
          showWatermark: updated.showWatermark,
        },
        actor.ipAddress
      );

      res.json({ ok: true, deployment: updated });
    } catch (err) {
      console.error('[Admin Moderate Deployment Error]', err);
      res.status(500).json({ error: 'Failed to update deployment status.' });
    }
  }
);

/**
 * GET /api/admin/integrations
 * Masked view of Payment Gateways & Native Selvix Hosting Infrastructure (VPS / Docker / Nginx / Cloudflare).
 */
adminRouter.get('/integrations', requireAdminRole(['super_admin', 'admin']), async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const integrations = await getSafeIntegrationsSummary(actor.uid, actor.role);
    res.json({ integrations });
  } catch (err) {
    console.error('[Admin Integrations Get Error]', err);
    res.status(500).json({ error: 'Failed to load integrations config.' });
  }
});

/**
 * PATCH /api/admin/integrations
 * Update Payment Gateways, WhatsApp Phone, and Selvix VPS / Cloudflare Hosting Infrastructure.
 */
adminRouter.patch(
  '/integrations',
  requireAdminRole(['super_admin']),
  async (req: AdminRequest, res) => {
    try {
      await ensurePlatformCatalogSeeded();
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;

      await withRlsContext(actor.uid, 'super_admin', async (tx) => {
        const rows = await tx
          .select()
          .from(platformIntegrations)
          .where(eq(platformIntegrations.id, 'default'));
        const row = rows[0];

        const maybeEncrypt = (
          incoming: unknown,
          clearFlag: unknown,
          existing: string | null | undefined
        ) => {
          if (clearFlag === true) return null;
          if (typeof incoming === 'string' && incoming.trim()) {
            return encryptSecret(incoming.trim());
          }
          return existing ?? null;
        };

        const incomingGithub =
          typeof body.githubOauth === 'string' && body.githubOauth.trim()
            ? body.githubOauth
            : body.githubOauthSecret;
        const incomingGoogle =
          typeof body.googleOauth === 'string' && body.googleOauth.trim()
            ? body.googleOauth
            : body.googleOauthSecret;
        const incomingSupabase =
          typeof body.supabaseOauth === 'string' && body.supabaseOauth.trim()
            ? body.supabaseOauth
            : body.supabaseOauthSecret;

        const nextPalmpesaEnabled =
          typeof body.palmpesaEnabled === 'boolean'
            ? body.palmpesaEnabled
            : row?.palmpesaEnabled ?? false;
        const nextAzampayEnabled =
          typeof body.azampayEnabled === 'boolean'
            ? body.azampayEnabled
            : row?.azampayEnabled ?? false;
        const nextSelcomEnabled =
          typeof body.selcomEnabled === 'boolean'
            ? body.selcomEnabled
            : row?.selcomEnabled ?? false;
        const nextFlutterwaveEnabled =
          typeof body.flutterwaveEnabled === 'boolean'
            ? body.flutterwaveEnabled
            : row?.flutterwaveEnabled ?? false;
        const nextStripeEnabled =
          typeof body.stripeEnabled === 'boolean'
            ? body.stripeEnabled
            : row?.stripeEnabled ?? false;
        const nextPaypalEnabled =
          typeof body.paypalEnabled === 'boolean'
            ? body.paypalEnabled
            : row?.paypalEnabled ?? false;

        const existingRulesRaw =
          row?.paymentGatewayRulesJson && typeof row.paymentGatewayRulesJson === 'object'
            ? (row.paymentGatewayRulesJson as Record<string, unknown>)
            : {};
        const incomingRulesRaw =
          body.gatewayRules && typeof body.gatewayRules === 'object'
            ? (body.gatewayRules as Record<string, unknown>)
            : null;
        const mergedRulesInput: Record<string, unknown> = { ...existingRulesRaw };
        if (incomingRulesRaw) {
          for (const gwId of [
            'palmpesa',
            'azampay',
            'selcom',
            'flutterwave',
            'stripe',
            'paypal',
          ] as const) {
            const incomingEntry = incomingRulesRaw[gwId];
            if (incomingEntry && typeof incomingEntry === 'object' && incomingEntry !== null) {
              const prevEntry =
                existingRulesRaw[gwId] &&
                typeof existingRulesRaw[gwId] === 'object' &&
                existingRulesRaw[gwId] !== null
                  ? (existingRulesRaw[gwId] as Record<string, unknown>)
                  : {};
              mergedRulesInput[gwId] = {
                ...prevEntry,
                ...(incomingEntry as Record<string, unknown>),
              };
            }
          }
        }

        const mergedRules = normalizeGatewayRules(mergedRulesInput, {
          palmpesaEnabled: nextPalmpesaEnabled,
          azampayEnabled: nextAzampayEnabled,
          selcomEnabled: nextSelcomEnabled,
          flutterwaveEnabled: nextFlutterwaveEnabled,
          stripeEnabled: nextStripeEnabled,
          paypalEnabled: nextPaypalEnabled,
        });

        await tx
          .update(platformIntegrations)
          .set({
            palmpesaEnabled: nextPalmpesaEnabled,
            palmpesaKeyEncrypted: maybeEncrypt(
              body.palmpesaKey,
              body.clearPalmpesaKey,
              row?.palmpesaKeyEncrypted
            ),
            palmpesaSigningSecretEncrypted: maybeEncrypt(
              body.palmpesaSigningSecret,
              body.clearPalmpesaSigningSecret,
              row?.palmpesaSigningSecretEncrypted
            ),
            azampayEnabled: nextAzampayEnabled,
            azampayKeyEncrypted: maybeEncrypt(
              body.azampayKey,
              body.clearAzampayKey,
              row?.azampayKeyEncrypted
            ),
            selcomEnabled: nextSelcomEnabled,
            selcomKeyEncrypted: maybeEncrypt(
              body.selcomKey,
              body.clearSelcomKey,
              row?.selcomKeyEncrypted
            ),
            flutterwaveEnabled: nextFlutterwaveEnabled,
            flutterwaveKeyEncrypted: maybeEncrypt(
              body.flutterwaveKey,
              body.clearFlutterwaveKey,
              row?.flutterwaveKeyEncrypted
            ),
            stripeEnabled: nextStripeEnabled,
            stripeKeyEncrypted: maybeEncrypt(
              body.stripeKey,
              body.clearStripeKey,
              row?.stripeKeyEncrypted
            ),
            paypalEnabled: nextPaypalEnabled,
            paypalKeyEncrypted: maybeEncrypt(
              body.paypalKey,
              body.clearPaypalKey,
              row?.paypalKeyEncrypted
            ),
            whatsappMerchantPhone:
              typeof body.whatsappMerchantPhone === 'string' && body.whatsappMerchantPhone.trim()
                ? body.whatsappMerchantPhone.trim().slice(0, 32)
                : row?.whatsappMerchantPhone ?? '+255755000000',
            whatsappEnabled:
              typeof body.whatsappEnabled === 'boolean'
                ? body.whatsappEnabled
                : row?.whatsappEnabled ?? false,
            paymentGatewayRulesJson: mergedRules,
            githubOauthEncrypted: mergeAndEncryptOAuthPair({
              provider: 'github',
              existingEncrypted: row?.githubOauthEncrypted,
              clearFlag: body.clearGithubOauth,
              combinedInput: incomingGithub,
              clientIdInput: body.githubClientId,
              clientSecretInput: body.githubClientSecret,
            }),
            netlifyTokenEncrypted: mergeAndEncryptOAuthPair({
              provider: 'google',
              existingEncrypted: row?.netlifyTokenEncrypted,
              clearFlag: body.clearGoogleOauth,
              combinedInput: incomingGoogle,
              clientIdInput: body.googleClientId,
              clientSecretInput: body.googleClientSecret,
            }),
            supabaseOauthEncrypted: maybeEncrypt(
              incomingSupabase,
              body.clearSupabaseOauth,
              row?.supabaseOauthEncrypted
            ),
            cpanelHost:
              typeof body.cpanelHost === 'string'
                ? body.cpanelHost.trim().slice(0, 160) || null
                : row?.cpanelHost ?? null,
            cpanelUsername:
              typeof body.cpanelUsername === 'string'
                ? body.cpanelUsername.trim().slice(0, 80) || null
                : row?.cpanelUsername ?? null,
            cpanelTokenEncrypted: maybeEncrypt(
              body.cpanelToken,
              body.clearCpanelToken,
              row?.cpanelTokenEncrypted
            ),
            resendKeyEncrypted: maybeEncrypt(
              body.resendKey,
              body.clearResendKey,
              row?.resendKeyEncrypted
            ),
            supportEmail:
              typeof body.supportEmail === 'string' && body.supportEmail.trim()
                ? body.supportEmail.trim().slice(0, 120)
                : row?.supportEmail ?? getEnvDomainDefaults().supportEmail,
            primaryDomain:
              typeof body.primaryDomain === 'string' && body.primaryDomain.trim()
                ? body.primaryDomain.trim().slice(0, 120)
                : row?.primaryDomain ?? getEnvDomainDefaults().studioDomain,
            wildcardDomain:
              typeof body.hostingBaseDomain === 'string' && body.hostingBaseDomain.trim()
                ? body.hostingBaseDomain.trim().slice(0, 120)
                : typeof body.wildcardDomain === 'string' && body.wildcardDomain.trim()
                ? body.wildcardDomain.trim().slice(0, 120)
                : row?.wildcardDomain ?? getEnvDomainDefaults().publishDomain,
            updatedBy: actor.email,
            updatedAt: new Date(),
          })
          .where(eq(platformIntegrations.id, 'default'));
      });

      await saveAdminHostingInfrastructure({
        actorUid: actor.uid,
        actorEmail: actor.email,
        body,
      });

      const integrations = await getSafeIntegrationsSummary(actor.uid, actor.role);

      await recordAuditLog(
        actor,
        'INTEGRATIONS_UPDATED',
        'gateway',
        'default',
        {
          palmpesaEnabled: integrations.palmpesaEnabled,
          azampayEnabled: integrations.azampayEnabled,
          selcomEnabled: integrations.selcomEnabled,
          flutterwaveEnabled: integrations.flutterwaveEnabled,
          stripeEnabled: integrations.stripeEnabled,
          paypalEnabled: integrations.paypalEnabled,
          vpsHostingEnabled: integrations.vpsHostingEnabled,
          hasCloudflareToken: integrations.hasCloudflareToken,
          hostingBaseDomain: integrations.hostingBaseDomain,
          hasCpanelToken: integrations.hasCpanelToken,
          hasResendKey: integrations.hasResendKey,
          hasGithubOauth: integrations.hasGithubOauth,
          hasGoogleOauth: integrations.hasGoogleOauth,
          primaryDomain: integrations.primaryDomain,
        },
        actor.ipAddress
      );
      void notifySuperAdminSecuritySettingChanged({
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: actor.role,
        settingArea: 'API Vault & Integrations Configuration',
        summary: `Updated platform integration credentials (Resend configured: ${integrations.hasResendKey ? 'YES' : 'NO'}, Primary domain: ${integrations.primaryDomain || 'default'}).`,
        ipAddress: actor.ipAddress,
        userAgent: req.headers['user-agent'],
      }).catch(() => undefined);

      res.json({ ok: true, integrations });
    } catch (err) {
      console.error('[Admin Integrations Update Error]', err);
      res.status(500).json({ error: 'Failed to update payment & hosting infrastructure.' });
    }
  }
);

adminRouter.post(
  '/integrations/test',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const provider = typeof req.body?.provider === 'string' ? req.body.provider.trim().toLowerCase() : '';
      const [tokens, infra] = await Promise.all([
        getDecryptedIntegrationTokens(),
        getDecryptedHostingInfrastructure(),
      ]);
      const started = Date.now();

      if (provider === 'selvix_vps') {
        if (!infra.vpsAgentUrl || !infra.vpsAgentSecret) {
          res.status(400).json({
            ok: false,
            error: 'Selvix Hosting is not configured yet. Set VPS Agent URL and Secret first.',
          });
          return;
        }
        if (!isAllowedVpsAgentUrl(infra.vpsAgentUrl)) {
          res.status(400).json({
            ok: false,
            error: 'VPS Agent URL must be a valid public HTTPS endpoint.',
          });
          return;
        }
        const healthUrl = `${infra.vpsAgentUrl.replace(/\/+$/, '')}/health`;
        const response = await fetch(healthUrl, {
          headers: { Authorization: `Bearer ${infra.vpsAgentSecret}` },
        });
        if (!response.ok) {
          res.status(502).json({
            ok: false,
            error: `Selvix VPS node rejected health check (${response.status}).`,
          });
          return;
        }
        const latencyMs = Date.now() - started;
        await recordAuditLog(
          actor,
          'INTEGRATION_API_TESTED',
          'deploy_engine',
          'selvix_vps',
          { latencyMs, ok: true },
          actor.ipAddress
        );
        res.json({
          ok: true,
          provider: 'selvix_vps',
          latencyMs,
          detail: `Selvix VPS build agent verified (${infra.vpsHost || 'remote node'})`,
        });
        return;
      }

      if (provider === 'cloudflare') {
        if (!infra.cloudflareToken) {
          res.status(400).json({
            ok: false,
            error: 'Cloudflare API token is not configured yet.',
          });
          return;
        }
        const response = await fetch('https://api.cloudflare.com/client/v4/user/tokens/verify', {
          headers: { Authorization: `Bearer ${infra.cloudflareToken}` },
        });
        const data = (await response.json().catch(() => ({}))) as {
          success?: boolean;
          errors?: Array<{ message?: string }>;
        };
        if (!response.ok || !data.success) {
          res.status(502).json({
            ok: false,
            error:
              data.errors?.[0]?.message || `Cloudflare rejected token (${response.status}).`,
          });
          return;
        }
        const latencyMs = Date.now() - started;
        await recordAuditLog(
          actor,
          'INTEGRATION_API_TESTED',
          'deploy_engine',
          'cloudflare',
          { latencyMs, ok: true },
          actor.ipAddress
        );
        res.json({
          ok: true,
          provider: 'cloudflare',
          latencyMs,
          detail: `Cloudflare DNS/SSL token active for *.${infra.hostingBaseDomain}`,
        });
        return;
      }

      if (provider === 'stripe') {
        if (!tokens.stripeKey) {
          res.status(400).json({ ok: false, error: 'Stripe secret key is not configured.' });
          return;
        }
        const response = await fetch('https://api.stripe.com/v1/balance', {
          headers: { Authorization: `Bearer ${tokens.stripeKey}` },
        });
        const data = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
        if (!response.ok) {
          res.status(502).json({ ok: false, error: data.error?.message || `Stripe rejected key (${response.status}).` });
          return;
        }
        const latencyMs = Date.now() - started;
        await recordAuditLog(actor, 'INTEGRATION_API_TESTED', 'gateway', 'stripe', { latencyMs, ok: true }, actor.ipAddress);
        res.json({ ok: true, provider: 'stripe', latencyMs, detail: 'Stripe API key verified cleanly' });
        return;
      }

      if (provider === 'flutterwave') {
        if (!tokens.flutterwaveKey) {
          res.status(400).json({ ok: false, error: 'Flutterwave secret key is not configured.' });
          return;
        }
        const response = await fetch('https://api.flutterwave.com/v3/balances', {
          headers: { Authorization: `Bearer ${tokens.flutterwaveKey}` },
        });
        const data = (await response.json().catch(() => ({}))) as { status?: string; message?: string };
        if (!response.ok || data.status === 'error') {
          res.status(502).json({ ok: false, error: data.message || `Flutterwave rejected key (${response.status}).` });
          return;
        }
        const latencyMs = Date.now() - started;
        await recordAuditLog(actor, 'INTEGRATION_API_TESTED', 'gateway', 'flutterwave', { latencyMs, ok: true }, actor.ipAddress);
        res.json({ ok: true, provider: 'flutterwave', latencyMs, detail: 'Flutterwave secret key verified cleanly' });
        return;
      }

      if (provider === 'resend') {
        if (!tokens.resendKey) {
          res.status(400).json({ ok: false, error: 'Resend API key is not configured.' });
          return;
        }
        const response = await fetch('https://api.resend.com/domains', {
          headers: { Authorization: `Bearer ${tokens.resendKey}` },
        });
        const data = (await response.json().catch(() => ({}))) as {
          message?: string;
          data?: Array<{ name?: string; status?: string }>;
        };
        if (!response.ok) {
          res.status(502).json({ ok: false, error: data.message || `Resend rejected key (${response.status}).` });
          return;
        }
        const verifiedDomains = Array.isArray(data.data)
          ? data.data.filter((d) => d.status?.toLowerCase() === 'verified').map((d) => d.name)
          : [];
        const resolved = await resolveResendFromAddress(tokens.resendKey, 'support@selvixtech.online', true);
        const latencyMs = Date.now() - started;
        await recordAuditLog(
          actor,
          'INTEGRATION_API_TESTED',
          'gateway',
          'resend',
          { latencyMs, ok: true, verifiedDomainCount: verifiedDomains.length, autoCorrected: resolved.autoCorrected },
          actor.ipAddress
        );
        res.json({
          ok: true,
          provider: 'resend',
          latencyMs,
          fromAddress: resolved.from,
          verifiedDomains,
          autoCorrected: resolved.autoCorrected,
          detail:
            verifiedDomains.length > 0
              ? `Resend verified (${verifiedDomains.join(', ')}) · sending as ${resolved.from}`
              : 'Resend API key verified, but no verified sending domain found yet in Resend Dashboard.',
        });
        return;
      }

      res.status(400).json({ ok: false, error: 'Live testing supports selvix_vps, cloudflare, stripe, flutterwave, or resend.' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Integration test request failed.';
      res.status(502).json({ ok: false, error: message });
    }
  }
);

/**
 * GET /api/admin/transactions
 */
adminRouter.get('/transactions', requireAdminRole(['super_admin', 'admin']), async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const data = await withRlsContext(actor.uid, actor.role, async (tx) => {
      const recentRows = await tx
        .select()
        .from(paymentTransactions)
        .orderBy(desc(paymentTransactions.createdAt))
        .limit(200);
      const completedRows = await tx
        .select({
          status: paymentTransactions.status,
          currency: paymentTransactions.currency,
          amount: paymentTransactions.amount,
          createdAt: paymentTransactions.createdAt,
        })
        .from(paymentTransactions)
        .where(eq(paymentTransactions.status, 'completed'));

      const transactions = recentRows.map((r) => ({
        ...r,
        market: r.market === 'international' ? 'international' : 'local_tz',
        status: r.status === 'failed' ? 'failed' : r.status === 'pending' ? 'pending' : 'completed',
        fulfilledAt: r.fulfilledAt ? r.fulfilledAt.toISOString() : null,
        updatedAt: r.updatedAt ? r.updatedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      }));

      const summary = computeRevenueSummary(completedRows);
      return { transactions, summary };
    });
    res.json(data);
  } catch (err) {
    console.error('[Admin Transactions Error]', err);
    res.status(500).json({ error: 'Failed to load payment transactions.' });
  }
});

/**
 * PATCH /api/admin/transactions/:id
 * Approve a pending WhatsApp / Mobile Money order & credit the user automatically (atomic single-credit guard).
 */
adminRouter.patch(
  '/transactions/:id',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const id = Number(req.params.id);
      const nextStatus = req.body?.status === 'completed' ? 'completed' : 'failed';

      if (!Number.isFinite(id)) {
        res.status(400).json({ error: 'Invalid transaction ID.' });
        return;
      }

      const result = await withRlsContext(actor.uid, actor.role, async (tx) => {
        const rows = await tx
          .select()
          .from(paymentTransactions)
          .where(eq(paymentTransactions.id, id));
        if (!rows[0]) return null;
        const curr = rows[0];

        let userFullName = curr.customerName || curr.userEmail.split('@')[0] || 'Builder';
        let userEmailResolved = curr.userEmail;

        const uRows = await tx.select().from(users).where(eq(users.uid, curr.userUid));
        if (uRows[0]) {
          userFullName = uRows[0].fullName || userFullName;
          if (!userEmailResolved || userEmailResolved.startsWith('guest@')) {
            userEmailResolved = uRows[0].email;
          }
        }

        const now = new Date();
        let txRow = curr;
        let becameCompleted = false;

        if (nextStatus === 'completed') {
          const claimed = await tx
            .update(paymentTransactions)
            .set({
              status: 'completed',
              providerStatus: curr.provider.startsWith('palmpesa') ? 'COMPLETED' : curr.providerStatus,
              fulfilledAt: now,
              updatedAt: now,
            })
            .where(and(eq(paymentTransactions.id, id), isNull(paymentTransactions.fulfilledAt)))
            .returning();

          if (claimed[0]) {
            txRow = claimed[0];
            becameCompleted = true;
            if (curr.creditsAdded > 0 && uRows[0]) {
              await tx
                .update(users)
                .set({
                  planTier: curr.planTier,
                  creditsBalance: sql`${users.creditsBalance} + ${curr.creditsAdded}`,
                  topUpCredits: sql`${users.topUpCredits} + ${curr.creditsAdded}`,
                })
                .where(eq(users.uid, curr.userUid));
            }
          } else {
            const existing = await tx
              .select()
              .from(paymentTransactions)
              .where(eq(paymentTransactions.id, id));
            txRow = existing[0] ?? curr;
          }
        } else {
          if (curr.status === 'completed' || curr.fulfilledAt) {
            return {
              txRow: curr,
              becameCompleted: false,
              alreadyCompleted: true,
              userEmailResolved,
              userFullName,
            };
          }
          const saved = await tx
            .update(paymentTransactions)
            .set({
              status: 'failed',
              updatedAt: now,
            })
            .where(eq(paymentTransactions.id, id))
            .returning();
          txRow = saved[0] ?? curr;
        }

        return {
          txRow,
          becameCompleted,
          alreadyCompleted: false,
          userEmailResolved,
          userFullName,
        };
      });

      if (!result) {
        res.status(404).json({ error: 'Transaction not found.' });
        return;
      }

      if (result.alreadyCompleted) {
        res.status(409).json({ error: 'Completed and fulfilled transactions cannot be marked failed.' });
        return;
      }

      if (
        result.becameCompleted &&
        result.userEmailResolved &&
        result.userEmailResolved.includes('@') &&
        !result.userEmailResolved.startsWith('guest@')
      ) {
        const providerLabel = result.txRow.provider.startsWith('palmpesa')
          ? 'Selcom Pay · Mobile Money'
          : result.txRow.provider.toUpperCase();
        void sendPaymentReceiptEmail({
          toEmail: result.userEmailResolved,
          fullName: result.userFullName,
          planTier: result.txRow.planTier,
          creditsAdded: result.txRow.creditsAdded,
          amount: result.txRow.amount,
          currency: result.txRow.currency,
          reference: result.txRow.reference,
          orderId: result.txRow.externalOrderId,
          providerReference: result.txRow.providerReference,
          providerChannel: result.txRow.providerChannel,
          phoneNumber: result.txRow.phoneNumber,
          paidAt: result.txRow.fulfilledAt
            ? result.txRow.fulfilledAt.toISOString()
            : new Date().toISOString(),
          paymentMethodLabel: providerLabel,
        }).catch(() => {});
      }

      await recordAuditLog(
        actor,
        'PAYMENT_TRANSACTION_UPDATED',
        'payment',
        result.txRow.reference,
        { status: nextStatus, creditsAdded: result.txRow.creditsAdded, userUid: result.txRow.userUid },
        actor.ipAddress
      );

      res.json({
        ok: true,
        transaction: {
          ...result.txRow,
          fulfilledAt: result.txRow.fulfilledAt ? result.txRow.fulfilledAt.toISOString() : null,
          updatedAt: result.txRow.updatedAt ? result.txRow.updatedAt.toISOString() : null,
          createdAt: result.txRow.createdAt.toISOString(),
        },
      });
    } catch (err) {
      console.error('[Admin Transaction Approve Error]', err);
      res.status(500).json({ error: 'Failed to update transaction status.' });
    }
  }
);

/**
 * GET /api/admin/domains
 * Returns current configurable Studio & Published Projects domain settings + dynamic DNS instructions.
 */
adminRouter.get('/domains', requireAdminRole(['super_admin', 'admin']), async (_req: AdminRequest, res) => {
  try {
    await ensurePlatformCatalogSeeded();
    const data = await getAdminDomainManagementData();
    res.json(data);
  } catch (err) {
    console.error('[Admin Domains Get Error]', err);
    res.status(500).json({ error: 'Failed to load domain management settings.' });
  }
});

/**
 * PUT /api/admin/domains
 * Allows Admin / Super Admin to update Studio domain, Published Projects domain, and Support Email without rebuilding.
 */
adminRouter.put(
  '/domains',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      await ensurePlatformCatalogSeeded();
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as {
        studioDomain?: string;
        publishDomain?: string;
        supportEmail?: string;
      };

      const updated = await saveAdminDomainConfig({
        actorUid: actor.uid,
        actorEmail: actor.email,
        studioDomain: typeof body.studioDomain === 'string' ? body.studioDomain : '',
        publishDomain: typeof body.publishDomain === 'string' ? body.publishDomain : '',
        supportEmail: typeof body.supportEmail === 'string' ? body.supportEmail : undefined,
      });

      await recordAuditLog(
        actor,
        'DOMAINS_UPDATED',
        'system',
        'domains',
        {
          studioDomain: updated.config.studioDomain,
          publishDomain: updated.config.publishDomain,
          supportEmail: updated.config.supportEmail,
        },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true, ...updated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save domain configuration.';
      const isValidation = msg.toLowerCase().includes('invalid') || msg.toLowerCase().includes('valid');
      res.status(isValidation ? 400 : 500).json({ error: msg });
    }
  }
);

/**
 * POST /api/admin/domains/check
 * Runs live DNS resolution (A/AAAA/CNAME), HTTP reachability, and TLS/SSL certificate inspection.
 */
adminRouter.post('/domains/check', async (req: AdminRequest, res) => {
  try {
    await ensurePlatformCatalogSeeded();
    const body = (req.body ?? {}) as { customDomain?: string };
    const domainCfg = await getEffectiveDomainConfig();

    const targets: Array<{ domain: string; role: 'studio' | 'publish' | 'custom' }> = [
      { domain: domainCfg.studioDomain, role: 'studio' },
    ];
    if (domainCfg.publishDomain && domainCfg.publishDomain !== domainCfg.studioDomain) {
      targets.push({ domain: domainCfg.publishDomain, role: 'publish' });
    }
    if (typeof body.customDomain === 'string' && body.customDomain.trim()) {
      targets.push({ domain: body.customDomain.trim(), role: 'custom' });
    }

    const checks = await Promise.all(
      targets.map((t) => checkDomainConnectionAndSsl(t.domain, t.role))
    );

    res.json({ ok: true, checks });
  } catch (err) {
    console.error('[Admin Domains Check Error]', err);
    res.status(500).json({ error: 'Failed to inspect domain DNS and SSL status.' });
  }
});

/**
 * GET /api/admin/legal
 * Returns editable Privacy Policy and Terms of Service documents for Admin Panel.
 */
adminRouter.get('/legal', async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const documents = await getRawLegalDocuments(actor.uid, actor.role);
    res.json({ documents });
  } catch (err) {
    console.error('[Admin Legal Fetch Error]', err);
    res.status(500).json({ error: 'Failed to load legal documents.' });
  }
});

/**
 * PUT /api/admin/legal/:id
 * Admin / Super Admin updates Privacy Policy or Terms of Service live.
 */
adminRouter.put(
  '/legal/:id',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const docId = req.params.id;
      if (!isValidLegalDocumentId(docId)) {
        res.status(400).json({ error: 'Invalid legal document ID. Expected "privacy" or "terms".' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const updated = await saveAdminLegalDocument({
        actorUid: actor.uid,
        actorRole: actor.role,
        id: docId,
        title: typeof body.title === 'string' ? body.title : '',
        subtitle: typeof body.subtitle === 'string' ? body.subtitle : '',
        lastUpdatedLabel:
          typeof body.lastUpdatedLabel === 'string' ? body.lastUpdatedLabel : 'December 2026',
        contentMarkdown: typeof body.contentMarkdown === 'string' ? body.contentMarkdown : '',
      });

      await recordAuditLog(
        actor,
        'LEGAL_DOCUMENT_UPDATED',
        'legal_document',
        docId,
        {
          title: updated.title,
          lastUpdatedLabel: updated.lastUpdatedLabel,
          contentLength: updated.contentMarkdown.length,
        },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true, document: updated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save legal document.';
      const isValidation =
        msg.toLowerCase().includes('must be') || msg.toLowerCase().includes('required');
      res.status(isValidation ? 400 : 500).json({ error: msg });
    }
  }
);

/**
 * POST /api/admin/legal/:id/reset
 * Restores a legal document back to the default Selvix template.
 */
adminRouter.post(
  '/legal/:id/reset',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const docId = req.params.id;
      if (!isValidLegalDocumentId(docId)) {
        res.status(400).json({ error: 'Invalid legal document ID.' });
        return;
      }
      const restored = await resetAdminLegalDocument({
        actorUid: actor.uid,
        actorRole: actor.role,
        id: docId,
      });

      await recordAuditLog(
        actor,
        'LEGAL_DOCUMENT_RESET',
        'legal_document',
        docId,
        { title: restored.title },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true, document: restored });
    } catch (err) {
      console.error('[Admin Legal Reset Error]', err);
      res.status(500).json({ error: 'Failed to reset legal document.' });
    }
  }
);

/**
 * GET /api/admin/stories
 * Returns all Proof & Production Customer Stories for Admin CRUD.
 */
adminRouter.get('/stories', async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const stories = await getAdminCustomerStories(actor.uid, actor.role);
    res.json({ stories });
  } catch (err) {
    console.error('[Admin Stories Fetch Error]', err);
    res.status(500).json({ error: 'Failed to load customer stories.' });
  }
});

/**
 * POST /api/admin/stories
 * Creates or updates a customer story.
 */
adminRouter.post(
  '/stories',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const story = await saveAdminCustomerStory({
        actorUid: actor.uid,
        actorRole: actor.role,
        id: typeof body.id === 'string' ? body.id : undefined,
        company: typeof body.company === 'string' ? body.company : '',
        headline: typeof body.headline === 'string' ? body.headline : '',
        summary: typeof body.summary === 'string' ? body.summary : '',
        beforeText: typeof body.beforeText === 'string' ? body.beforeText : '',
        outcomeText: typeof body.outcomeText === 'string' ? body.outcomeText : '',
        imageUrl: typeof body.imageUrl === 'string' ? body.imageUrl : '',
        metrics: Array.isArray(body.metrics) ? (body.metrics as CustomerStoryMetricDTO[]) : [],
        isFeatured: Boolean(body.isFeatured),
        isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
        sortOrder: typeof body.sortOrder === 'number' ? body.sortOrder : 0,
      });

      await recordAuditLog(
        actor,
        'CUSTOMER_STORY_SAVED',
        'customer_story',
        story.id,
        { company: story.company, isFeatured: story.isFeatured, isActive: story.isActive },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true, story });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save customer story.';
      res.status(msg.includes('must ') || msg.includes('exceeds') ? 400 : 500).json({ error: msg });
    }
  }
);

/**
 * PUT /api/admin/stories/:id
 * Updates a specific customer story.
 */
adminRouter.put(
  '/stories/:id',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const story = await saveAdminCustomerStory({
        actorUid: actor.uid,
        actorRole: actor.role,
        id: req.params.id,
        company: typeof body.company === 'string' ? body.company : '',
        headline: typeof body.headline === 'string' ? body.headline : '',
        summary: typeof body.summary === 'string' ? body.summary : '',
        beforeText: typeof body.beforeText === 'string' ? body.beforeText : '',
        outcomeText: typeof body.outcomeText === 'string' ? body.outcomeText : '',
        imageUrl: typeof body.imageUrl === 'string' ? body.imageUrl : '',
        metrics: Array.isArray(body.metrics) ? (body.metrics as CustomerStoryMetricDTO[]) : [],
        isFeatured: Boolean(body.isFeatured),
        isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
        sortOrder: typeof body.sortOrder === 'number' ? body.sortOrder : 0,
      });

      await recordAuditLog(
        actor,
        'CUSTOMER_STORY_UPDATED',
        'customer_story',
        story.id,
        { company: story.company, isFeatured: story.isFeatured, isActive: story.isActive },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true, story });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update customer story.';
      res.status(msg.includes('must ') || msg.includes('exceeds') ? 400 : 500).json({ error: msg });
    }
  }
);

/**
 * DELETE /api/admin/stories/:id
 */
adminRouter.delete(
  '/stories/:id',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const deleted = await deleteAdminCustomerStory({
        actorUid: actor.uid,
        actorRole: actor.role,
        id: req.params.id,
      });
      if (!deleted) {
        res.status(404).json({ error: 'Customer story not found.' });
        return;
      }

      await recordAuditLog(
        actor,
        'CUSTOMER_STORY_DELETED',
        'customer_story',
        req.params.id,
        {},
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true });
    } catch (err) {
      console.error('[Admin Story Delete Error]', err);
      res.status(500).json({ error: 'Failed to delete customer story.' });
    }
  }
);

/**
 * POST /api/admin/stories/restore-defaults
 */
adminRouter.post(
  '/stories/restore-defaults',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const stories = await restoreDefaultCustomerStories({
        actorUid: actor.uid,
        actorRole: actor.role,
      });
      await recordAuditLog(
        actor,
        'CUSTOMER_STORIES_RESTORED',
        'customer_story',
        'defaults',
        { count: stories.length },
        actor.ipAddress
      );
      invalidatePublicCatalogCache();
      res.json({ ok: true, stories });
    } catch (err) {
      console.error('[Admin Stories Restore Error]', err);
      res.status(500).json({ error: 'Failed to restore default stories.' });
    }
  }
);

/**
 * GET /api/admin/workspace-integrations
 * Returns all Admin-managed Connectors & User Integrations Catalog items.
 */
adminRouter.get('/workspace-integrations', async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const integrations = await getAdminWorkspaceIntegrationsCatalog(actor.uid, actor.role);
    res.json({ integrations });
  } catch (err) {
    console.error('[Admin Workspace Integrations Fetch Error]', err);
    res.status(500).json({ error: 'Failed to load workspace integrations catalog.' });
  }
});

/**
 * POST /api/admin/workspace-integrations
 */
adminRouter.post(
  '/workspace-integrations',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const integration = await saveAdminWorkspaceIntegration({
        actorUid: actor.uid,
        actorRole: actor.role,
        id: typeof body.id === 'string' ? body.id : undefined,
        name: typeof body.name === 'string' ? body.name : '',
        category: typeof body.category === 'string' ? body.category : 'Productivity',
        authType:
          typeof body.authType === 'string'
            ? (body.authType as WorkspaceIntegrationAuthType)
            : 'api_key',
        googleService:
          typeof body.googleService === 'string'
            ? (body.googleService as GoogleWorkspaceServiceType)
            : null,
        description: typeof body.description === 'string' ? body.description : '',
        logoUrl: typeof body.logoUrl === 'string' ? body.logoUrl : '',
        brandColor: typeof body.brandColor === 'string' ? body.brandColor : '#0B57D0',
        apiKeyLabel: typeof body.apiKeyLabel === 'string' ? body.apiKeyLabel : 'API Key',
        apiKeyPlaceholder:
          typeof body.apiKeyPlaceholder === 'string'
            ? body.apiKeyPlaceholder
            : 'Paste your API key...',
        docsUrl: typeof body.docsUrl === 'string' ? body.docsUrl : '',
        termsUrl: typeof body.termsUrl === 'string' ? body.termsUrl : '',
        pricingUrl: typeof body.pricingUrl === 'string' ? body.pricingUrl : '',
        providerRulesUrl: typeof body.providerRulesUrl === 'string' ? body.providerRulesUrl : '',
        credentialsUrl: typeof body.credentialsUrl === 'string' ? body.credentialsUrl : '',
        createdByLabel: typeof body.createdByLabel === 'string' ? body.createdByLabel : '',
        createdByUrl: typeof body.createdByUrl === 'string' ? body.createdByUrl : '',
        limitationsText: typeof body.limitationsText === 'string' ? body.limitationsText : '',
        usesCredits: Boolean(body.usesCredits),
        supportsEnvironment: Boolean(body.supportsEnvironment),
        isRecommended: Boolean(body.isRecommended),
        isFeatured: Boolean(body.isFeatured),
        isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
        sortOrder: typeof body.sortOrder === 'number' ? body.sortOrder : 50,
      });

      await recordAuditLog(
        actor,
        'WORKSPACE_INTEGRATION_SAVED',
        'workspace_integration',
        integration.id,
        {
          name: integration.name,
          category: integration.category,
          authType: integration.authType,
          isActive: integration.isActive,
        },
        actor.ipAddress
      );

      res.json({ ok: true, integration });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save integration.';
      res.status(msg.includes('must ') || msg.includes('exceeds') ? 400 : 500).json({ error: msg });
    }
  }
);

/**
 * PUT /api/admin/workspace-integrations/:id
 */
adminRouter.put(
  '/workspace-integrations/:id',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const integration = await saveAdminWorkspaceIntegration({
        actorUid: actor.uid,
        actorRole: actor.role,
        id: req.params.id,
        name: typeof body.name === 'string' ? body.name : '',
        category: typeof body.category === 'string' ? body.category : 'Productivity',
        authType:
          typeof body.authType === 'string'
            ? (body.authType as WorkspaceIntegrationAuthType)
            : 'api_key',
        googleService:
          typeof body.googleService === 'string'
            ? (body.googleService as GoogleWorkspaceServiceType)
            : null,
        description: typeof body.description === 'string' ? body.description : '',
        logoUrl: typeof body.logoUrl === 'string' ? body.logoUrl : '',
        brandColor: typeof body.brandColor === 'string' ? body.brandColor : '#0B57D0',
        apiKeyLabel: typeof body.apiKeyLabel === 'string' ? body.apiKeyLabel : 'API Key',
        apiKeyPlaceholder:
          typeof body.apiKeyPlaceholder === 'string'
            ? body.apiKeyPlaceholder
            : 'Paste your API key...',
        docsUrl: typeof body.docsUrl === 'string' ? body.docsUrl : '',
        termsUrl: typeof body.termsUrl === 'string' ? body.termsUrl : '',
        pricingUrl: typeof body.pricingUrl === 'string' ? body.pricingUrl : '',
        providerRulesUrl: typeof body.providerRulesUrl === 'string' ? body.providerRulesUrl : '',
        credentialsUrl: typeof body.credentialsUrl === 'string' ? body.credentialsUrl : '',
        createdByLabel: typeof body.createdByLabel === 'string' ? body.createdByLabel : '',
        createdByUrl: typeof body.createdByUrl === 'string' ? body.createdByUrl : '',
        limitationsText: typeof body.limitationsText === 'string' ? body.limitationsText : '',
        usesCredits: Boolean(body.usesCredits),
        supportsEnvironment: Boolean(body.supportsEnvironment),
        isRecommended: Boolean(body.isRecommended),
        isFeatured: Boolean(body.isFeatured),
        isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
        sortOrder: typeof body.sortOrder === 'number' ? body.sortOrder : 50,
      });

      await recordAuditLog(
        actor,
        'WORKSPACE_INTEGRATION_UPDATED',
        'workspace_integration',
        integration.id,
        {
          name: integration.name,
          category: integration.category,
          authType: integration.authType,
          isActive: integration.isActive,
        },
        actor.ipAddress
      );

      res.json({ ok: true, integration });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update integration.';
      res.status(msg.includes('must ') || msg.includes('exceeds') ? 400 : 500).json({ error: msg });
    }
  }
);

/**
 * DELETE /api/admin/workspace-integrations/:id
 */
adminRouter.delete(
  '/workspace-integrations/:id',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const deleted = await deleteAdminWorkspaceIntegration({
        actorUid: actor.uid,
        actorRole: actor.role,
        id: req.params.id,
      });
      if (!deleted) {
        res.status(404).json({ error: 'Integration not found.' });
        return;
      }

      await recordAuditLog(
        actor,
        'WORKSPACE_INTEGRATION_DELETED',
        'workspace_integration',
        req.params.id,
        {},
        actor.ipAddress
      );

      res.json({ ok: true });
    } catch (err) {
      console.error('[Admin Workspace Integration Delete Error]', err);
      res.status(500).json({ error: 'Failed to delete integration.' });
    }
  }
);

/**
 * POST /api/admin/workspace-integrations/restore-defaults
 */
adminRouter.post(
  '/workspace-integrations/restore-defaults',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const integrations = await restoreDefaultWorkspaceIntegrations({
        actorUid: actor.uid,
        actorRole: actor.role,
      });
      await recordAuditLog(
        actor,
        'WORKSPACE_INTEGRATIONS_RESTORED',
        'workspace_integration',
        'defaults',
        { count: integrations.length },
        actor.ipAddress
      );
      res.json({ ok: true, integrations });
    } catch (err) {
      console.error('[Admin Workspace Integrations Restore Error]', err);
      res.status(500).json({ error: 'Failed to restore default integrations.' });
    }
  }
);

/**
 * GET /api/admin/solutions
 * Returns all editable Solutions pages & menu items.
 */
adminRouter.get('/solutions', async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const pages = await getAdminSolutionsPages(actor.uid, actor.role);
    res.json({ pages });
  } catch (err) {
    console.error('[Admin Solutions Fetch Error]', err);
    res.status(500).json({ error: 'Failed to load solutions pages.' });
  }
});

/**
 * POST /api/admin/solutions
 * Create a new Solution page & navigation item.
 */
adminRouter.post(
  '/solutions',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const page = await saveAdminSolutionPage({
        actorUid: actor.uid,
        actorRole: actor.role,
        payload: body,
      });

      await recordAuditLog(
        actor,
        'SOLUTION_PAGE_CREATED',
        'solution_page',
        page.slug,
        { menuLabel: page.menuLabel, isActive: page.isActive },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true, page });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create solution page.';
      res
        .status(msg.includes('must ') || msg.includes('exceeds') ? 400 : 500)
        .json({ error: msg });
    }
  }
);

/**
 * PUT /api/admin/solutions/:slug
 * Update an existing Solution page (or rename its slug).
 */
adminRouter.put(
  '/solutions/:slug',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const page = await saveAdminSolutionPage({
        actorUid: actor.uid,
        actorRole: actor.role,
        targetSlug: req.params.slug,
        payload: body,
      });

      await recordAuditLog(
        actor,
        'SOLUTION_PAGE_UPDATED',
        'solution_page',
        page.slug,
        { menuLabel: page.menuLabel, isActive: page.isActive },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true, page });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update solution page.';
      res
        .status(msg.includes('must ') || msg.includes('exceeds') ? 400 : 500)
        .json({ error: msg });
    }
  }
);

/**
 * DELETE /api/admin/solutions/:slug
 */
adminRouter.delete(
  '/solutions/:slug',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const deleted = await deleteAdminSolutionPage({
        actorUid: actor.uid,
        actorRole: actor.role,
        slug: req.params.slug,
      });
      if (!deleted) {
        res.status(404).json({ error: 'Solution page not found.' });
        return;
      }

      await recordAuditLog(
        actor,
        'SOLUTION_PAGE_DELETED',
        'solution_page',
        req.params.slug,
        {},
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true });
    } catch (err) {
      console.error('[Admin Solution Delete Error]', err);
      res.status(500).json({ error: 'Failed to delete solution page.' });
    }
  }
);

/**
 * POST /api/admin/solutions/restore-defaults
 */
adminRouter.post(
  '/solutions/restore-defaults',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const pages = await restoreDefaultSolutionsPages({
        actorUid: actor.uid,
        actorRole: actor.role,
      });
      await recordAuditLog(
        actor,
        'SOLUTIONS_PAGES_RESTORED',
        'solution_page',
        'defaults',
        { count: pages.length },
        actor.ipAddress
      );
      invalidatePublicCatalogCache();
      res.json({ ok: true, pages });
    } catch (err) {
      console.error('[Admin Solutions Restore Error]', err);
      res.status(500).json({ error: 'Failed to restore default solutions pages.' });
    }
  }
);

/**
 * GET /api/admin/marquee
 * Returns scrolling company marquee configuration for Landing Page.
 */
adminRouter.get('/marquee', async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const marquee = await getAdminLandingMarquee(actor.uid, actor.role);
    res.json({ marquee });
  } catch (err) {
    console.error('[Admin Marquee Fetch Error]', err);
    res.status(500).json({ error: 'Failed to load scrolling marquee companies.' });
  }
});

/**
 * PUT /api/admin/marquee
 * Updates heading, company list, uploaded logos, order, and active flags for Landing marquee.
 */
adminRouter.put(
  '/marquee',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const marquee = await saveAdminLandingMarquee({
        actorUid: actor.uid,
        actorRole: actor.role,
        payload: body,
      });

      await recordAuditLog(
        actor,
        'LANDING_MARQUEE_UPDATED',
        'landing_marquee',
        'landing',
        { heading: marquee.heading, count: marquee.brands.length },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true, marquee });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save scrolling marquee.';
      res
        .status(msg.includes('Please ') || msg.includes('must ') || msg.includes('exceeds') ? 400 : 500)
        .json({ error: msg });
    }
  }
);

/**
 * POST /api/admin/marquee/restore-defaults
 */
adminRouter.post(
  '/marquee/restore-defaults',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const marquee = await restoreDefaultLandingMarquee({
        actorUid: actor.uid,
        actorRole: actor.role,
      });

      await recordAuditLog(
        actor,
        'LANDING_MARQUEE_RESTORED',
        'landing_marquee',
        'defaults',
        { count: marquee.brands.length },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true, marquee });
    } catch (err) {
      console.error('[Admin Marquee Restore Error]', err);
      res.status(500).json({ error: 'Failed to restore default scrolling marquee.' });
    }
  }
);

/**
 * GET /api/admin/stack
 * Returns the "For building and beyond" stack cards configuration for Landing Page.
 */
adminRouter.get('/stack', async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const stack = await getAdminLandingStack(actor.uid, actor.role);
    res.json({ stack });
  } catch (err) {
    console.error('[Admin Stack Fetch Error]', err);
    res.status(500).json({ error: 'Failed to load stack showcase cards.' });
  }
});

/**
 * PUT /api/admin/stack
 * Updates headings, stack integration cards, logos, badges, order, and active flags.
 */
adminRouter.put(
  '/stack',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const stack = await saveAdminLandingStack({
        actorUid: actor.uid,
        actorRole: actor.role,
        payload: body,
      });

      await recordAuditLog(
        actor,
        'LANDING_STACK_UPDATED',
        'landing_stack',
        'landing',
        { heading: stack.heading, count: stack.items.length },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true, stack });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save stack showcase cards.';
      res
        .status(msg.includes('Please ') || msg.includes('must ') || msg.includes('exceeds') ? 400 : 500)
        .json({ error: msg });
    }
  }
);

/**
 * POST /api/admin/stack/restore-defaults
 */
adminRouter.post(
  '/stack/restore-defaults',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const stack = await restoreDefaultLandingStack({
        actorUid: actor.uid,
        actorRole: actor.role,
      });

      await recordAuditLog(
        actor,
        'LANDING_STACK_RESTORED',
        'landing_stack',
        'defaults',
        { count: stack.items.length },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true, stack });
    } catch (err) {
      console.error('[Admin Stack Restore Error]', err);
      res.status(500).json({ error: 'Failed to restore default stack showcase cards.' });
    }
  }
);

/**
 * GET /api/admin/stack-logos
 * Returns custom logos configured for All Stacks and Target Databases inside Stack Studio.
 */
adminRouter.get('/stack-logos', async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const logos = await getAdminStackStudioLogos(actor.uid, actor.role);
    res.json({ logos });
  } catch (err) {
    console.error('[Admin Stack Logos Fetch Error]', err);
    res.status(500).json({ error: 'Failed to load Stack Studio custom logos.' });
  }
});

/**
 * PUT /api/admin/stack-logos
 * Saves custom logos for All Stacks and Target Databases inside Stack Studio.
 */
adminRouter.put(
  '/stack-logos',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const logos = await saveAdminStackStudioLogos({
        actorUid: actor.uid,
        actorRole: actor.role,
        payload: {
          stackLogos:
            body.stackLogos && typeof body.stackLogos === 'object'
              ? (body.stackLogos as Record<string, string>)
              : {},
          databaseLogos:
            body.databaseLogos && typeof body.databaseLogos === 'object'
              ? (body.databaseLogos as Record<string, string>)
              : {},
        },
      });

      await recordAuditLog(
        actor,
        'STACK_STUDIO_LOGOS_UPDATED',
        'stack_studio_logos',
        'all_stacks',
        {
          stackLogoCount: Object.keys(logos.stackLogos).length,
          databaseLogoCount: Object.keys(logos.databaseLogos).length,
        },
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true, logos });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save Stack Studio logos.';
      res
        .status(
          msg.includes('URL') ||
            msg.includes('SVG') ||
            msg.includes('large') ||
            msg.includes('exceeds') ||
            msg.includes('Invalid')
            ? 400
            : 500
        )
        .json({ error: msg });
    }
  }
);

/**
 * POST /api/admin/stack-logos/reset
 * Resets all custom Stack Studio logos back to default monograms.
 */
adminRouter.post(
  '/stack-logos/reset',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const logos = await resetAdminStackStudioLogos({
        actorUid: actor.uid,
        actorRole: actor.role,
      });

      await recordAuditLog(
        actor,
        'STACK_STUDIO_LOGOS_RESET',
        'stack_studio_logos',
        'defaults',
        {},
        actor.ipAddress
      );

      invalidatePublicCatalogCache();
      res.json({ ok: true, logos });
    } catch (err) {
      console.error('[Admin Stack Logos Reset Error]', err);
      res.status(500).json({ error: 'Failed to reset Stack Studio logos.' });
    }
  }
);

/**
 * GET /api/admin/email-center
 * Loads Social Media & Email Branding configuration, SMTP/Resend delivery status, registered users, and sent history.
 */
adminRouter.get('/email-center', async (req: AdminRequest, res) => {
  try {
    const actor = req.adminUser!;
    const [branding, deliveryStatus, campaigns, userRows] = await Promise.all([
      getEmailBrandingConfig(),
      getEmailDeliveryStatus(),
      getEmailCampaignHistory(),
      withRlsContext(actor.uid, actor.role, async (tx) => {
        return tx
          .select({
            uid: users.uid,
            email: users.email,
            fullName: users.fullName,
            planTier: users.planTier,
            status: users.status,
          })
          .from(users)
          .orderBy(desc(users.createdAt));
      }),
    ]);

    res.json({
      branding,
      deliveryStatus,
      users: userRows.filter((u) => u.email && u.email.includes('@')),
      campaigns,
    });
  } catch (err) {
    console.error('[Admin Email Center Get Error]', err);
    res.status(500).json({ error: 'Failed to load email notification center.' });
  }
});

/**
 * PUT /api/admin/email-center/branding
 * Updates Social Media pages & Selvix Email footer branding used across all automated and manual emails.
 */
adminRouter.put(
  '/email-center/branding',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const branding = await saveEmailBrandingConfig({
        input: body,
        actorUid: actor.uid,
        actorRole: actor.role,
        actorEmail: actor.email,
      });

      await recordAuditLog(
        actor,
        'EMAIL_BRANDING_SOCIAL_UPDATED',
        'email_branding',
        'default',
        { companyName: branding.companyName, socialLinks: branding.socialLinks },
        actor.ipAddress
      );

      res.json({ ok: true, branding });
    } catch (err) {
      console.error('[Admin Email Branding Save Error]', err);
      res.status(500).json({ error: 'Failed to save email branding & social media links.' });
    }
  }
);

/**
 * POST /api/admin/email-center/upload-image
 * Stores an uploaded photo in DB and returns a public HTTPS URL (/api/media/email/:assetId) safe for Gmail/email clients.
 */
adminRouter.post(
  '/email-center/upload-image',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : undefined;
      if (!dataUrl) {
        res.status(400).json({ error: 'Image dataUrl is required.' });
        return;
      }

      const saved = await saveUploadedEmailImageAsset({
        dataUrlOrBase64: dataUrl,
        mimeType,
        actorUid: actor.uid,
        actorRole: actor.role,
        actorEmail: actor.email,
      });
      const origin = await resolvePublicMediaOrigin(req);
      const url = `${origin.replace(/\/+$/, '')}/api/media/email/${saved.assetId}`;

      res.status(201).json({ ok: true, assetId: saved.assetId, url });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to upload notification image.';
      res.status(400).json({ error: msg });
    }
  }
);

/**
 * POST /api/admin/email-center/send
 * Sends a branded Selvix AI Builder manual notification email to ALL registered users or selected individual recipients.
 */
adminRouter.post(
  '/email-center/send',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 180) : '';
      const heading = typeof body.heading === 'string' ? body.heading.trim().slice(0, 200) : '';
      const messageBody =
        typeof body.messageBody === 'string' ? body.messageBody.trim().slice(0, 8000) : '';
      const recipientMode = body.recipientMode === 'all' ? 'all' : 'selected';
      const rawRecipients = Array.isArray(body.recipientEmails) ? body.recipientEmails : [];
      const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim().slice(0, 1200) : '';
      const ctaLabel = typeof body.ctaLabel === 'string' ? body.ctaLabel.trim().slice(0, 80) : '';
      const ctaUrl = typeof body.ctaUrl === 'string' ? body.ctaUrl.trim().slice(0, 500) : '';

      if (!subject) {
        res.status(400).json({ error: 'Weka kichwa cha somo (Email Subject).' });
        return;
      }
      if (!messageBody) {
        res.status(400).json({ error: 'Weka ujumbe wa email kabla ya kutuma.' });
        return;
      }

      const delivery = await getEmailDeliveryStatus();
      if (!delivery.configured) {
        res.status(503).json({
          error:
            'Huduma ya kutuma email (SMTP au Resend) haijawekwa bado. Sanidi SMTP au Resend API Key kwenye APIs & Vault.',
        });
        return;
      }

      const dbUsers = await withRlsContext(actor.uid, actor.role, async (tx) => {
        return tx
          .select({
            email: users.email,
            fullName: users.fullName,
            status: users.status,
          })
          .from(users);
      });

      const nameByEmail = new Map<string, string>();
      for (const u of dbUsers) {
        const clean = (u.email || '').trim().toLowerCase();
        if (clean && clean.includes('@')) {
          nameByEmail.set(clean, u.fullName || clean.split('@')[0]);
        }
      }

      let targets: Array<{ email: string; name: string }> = [];
      if (recipientMode === 'all') {
        const seen = new Set<string>();
        for (const u of dbUsers) {
          const clean = (u.email || '').trim().toLowerCase();
          if (!clean || !clean.includes('@') || u.status === 'suspended' || seen.has(clean)) {
            continue;
          }
          seen.add(clean);
          targets.push({ email: clean, name: u.fullName || clean.split('@')[0] });
        }
      } else {
        const seen = new Set<string>();
        for (const entry of rawRecipients) {
          const clean = String(entry || '').trim().toLowerCase();
          if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) || seen.has(clean)) continue;
          seen.add(clean);
          targets.push({
            email: clean,
            name: nameByEmail.get(clean) || clean.split('@')[0],
          });
        }
      }

      if (targets.length === 0) {
        res.status(400).json({ error: 'Chagua angalau mpokeaji mmoja sahihi wa barua pepe.' });
        return;
      }

      const origin = await resolvePublicMediaOrigin(req);
      let sentCount = 0;
      let failedCount = 0;
      const errors: string[] = [];

      for (const target of targets) {
        const result = await sendAdminManualNotificationEmail({
          toEmail: target.email,
          recipientName: target.name,
          subject,
          heading: heading || subject,
          messageBody,
          imageUrl: imageUrl || undefined,
          ctaLabel: ctaLabel || undefined,
          ctaUrl: ctaUrl || undefined,
          studioUrlOverride: origin,
        });
        if (result.sent) {
          sentCount += 1;
        } else {
          failedCount += 1;
          if (result.error && errors.length < 5) {
            errors.push(`${target.email}: ${result.error}`);
          }
        }
      }

      const campaignRecord = {
        id: `cmp_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
        subject,
        heading: heading || subject,
        recipientMode: recipientMode as 'all' | 'selected',
        totalRecipients: targets.length,
        sentCount,
        failedCount,
        imageUrl: imageUrl || undefined,
        sentBy: actor.email,
        createdAt: new Date().toISOString(),
      };

      const campaigns = await appendEmailCampaignHistory({
        record: campaignRecord,
        actorUid: actor.uid,
        actorRole: actor.role,
        actorEmail: actor.email,
      });

      await recordAuditLog(
        actor,
        'ADMIN_MANUAL_EMAIL_SENT',
        'email_campaign',
        campaignRecord.id,
        {
          subject,
          recipientMode,
          totalTargets: targets.length,
          sentCount,
          failedCount,
        },
        actor.ipAddress
      );

      res.json({
        ok: sentCount > 0,
        record: campaignRecord,
        campaigns,
        errors,
      });
    } catch (err) {
      console.error('[Admin Manual Email Send Error]', err);
      res.status(500).json({ error: 'Failed to dispatch notification emails.' });
    }
  }
);

/**
 * GET /api/admin/in-app-notifications
 * Loads sound/ringtone settings, sent in-app notification history, and users list.
 */
adminRouter.get('/in-app-notifications', async (_req: AdminRequest, res) => {
  try {
    const overview = await getAdminNotificationsOverview();
    res.json({ ok: true, ...overview });
  } catch (err) {
    console.error('[Admin In-App Notifications Get Error]', err);
    res.status(500).json({ error: 'Failed to load in-app notifications.' });
  }
});

/**
 * PUT /api/admin/in-app-notifications/settings
 * Enables or disables global notification sound for users.
 */
adminRouter.put(
  '/in-app-notifications/settings',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const soundEnabled = Boolean(req.body?.soundEnabled);
      const soundSettings = await updateNotificationSoundSettings({
        soundEnabled,
        actorEmail: actor.email,
      });
      await recordAuditLog(
        actor,
        'IN_APP_NOTIFICATION_SOUND_UPDATED',
        'notification_settings',
        'default',
        { soundEnabled },
        actor.ipAddress
      );
      res.json({ ok: true, soundSettings });
    } catch (err) {
      console.error('[Admin Notification Sound Toggle Error]', err);
      res.status(500).json({ error: 'Failed to update notification sound setting.' });
    }
  }
);

/**
 * POST /api/admin/in-app-notifications/upload-image
 * Uploads an image for an in-app notification card (PNG/JPG/WebP/GIF up to 3MB).
 */
adminRouter.post(
  '/in-app-notifications/upload-image',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : undefined;
      const originalName = typeof req.body?.fileName === 'string' ? req.body.fileName : undefined;
      if (!dataUrl) {
        res.status(400).json({ error: 'Image dataUrl is required.' });
        return;
      }
      const saved = await saveNotificationImageAsset({
        dataUrl,
        mimeType,
        originalName,
        actorEmail: actor.email,
      });
      res.status(201).json({ ok: true, ...saved });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to upload notification image.';
      res.status(400).json({ error: msg });
    }
  }
);

/**
 * POST /api/admin/in-app-notifications/upload-ringtone
 * Uploads a custom audio ringtone played when new notifications arrive (MP3/WAV/OGG/M4A up to 2.5MB).
 */
adminRouter.post(
  '/in-app-notifications/upload-ringtone',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : undefined;
      const originalName = typeof req.body?.fileName === 'string' ? req.body.fileName : undefined;
      if (!dataUrl) {
        res.status(400).json({ error: 'Ringtone audio dataUrl is required.' });
        return;
      }
      const soundSettings = await saveNotificationRingtoneAsset({
        dataUrl,
        mimeType,
        originalName,
        actorEmail: actor.email,
      });
      await recordAuditLog(
        actor,
        'IN_APP_NOTIFICATION_RINGTONE_UPLOADED',
        'notification_settings',
        'default',
        { ringtoneName: soundSettings.ringtoneName, mimeType: soundSettings.ringtoneMimeType },
        actor.ipAddress
      );
      res.status(201).json({ ok: true, soundSettings });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to upload notification ringtone.';
      res.status(400).json({ error: msg });
    }
  }
);

/**
 * DELETE /api/admin/in-app-notifications/ringtone
 * Removes the uploaded custom ringtone and reverts to the built-in gentle chime.
 */
adminRouter.delete(
  '/in-app-notifications/ringtone',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const soundSettings = await removeNotificationRingtone(actor.email);
      await recordAuditLog(
        actor,
        'IN_APP_NOTIFICATION_RINGTONE_REMOVED',
        'notification_settings',
        'default',
        {},
        actor.ipAddress
      );
      res.json({ ok: true, soundSettings });
    } catch (err) {
      console.error('[Admin Remove Ringtone Error]', err);
      res.status(500).json({ error: 'Failed to remove ringtone.' });
    }
  }
);

/**
 * POST /api/admin/in-app-notifications/send
 * Sends an in-app notification (with optional image & CTA) to ALL users or selected user UIDs.
 */
adminRouter.post(
  '/in-app-notifications/send',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const title = typeof body.title === 'string' ? body.title : '';
      const message = typeof body.message === 'string' ? body.message : '';
      const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl : null;
      const ctaLabel = typeof body.ctaLabel === 'string' ? body.ctaLabel : null;
      const ctaUrl = typeof body.ctaUrl === 'string' ? body.ctaUrl : null;
      const targetMode = body.targetMode === 'selected' ? 'selected' : 'all';
      const targetUids = Array.isArray(body.targetUids)
        ? body.targetUids.map((u) => String(u || ''))
        : [];

      const record = await createAdminNotification({
        title,
        message,
        imageUrl,
        ctaLabel,
        ctaUrl,
        targetMode,
        targetUids,
        createdBy: actor.email,
      });

      await recordAuditLog(
        actor,
        'IN_APP_NOTIFICATION_SENT',
        'in_app_notification',
        record.id,
        { title: record.title, targetMode, recipientCount: record.recipientCount },
        actor.ipAddress
      );

      const overview = await getAdminNotificationsOverview();
      res.status(201).json({ ok: true, record, ...overview });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send in-app notification.';
      res.status(400).json({ error: msg });
    }
  }
);

/**
 * DELETE /api/admin/in-app-notifications/:id
 * Deletes a sent notification from history and user feeds.
 */
adminRouter.delete(
  '/in-app-notifications/:id',
  requireAdminRole(['super_admin', 'admin']),
  async (req: AdminRequest, res) => {
    try {
      const actor = req.adminUser!;
      const notifId = String(req.params.id || '').trim();
      if (!notifId) {
        res.status(400).json({ error: 'Notification ID is required.' });
        return;
      }
      await deleteAdminNotification(notifId);
      await recordAuditLog(
        actor,
        'IN_APP_NOTIFICATION_DELETED',
        'in_app_notification',
        notifId,
        {},
        actor.ipAddress
      );
      const overview = await getAdminNotificationsOverview();
      res.json({ ok: true, ...overview });
    } catch (err) {
      console.error('[Admin Delete Notification Error]', err);
      res.status(500).json({ error: 'Failed to delete notification.' });
    }
  }
);





