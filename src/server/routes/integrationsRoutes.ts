import { NextFunction, Request, Response, Router } from 'express';
import {
  connectUserIntegration,
  deleteUserCustomIntegration,
  deleteUserIntegrationConnection,
  disconnectUserIntegration,
  getUserWorkspaceIntegrations,
  updateUserIntegrationConnection,
} from '../services/admin/workspaceIntegrationsService.ts';
import type {
  ConnectorAccessScope,
  ConnectorApprovalMode,
  ConnectorEnvironment,
} from '../../shared/types/models.ts';
import { resolveAuthenticatedPublicUser } from '../services/publicSessionService.ts';

interface AuthenticatedUserRequest extends Request {
  firebaseUser?: {
    uid: string;
    email: string;
  };
}

async function requireFirebaseUser(
  req: AuthenticatedUserRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const resolved = await resolveAuthenticatedPublicUser(req);
  if (!resolved) {
    res.status(401).json({ error: 'Authentication required. Sign in to manage integrations.' });
    return;
  }

  req.firebaseUser = {
    uid: resolved.uid,
    email: resolved.email,
  };
  next();
}

export const integrationsRouter = Router();

integrationsRouter.use(requireFirebaseUser);

integrationsRouter.get('/', async (req: AuthenticatedUserRequest, res) => {
  try {
    const user = req.firebaseUser!;
    const data = await getUserWorkspaceIntegrations(user.uid);
    res.json(data);
  } catch (err) {
    console.error('[User Integrations Fetch Error]', err);
    res.status(500).json({ error: 'Failed to load workspace integrations.' });
  }
});

integrationsRouter.post('/connect', async (req: AuthenticatedUserRequest, res) => {
  try {
    const user = req.firebaseUser!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const connection = await connectUserIntegration({
      ownerUid: user.uid,
      ownerEmail: user.email,
      integrationId: typeof body.integrationId === 'string' ? body.integrationId : undefined,
      isCustom: Boolean(body.isCustom),
      customName: typeof body.customName === 'string' ? body.customName : undefined,
      customCategory: typeof body.customCategory === 'string' ? body.customCategory : undefined,
      customDescription:
        typeof body.customDescription === 'string' ? body.customDescription : undefined,
      customLogoUrl: typeof body.customLogoUrl === 'string' ? body.customLogoUrl : undefined,
      customEndpointUrl:
        typeof body.customEndpointUrl === 'string' ? body.customEndpointUrl : undefined,
      accountLabel: typeof body.accountLabel === 'string' ? body.accountLabel : undefined,
      apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
      environment:
        typeof body.environment === 'string'
          ? (body.environment as ConnectorEnvironment)
          : undefined,
      publicClientId:
        typeof body.publicClientId === 'string' ? body.publicClientId : undefined,
      accessScope:
        typeof body.accessScope === 'string'
          ? (body.accessScope as ConnectorAccessScope)
          : undefined,
      approvalMode:
        typeof body.approvalMode === 'string'
          ? (body.approvalMode as ConnectorApprovalMode)
          : undefined,
      linkedProjectIds: Array.isArray(body.linkedProjectIds)
        ? body.linkedProjectIds.filter((x): x is string => typeof x === 'string')
        : undefined,
    });
    res.json({ ok: true, connection });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to connect integration.';
    const isClientErr =
      msg.includes('required') ||
      msg.includes('valid') ||
      msg.includes('cannot point') ||
      msg.includes('must ') ||
      msg.includes('Provide') ||
      msg.includes('exceeds') ||
      msg.includes('not found');
    res.status(isClientErr ? 400 : 500).json({ error: msg });
  }
});

integrationsRouter.patch('/connections/:id', async (req: AuthenticatedUserRequest, res) => {
  try {
    const user = req.firebaseUser!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const updated = await updateUserIntegrationConnection({
      ownerUid: user.uid,
      integrationId: req.params.id,
      accountLabel: typeof body.accountLabel === 'string' ? body.accountLabel : undefined,
      environment:
        typeof body.environment === 'string'
          ? (body.environment as ConnectorEnvironment)
          : undefined,
      publicClientId:
        typeof body.publicClientId === 'string' ? body.publicClientId : undefined,
      accessScope:
        typeof body.accessScope === 'string'
          ? (body.accessScope as ConnectorAccessScope)
          : undefined,
      approvalMode:
        typeof body.approvalMode === 'string'
          ? (body.approvalMode as ConnectorApprovalMode)
          : undefined,
      linkedProjectIds: Array.isArray(body.linkedProjectIds)
        ? body.linkedProjectIds.filter((x): x is string => typeof x === 'string')
        : undefined,
      apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Connection not found.' });
      return;
    }
    res.json({ ok: true, connection: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to update connection.';
    res.status(400).json({ error: msg });
  }
});

integrationsRouter.delete('/connections/:id', async (req: AuthenticatedUserRequest, res) => {
  try {
    const user = req.firebaseUser!;
    const removed = await deleteUserIntegrationConnection({
      ownerUid: user.uid,
      integrationId: req.params.id,
    });
    if (!removed) {
      res.status(404).json({ error: 'Connection not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to delete connection.';
    res.status(400).json({ error: msg });
  }
});

integrationsRouter.post('/disconnect', async (req: AuthenticatedUserRequest, res) => {
  try {
    const user = req.firebaseUser!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const integrationId = typeof body.integrationId === 'string' ? body.integrationId : '';
    await disconnectUserIntegration({
      ownerUid: user.uid,
      integrationId,
    });
    res.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to disconnect integration.';
    res.status(400).json({ error: msg });
  }
});

integrationsRouter.delete('/custom/:id', async (req: AuthenticatedUserRequest, res) => {
  try {
    const user = req.firebaseUser!;
    const removed = await deleteUserCustomIntegration({
      ownerUid: user.uid,
      integrationId: req.params.id,
    });
    if (!removed) {
      res.status(404).json({ error: 'Custom integration not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to delete custom integration.';
    res.status(400).json({ error: msg });
  }
});
