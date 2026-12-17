import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import { and, desc, eq, inArray, ne, or } from 'drizzle-orm';
import { withRlsContext } from '../../db/index.ts';
import { projectInvitations, userProjects, users } from '../../db/schema.ts';
import type {
  CollaboratorRole,
  GeneratedFile,
  LinkAccessPermission,
  Project,
  ProjectCollaborator,
  ProjectInvitationDTO,
  ProjectVisibility,
} from '../../shared/types/models.ts';
import { hashSessionToken } from '../services/admin/cryptoSecurity.ts';
import { getEffectiveDomainConfig } from '../services/deployment/domainManagementService.ts';
import {
  sendProjectInviteAcceptedEmail,
  sendProjectInviteVerificationEmail,
} from '../services/emailService.ts';
import { resolveAuthenticatedPublicUser } from '../services/publicSessionService.ts';

export const projectSharingRouter = Router();

const VALID_COLLAB_ROLES: CollaboratorRole[] = ['owner', 'admin', 'editor', 'viewer'];
const VALID_VISIBILITIES: ProjectVisibility[] = ['private', 'workspace', 'public'];
const VALID_LINK_ACCESS: LinkAccessPermission[] = ['none', 'view', 'edit'];

function normalizeRole(value: unknown): CollaboratorRole {
  return typeof value === 'string' && VALID_COLLAB_ROLES.includes(value as CollaboratorRole)
    ? (value as CollaboratorRole)
    : 'editor';
}

function normalizeVisibility(value: unknown): ProjectVisibility {
  return typeof value === 'string' && VALID_VISIBILITIES.includes(value as ProjectVisibility)
    ? (value as ProjectVisibility)
    : 'private';
}

function normalizeLinkAccess(value: unknown): LinkAccessPermission {
  return typeof value === 'string' && VALID_LINK_ACCESS.includes(value as LinkAccessPermission)
    ? (value as LinkAccessPermission)
    : 'view';
}

function maskEmailAddress(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

async function getResolvedAppBaseUrl(req: Request): Promise<string> {
  const domainCfg = await getEffectiveDomainConfig().catch(() => null);
  const hostHeader = String(req.headers['x-forwarded-host'] || req.get('host') || '')
    .split(',')[0]
    .trim();
  const isLocal = hostHeader.startsWith('localhost') || hostHeader.startsWith('127.0.0.1');
  if (hostHeader) {
    const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const proto = isLocal ? (rawProto === 'https' ? 'https' : 'http') : 'https';
    return `${proto}://${hostHeader}`;
  }
  if (domainCfg?.studioUrl) {
    return domainCfg.studioUrl;
  }
  const envAppUrl = process.env.APP_URL?.trim();
  if (envAppUrl && envAppUrl !== 'MY_APP_URL') {
    try {
      return new URL(envAppUrl).origin;
    } catch {
      // ignore invalid APP_URL
    }
  }
  return 'https://builder.selvixtech.online';
}

function sanitizeFilesRecord(raw: unknown): Record<string, GeneratedFile> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 120);
  const out: Record<string, GeneratedFile> = {};
  const now = new Date().toISOString();
  for (const [key, val] of entries) {
    if (!key || key.length > 220 || !val || typeof val !== 'object') continue;
    const f = val as Record<string, unknown>;
    if (typeof f.content !== 'string') continue;
    const safePath = typeof f.path === 'string' && f.path.trim() ? f.path.trim().slice(0, 220) : key;
    const lang =
      typeof f.language === 'string' &&
      ['typescript', 'tsx', 'css', 'html', 'json', 'markdown', 'javascript'].includes(f.language)
        ? (f.language as GeneratedFile['language'])
        : 'tsx';
    out[safePath] = {
      path: safePath,
      content: f.content.slice(0, 400_000),
      language: lang,
      updatedAt: typeof f.updatedAt === 'string' ? f.updatedAt : now,
    };
  }
  return out;
}

function mapInvitationRow(
  row: typeof projectInvitations.$inferSelect,
  verifyUrl?: string
): ProjectInvitationDTO {
  return {
    id: row.id,
    projectId: row.projectId,
    projectName: row.projectName,
    ownerUid: row.ownerUid,
    ownerEmail: row.ownerEmail,
    ownerName: row.ownerName,
    inviteeEmail: row.inviteeEmail,
    inviteeName: row.inviteeName,
    inviteeUid: row.inviteeUid ?? null,
    role: normalizeRole(row.role),
    status: (row.status as ProjectInvitationDTO['status']) || 'pending',
    ...(verifyUrl ? { verifyUrl } : {}),
    expiresAt: row.expiresAt.toISOString(),
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function hydrateSharedProject(params: {
  projectRow: typeof userProjects.$inferSelect;
  inviteRow: typeof projectInvitations.$inferSelect;
  allInvites: Array<typeof projectInvitations.$inferSelect>;
}): Project {
  const { projectRow, inviteRow, allInvites } = params;
  const files = sanitizeFilesRecord(projectRow.filesJson);
  const nowIso = projectRow.updatedAt.toISOString();
  const collaborators: ProjectCollaborator[] = allInvites
    .filter((i) => i.status !== 'revoked')
    .map((i) => ({
      id: i.id,
      name: i.inviteeName || i.inviteeEmail.split('@')[0],
      email: i.inviteeEmail,
      role: normalizeRole(i.role),
      status: (i.status as ProjectCollaborator['status']) || 'pending',
      verifiedAt: i.verifiedAt ? i.verifiedAt.toISOString() : null,
      addedAt: i.createdAt.toISOString(),
    }));

  const storedMessages = Array.isArray(projectRow.messagesJson) ? projectRow.messagesJson : [];
  const storedVersions = Array.isArray(projectRow.versionsJson) ? projectRow.versionsJson : [];
  const joinNotice = {
    id: `msg-shared-${inviteRow.id}`,
    role: 'assistant' as const,
    content: `Umejiunga kwenye mradi "${projectRow.name}" ulioshirikiwa na ${inviteRow.ownerName || inviteRow.ownerEmail} ukiwa na ruhusa ya "${normalizeRole(inviteRow.role)}".`,
    createdAt: (inviteRow.verifiedAt ?? inviteRow.createdAt).toISOString(),
  };

  return {
    id: projectRow.projectId,
    userId: projectRow.ownerUid,
    name: projectRow.name,
    description:
      projectRow.description ||
      `Shared workspace owned by ${inviteRow.ownerName || inviteRow.ownerEmail}`,
    subdomainSlug: projectRow.subdomainSlug || undefined,
    visibility: normalizeVisibility(projectRow.visibility),
    linkAccess: normalizeLinkAccess(projectRow.linkAccess),
    collaborators,
    isShared: true,
    sharedByName: inviteRow.ownerName,
    sharedByEmail: inviteRow.ownerEmail,
    sharedRole: normalizeRole(inviteRow.role),
    files,
    messages:
      storedMessages.length > 0
        ? [...storedMessages, joinNotice]
        : [joinNotice],
    versions:
      storedVersions.length > 0
        ? storedVersions
        : [
            {
              id: `ver-shared-${projectRow.updatedAt.getTime()}`,
              label: 'Shared workspace snapshot',
              source: 'manual',
              createdAt: nowIso,
              files: structuredClone(files),
            },
          ],
    starred: false,
    lastPrompt: projectRow.lastPrompt || undefined,
    createdAt: projectRow.createdAt.toISOString(),
    updatedAt: nowIso,
  };
}

/**
 * GET /api/projects/invitations/preview?token=...
 * Public safe metadata lookup for /verify-invite?token=... (never exposes project source files).
 */
projectSharingRouter.get('/invitations/preview', async (req, res) => {
  try {
    const rawToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!rawToken || rawToken.length < 16) {
      res.status(400).json({ error: 'Kiungo cha uthibitisho si sahihi.' });
      return;
    }

    const tokenHash = hashSessionToken(rawToken);
    const invite = await withRlsContext('public', 'system_auth', async (tx) => {
      const rows = await tx
        .select()
        .from(projectInvitations)
        .where(eq(projectInvitations.tokenHash, tokenHash));
      return rows[0] ?? null;
    });

    if (!invite) {
      res.status(404).json({ error: 'Mwaliko huu haupatikani au umefutwa.' });
      return;
    }

    const expired = invite.expiresAt.getTime() < Date.now();
    res.json({
      ok: true,
      invitation: {
        id: invite.id,
        projectId: invite.projectId,
        projectName: invite.projectName,
        ownerName: invite.ownerName,
        inviteeEmailMasked: maskEmailAddress(invite.inviteeEmail),
        role: normalizeRole(invite.role),
        status: invite.status,
        expired,
        expiresAt: invite.expiresAt.toISOString(),
        verifiedAt: invite.verifiedAt ? invite.verifiedAt.toISOString() : null,
      },
    });
  } catch (err) {
    console.error('[Invitation Preview Error]', err);
    res.status(500).json({ error: 'Imeshindwa kusoma taarifa za mwaliko.' });
  }
});

/**
 * POST /api/projects/invitations/verify
 * Verifies invitation token for the authenticated user (email must match invited email),
 * marks invitation `'verified'`, and returns the hydrated shared project.
 */
projectSharingRouter.post('/invitations/verify', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller || !caller.email) {
      res.status(401).json({
        error: 'Tafadhali ingia au fungua akaunti yako kwanza ili kuthibitisha mwaliko huu.',
        requiresAuth: true,
      });
      return;
    }

    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (!rawToken || rawToken.length < 16) {
      res.status(400).json({ error: 'Kiungo cha uthibitisho si sahihi.' });
      return;
    }

    const tokenHash = hashSessionToken(rawToken);
    const callerEmail = caller.email.trim().toLowerCase();

    const verifiedResult = await withRlsContext(caller.uid, 'system_auth', async (tx) => {
      const inviteRows = await tx
        .select()
        .from(projectInvitations)
        .where(eq(projectInvitations.tokenHash, tokenHash));
      const invite = inviteRows[0];
      if (!invite) {
        return { errorStatus: 404 as const, error: 'Mwaliko huu haupatikani au umefutwa.' };
      }
      if (invite.status === 'revoked') {
        return { errorStatus: 410 as const, error: 'Mwaliko huu ulifutwa na mmiliki wa mradi.' };
      }
      if (invite.expiresAt.getTime() < Date.now()) {
        return { errorStatus: 410 as const, error: 'Muda wa kiungo hiki umeisha. Muombe mmiliki akutume upya.' };
      }
      if (invite.inviteeEmail.toLowerCase() !== callerEmail) {
        return {
          errorStatus: 403 as const,
          error: `Mwaliko huu ulitumwa kwenda ${maskEmailAddress(invite.inviteeEmail)}. Ingia kwa barua pepe hiyo ili kuthibitisha.`,
        };
      }

      const now = new Date();
      const updatedRows = await tx
        .update(projectInvitations)
        .set({
          status: 'verified',
          inviteeUid: caller.uid,
          verifiedAt: invite.verifiedAt ?? now,
          updatedAt: now,
        })
        .where(eq(projectInvitations.id, invite.id))
        .returning();
      const updatedInvite = updatedRows[0] ?? invite;

      const projRows = await tx
        .select()
        .from(userProjects)
        .where(eq(userProjects.projectId, invite.projectId));
      const projRow = projRows[0];

      const allInvites = await tx
        .select()
        .from(projectInvitations)
        .where(eq(projectInvitations.projectId, invite.projectId));

      return { updatedInvite, projRow, allInvites };
    });

    if ('errorStatus' in verifiedResult && typeof verifiedResult.errorStatus === 'number') {
      res.status(verifiedResult.errorStatus).json({ error: verifiedResult.error });
      return;
    }

    const hydratedProject = verifiedResult.projRow
      ? hydrateSharedProject({
          projectRow: verifiedResult.projRow,
          inviteRow: verifiedResult.updatedInvite,
          allInvites: verifiedResult.allInvites,
        })
      : null;

    if (verifiedResult.updatedInvite.ownerEmail) {
      void sendProjectInviteAcceptedEmail({
        toEmail: verifiedResult.updatedInvite.ownerEmail,
        ownerName: verifiedResult.updatedInvite.ownerName,
        collaboratorName: verifiedResult.updatedInvite.inviteeName || caller.email.split('@')[0],
        collaboratorEmail: callerEmail,
        projectName: verifiedResult.updatedInvite.projectName,
        role: normalizeRole(verifiedResult.updatedInvite.role),
      }).catch(() => {});
    }

    res.json({
      ok: true,
      role: normalizeRole(verifiedResult.updatedInvite.role),
      invitation: mapInvitationRow(verifiedResult.updatedInvite),
      project: hydratedProject,
    });
  } catch (err) {
    console.error('[Invitation Verify Error]', err);
    res.status(500).json({ error: 'Imeshindwa kuthibitisha mwaliko wa mradi.' });
  }
});

/**
 * GET /api/projects/shared
 * Returns all projects shared with the authenticated user whose invitations are verified.
 */
projectSharingRouter.get('/shared', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to load shared projects.' });
      return;
    }

    const callerEmail = caller.email.trim().toLowerCase();
    const { sharedProjects, promotedInvites } = await withRlsContext(
      caller.uid,
      'system_auth',
      async (tx) => {
        const candidateInvites = await tx
          .select()
          .from(projectInvitations)
          .where(
            and(
              ne(projectInvitations.status, 'revoked'),
              callerEmail
                ? or(
                    eq(projectInvitations.inviteeUid, caller.uid),
                    eq(projectInvitations.inviteeEmail, callerEmail)
                  )
                : eq(projectInvitations.inviteeUid, caller.uid)
            )
          )
          .orderBy(desc(projectInvitations.createdAt));

        const nowMs = Date.now();
        const now = new Date();
        const activeInvites: Array<typeof projectInvitations.$inferSelect> = [];
        const autoPromoted: Array<typeof projectInvitations.$inferSelect> = [];

        for (const inv of candidateInvites) {
          if (inv.status === 'verified') {
            activeInvites.push(inv);
            continue;
          }
          if (
            inv.status === 'pending' &&
            inv.expiresAt.getTime() >= nowMs &&
            callerEmail &&
            inv.inviteeEmail.toLowerCase() === callerEmail
          ) {
            const promotedRows = await tx
              .update(projectInvitations)
              .set({
                status: 'verified',
                inviteeUid: caller.uid,
                verifiedAt: now,
                updatedAt: now,
              })
              .where(eq(projectInvitations.id, inv.id))
              .returning();
            const promoted = promotedRows[0] ?? {
              ...inv,
              status: 'verified',
              inviteeUid: caller.uid,
              verifiedAt: now,
            };
            activeInvites.push(promoted);
            autoPromoted.push(promoted);
          }
        }

        if (activeInvites.length === 0) {
          return { sharedProjects: [] as Project[], promotedInvites: autoPromoted };
        }

        const projectIds = Array.from(new Set(activeInvites.map((i) => i.projectId)));
        const [projRows, allInvitesRows] = await Promise.all([
          tx.select().from(userProjects).where(inArray(userProjects.projectId, projectIds)),
          tx
            .select()
            .from(projectInvitations)
            .where(inArray(projectInvitations.projectId, projectIds)),
        ]);

        const projById = new Map(projRows.map((p) => [p.projectId, p]));
        const invitesByProj = new Map<string, Array<typeof projectInvitations.$inferSelect>>();
        for (const inv of allInvitesRows) {
          const list = invitesByProj.get(inv.projectId) ?? [];
          list.push(inv);
          invitesByProj.set(inv.projectId, list);
        }

        const out: Project[] = [];
        const seenProj = new Set<string>();
        for (const invite of activeInvites) {
          if (seenProj.has(invite.projectId)) continue;
          seenProj.add(invite.projectId);
          const projRow = projById.get(invite.projectId);
          if (!projRow) continue;
          if (projRow.ownerUid === caller.uid) continue;
          out.push(
            hydrateSharedProject({
              projectRow: projRow,
              inviteRow: invite,
              allInvites: invitesByProj.get(invite.projectId) ?? [invite],
            })
          );
        }
        return { sharedProjects: out, promotedInvites: autoPromoted };
      }
    );

    if (promotedInvites.length > 0 && callerEmail) {
      for (const inv of promotedInvites) {
        if (!inv.ownerEmail) continue;
        void sendProjectInviteAcceptedEmail({
          toEmail: inv.ownerEmail,
          ownerName: inv.ownerName,
          collaboratorName: inv.inviteeName || callerEmail.split('@')[0],
          collaboratorEmail: callerEmail,
          projectName: inv.projectName,
          role: normalizeRole(inv.role),
        }).catch(() => {});
      }
    }

    res.json({ ok: true, projects: sharedProjects });
  } catch (err) {
    console.error('[Fetch Shared Projects Error]', err);
    res.status(500).json({ error: 'Failed to load shared projects.' });
  }
});

/**
 * POST /api/projects/:projectId/invitations
 * Saves the latest project snapshot to PostgreSQL `user_projects`, creates/refreshes an invitation
 * with a cryptographically random token hash, and sends a verification link email.
 */
projectSharingRouter.post('/:projectId/invitations', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Ingia kwanza ili kualika mshirika kwenye mradi.' });
      return;
    }

    const projectId = (req.params.projectId || '').trim().slice(0, 120);
    if (!projectId) {
      res.status(400).json({ error: 'Invalid projectId.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const inviteeEmail =
      typeof body.inviteeEmail === 'string' ? body.inviteeEmail.trim().toLowerCase() : '';
    const inviteeName =
      typeof body.inviteeName === 'string' ? body.inviteeName.trim().slice(0, 100) : '';
    const role = normalizeRole(body.role);
    const projectName =
      typeof body.projectName === 'string' && body.projectName.trim()
        ? body.projectName.trim().slice(0, 120)
        : 'Selvix Workspace Project';
    const projectDescription =
      typeof body.projectDescription === 'string' ? body.projectDescription.trim().slice(0, 500) : '';
    const subdomainSlug =
      typeof body.subdomainSlug === 'string' ? body.subdomainSlug.trim().slice(0, 100) : '';
    const visibility = normalizeVisibility(body.visibility);
    const linkAccess = normalizeLinkAccess(body.linkAccess);
    const filesMap = sanitizeFilesRecord(body.files);

    if (!inviteeEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteeEmail)) {
      res.status(400).json({ error: 'Weka anwani sahihi ya barua pepe ya mshirika.' });
      return;
    }

    if (caller.email && inviteeEmail === caller.email.toLowerCase()) {
      res.status(400).json({ error: 'Huwezi kujialika wewe mwenyewe kama mshirika.' });
      return;
    }

    const derivedName =
      inviteeName ||
      inviteeEmail
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase());

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const saved = await withRlsContext(caller.uid, 'system_auth', async (tx) => {
      const existingProjRows = await tx
        .select()
        .from(userProjects)
        .where(eq(userProjects.projectId, projectId));
      const existingProj = existingProjRows[0];

      // Authorization check: only owner or verified admin/owner collaborator may invite
      if (existingProj && existingProj.ownerUid !== caller.uid) {
        const collabRows = await tx
          .select()
          .from(projectInvitations)
          .where(
            and(
              eq(projectInvitations.projectId, projectId),
              eq(projectInvitations.status, 'verified'),
              caller.email
                ? or(
                    eq(projectInvitations.inviteeUid, caller.uid),
                    eq(projectInvitations.inviteeEmail, caller.email.toLowerCase())
                  )
                : eq(projectInvitations.inviteeUid, caller.uid)
            )
          );
        const canManage = collabRows.some((c) => c.role === 'admin' || c.role === 'owner');
        if (!canManage) {
          return { forbidden: true as const };
        }
      }

      const ownerProfileRows = await tx.select().from(users).where(eq(users.uid, caller.uid));
      const ownerProfile = ownerProfileRows[0];
      const ownerName =
        (typeof body.ownerName === 'string' && body.ownerName.trim()) ||
        ownerProfile?.fullName ||
        caller.email.split('@')[0] ||
        'Selvix Builder';
      const ownerEmail =
        (caller.email || ownerProfile?.email || '').trim().toLowerCase() ||
        (typeof body.ownerEmail === 'string' ? body.ownerEmail.trim().toLowerCase() : '');

      await tx
        .insert(userProjects)
        .values({
          projectId,
          ownerUid: existingProj?.ownerUid ?? caller.uid,
          ownerEmail: existingProj?.ownerEmail || ownerEmail,
          name: projectName,
          description: projectDescription,
          subdomainSlug,
          visibility,
          linkAccess,
          filesCount: Object.keys(filesMap).length,
          filesJson: Object.keys(filesMap).length > 0 ? filesMap : existingProj?.filesJson ?? null,
          watermarkOverride: existingProj?.watermarkOverride ?? 'auto',
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: userProjects.projectId,
          set: {
            name: projectName,
            description: projectDescription,
            ...(subdomainSlug ? { subdomainSlug } : {}),
            visibility,
            linkAccess,
            ...(Object.keys(filesMap).length > 0
              ? { filesCount: Object.keys(filesMap).length, filesJson: filesMap }
              : {}),
            updatedAt: new Date(),
          },
        });

      const existingInvRows = await tx
        .select()
        .from(projectInvitations)
        .where(
          and(
            eq(projectInvitations.projectId, projectId),
            eq(projectInvitations.inviteeEmail, inviteeEmail),
            ne(projectInvitations.status, 'revoked')
          )
        );

      let inviteRow: typeof projectInvitations.$inferSelect;
      if (existingInvRows[0]) {
        const updated = await tx
          .update(projectInvitations)
          .set({
            projectName,
            inviteeName: derivedName,
            role,
            tokenHash,
            status: existingInvRows[0].status === 'verified' ? 'verified' : 'pending',
            expiresAt,
            updatedAt: new Date(),
          })
          .where(eq(projectInvitations.id, existingInvRows[0].id))
          .returning();
        inviteRow = updated[0];
      } else {
        const inviteId = `inv_${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`;
        const inserted = await tx
          .insert(projectInvitations)
          .values({
            id: inviteId,
            projectId,
            projectName,
            ownerUid: existingProj?.ownerUid ?? caller.uid,
            ownerEmail,
            ownerName,
            inviteeEmail,
            inviteeName: derivedName,
            role,
            tokenHash,
            status: 'pending',
            expiresAt,
          })
          .returning();
        inviteRow = inserted[0];
      }

      return { forbidden: false as const, inviteRow, ownerName, ownerEmail };
    });

    if (saved.forbidden) {
      res.status(403).json({ error: 'Huna ruhusa ya kualika washirika kwenye mradi huu.' });
      return;
    }

    const baseUrl = await getResolvedAppBaseUrl(req);
    const verifyUrl = `${baseUrl}/verify-invite?token=${encodeURIComponent(rawToken)}`;

    const mailRes = await sendProjectInviteVerificationEmail({
      toEmail: inviteeEmail,
      inviteeName: derivedName,
      ownerName: saved.ownerName,
      ownerEmail: saved.ownerEmail,
      projectName,
      projectDescription,
      role,
      verifyUrl,
    });

    res.status(201).json({
      ok: true,
      invitation: mapInvitationRow(saved.inviteRow, verifyUrl),
      verifyUrl,
      emailSent: mailRes.sent,
      emailConfigured: mailRes.configured,
      emailError: mailRes.error,
    });
  } catch (err) {
    console.error('[Create Project Invitation Error]', err);
    res.status(500).json({ error: 'Imeshindwa kutuma mwaliko wa mradi.' });
  }
});

/**
 * GET /api/projects/:projectId/invitations
 * Lists invitations for a project (accessible by owner or verified collaborator).
 */
projectSharingRouter.get('/:projectId/invitations', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const projectId = (req.params.projectId || '').trim().slice(0, 120);
    if (!projectId) {
      res.status(400).json({ error: 'Invalid projectId.' });
      return;
    }

    const list = await withRlsContext(caller.uid, 'system_auth', async (tx) => {
      const projRows = await tx
        .select()
        .from(userProjects)
        .where(eq(userProjects.projectId, projectId));
      const proj = projRows[0];
      if (!proj) return [];

      const rows = await tx
        .select()
        .from(projectInvitations)
        .where(
          and(
            eq(projectInvitations.projectId, projectId),
            ne(projectInvitations.status, 'revoked')
          )
        )
        .orderBy(desc(projectInvitations.createdAt));

      const isOwner = proj.ownerUid === caller.uid;
      const isMember = rows.some(
        (r) =>
          r.status === 'verified' &&
          (r.inviteeUid === caller.uid ||
            (caller.email && r.inviteeEmail.toLowerCase() === caller.email.toLowerCase()))
      );
      if (!isOwner && !isMember) {
        return null;
      }
      return rows.map((r) => mapInvitationRow(r));
    });

    if (list === null) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }

    res.json({ ok: true, invitations: list });
  } catch (err) {
    console.error('[List Invitations Error]', err);
    res.status(500).json({ error: 'Failed to list project invitations.' });
  }
});

/**
 * PATCH /api/projects/:projectId/invitations/:inviteId
 * Updates a collaborator role (`owner` | `admin` | `editor` | `viewer`).
 */
projectSharingRouter.patch(
  '/:projectId/invitations/:inviteId',
  async (req: Request, res: Response) => {
    try {
      const caller = await resolveAuthenticatedPublicUser(req);
      if (!caller) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const projectId = (req.params.projectId || '').trim().slice(0, 120);
      const inviteId = (req.params.inviteId || '').trim().slice(0, 120);
      const role = normalizeRole(req.body?.role);

      const updated = await withRlsContext(caller.uid, 'system_auth', async (tx) => {
        const projRows = await tx
          .select()
          .from(userProjects)
          .where(eq(userProjects.projectId, projectId));
        const proj = projRows[0];
        if (!proj) return { status: 404 as const };

        if (proj.ownerUid !== caller.uid) {
          const admins = await tx
            .select()
            .from(projectInvitations)
            .where(
              and(
                eq(projectInvitations.projectId, projectId),
                eq(projectInvitations.status, 'verified'),
                eq(projectInvitations.inviteeUid, caller.uid)
              )
            );
          if (!admins.some((a) => a.role === 'admin' || a.role === 'owner')) {
            return { status: 403 as const };
          }
        }

        const rows = await tx
          .update(projectInvitations)
          .set({ role, updatedAt: new Date() })
          .where(
            and(
              eq(projectInvitations.id, inviteId),
              eq(projectInvitations.projectId, projectId)
            )
          )
          .returning();
        return rows[0] ? { status: 200 as const, row: rows[0] } : { status: 404 as const };
      });

      if (updated.status !== 200) {
        res.status(updated.status).json({ error: 'Unable to update collaborator role.' });
        return;
      }

      res.json({ ok: true, invitation: mapInvitationRow(updated.row) });
    } catch (err) {
      console.error('[Update Invitation Role Error]', err);
      res.status(500).json({ error: 'Failed to update collaborator role.' });
    }
  }
);

/**
 * DELETE /api/projects/:projectId/invitations/:inviteId
 * Revokes an invitation or collaborator access.
 */
projectSharingRouter.delete(
  '/:projectId/invitations/:inviteId',
  async (req: Request, res: Response) => {
    try {
      const caller = await resolveAuthenticatedPublicUser(req);
      if (!caller) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const projectId = (req.params.projectId || '').trim().slice(0, 120);
      const inviteId = (req.params.inviteId || '').trim().slice(0, 120);

      const revoked = await withRlsContext(caller.uid, 'system_auth', async (tx) => {
        const projRows = await tx
          .select()
          .from(userProjects)
          .where(eq(userProjects.projectId, projectId));
        const proj = projRows[0];
        if (!proj) return { status: 404 as const };

        if (proj.ownerUid !== caller.uid) {
          const admins = await tx
            .select()
            .from(projectInvitations)
            .where(
              and(
                eq(projectInvitations.projectId, projectId),
                eq(projectInvitations.status, 'verified'),
                eq(projectInvitations.inviteeUid, caller.uid)
              )
            );
          if (!admins.some((a) => a.role === 'admin' || a.role === 'owner')) {
            return { status: 403 as const };
          }
        }

        const rows = await tx
          .update(projectInvitations)
          .set({ status: 'revoked', updatedAt: new Date() })
          .where(
            and(
              eq(projectInvitations.id, inviteId),
              eq(projectInvitations.projectId, projectId)
            )
          )
          .returning();
        return rows[0] ? { status: 200 as const } : { status: 404 as const };
      });

      if (revoked.status !== 200) {
        res.status(revoked.status).json({ error: 'Invitation not found or access denied.' });
        return;
      }

      res.json({ ok: true });
    } catch (err) {
      console.error('[Revoke Invitation Error]', err);
      res.status(500).json({ error: 'Failed to revoke collaborator access.' });
    }
  }
);

/**
 * PUT /api/projects/:projectId/shared-files
 * Persists edited project files to PostgreSQL `user_projects.files_json` for owner or editor/admin/owner collaborator.
 */
projectSharingRouter.put('/:projectId/shared-files', async (req: Request, res: Response) => {
  try {
    const caller = await resolveAuthenticatedPublicUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const projectId = (req.params.projectId || '').trim().slice(0, 120);
    const filesMap = sanitizeFilesRecord(req.body?.files);

    const updated = await withRlsContext(caller.uid, 'system_auth', async (tx) => {
      const projRows = await tx
        .select()
        .from(userProjects)
        .where(eq(userProjects.projectId, projectId));
      const proj = projRows[0];
      if (!proj) return { status: 404 as const };

      if (proj.ownerUid !== caller.uid) {
        const callerEmail = caller.email.trim().toLowerCase();
        const invRows = await tx
          .select()
          .from(projectInvitations)
          .where(
            and(
              eq(projectInvitations.projectId, projectId),
              eq(projectInvitations.status, 'verified'),
              callerEmail
                ? or(
                    eq(projectInvitations.inviteeUid, caller.uid),
                    eq(projectInvitations.inviteeEmail, callerEmail)
                  )
                : eq(projectInvitations.inviteeUid, caller.uid)
            )
          );
        const canEdit = invRows.some((i) =>
          ['owner', 'admin', 'editor'].includes(normalizeRole(i.role))
        );
        if (!canEdit) return { status: 403 as const };
      }

      await tx
        .update(userProjects)
        .set({
          filesJson: filesMap,
          filesCount: Object.keys(filesMap).length,
          updatedAt: new Date(),
        })
        .where(eq(userProjects.projectId, projectId));
      return { status: 200 as const };
    });

    if (updated.status !== 200) {
      res.status(updated.status).json({ error: 'Huna ruhusa ya kuhariri faili za mradi huu.' });
      return;
    }

    res.json({ ok: true });
  } catch (err) {
    console.error('[Save Shared Project Files Error]', err);
    res.status(500).json({ error: 'Failed to save project files.' });
  }
});
