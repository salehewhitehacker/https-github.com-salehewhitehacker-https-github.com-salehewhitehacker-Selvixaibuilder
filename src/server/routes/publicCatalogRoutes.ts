import { Router } from 'express';
import { getPublicCatalog } from '../services/admin/platformCatalogService.ts';
import { getEffectiveDomainConfig } from '../services/deployment/domainManagementService.ts';

export const publicCatalogRouter = Router();

publicCatalogRouter.get('/catalog', async (_req, res) => {
  try {
    const catalog = await getPublicCatalog();
    res.json(catalog);
  } catch (err) {
    console.error('[Public Catalog Error]', err);
    res.status(500).json({ error: 'Failed to load platform catalog.' });
  }
});

publicCatalogRouter.get('/domains', async (_req, res) => {
  try {
    const domains = await getEffectiveDomainConfig();
    res.json({ domains });
  } catch (err) {
    console.error('[Public Domains Error]', err);
    res.status(500).json({ error: 'Failed to load domain configuration.' });
  }
});

