import { Router } from 'express';
import { readMediaFile } from '../services/ai/imageStudioService.ts';

export const mediaRouter = Router();

mediaRouter.get('/generated/:filename', (req, res) => {
  const filename = typeof req.params.filename === 'string' ? req.params.filename : '';
  const file = readMediaFile(filename);
  if (!file) {
    res.status(404).json({ error: 'Media asset not found.' });
    return;
  }
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(file.buffer);
});
