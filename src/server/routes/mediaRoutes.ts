import { Router } from 'express';
import { readMediaFile } from '../services/ai/imageStudioService.ts';
import { readUploadedEmailImageAsset } from '../services/admin/emailPlatformConfigService.ts';
import { readNotificationMediaAsset } from '../services/admin/notificationService.ts';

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

mediaRouter.get('/email/:assetId', async (req, res) => {
  const assetId = typeof req.params.assetId === 'string' ? req.params.assetId : '';
  const asset = await readUploadedEmailImageAsset(assetId);
  if (!asset) {
    res.status(404).json({ error: 'Email media asset not found.' });
    return;
  }
  res.setHeader('Content-Type', asset.mimeType);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(asset.buffer);
});

mediaRouter.get('/notification/:assetId', async (req, res) => {
  const assetId = typeof req.params.assetId === 'string' ? req.params.assetId : '';
  const asset = await readNotificationMediaAsset(assetId);
  if (!asset) {
    res.status(404).json({ error: 'Notification media asset not found.' });
    return;
  }

  res.setHeader('Content-Type', asset.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Accept-Ranges', 'bytes');

  const total = asset.buffer.length;
  const range = typeof req.headers.range === 'string' ? req.headers.range : '';
  if (range && asset.assetKind === 'audio') {
    const match = range.match(/^bytes=(\d*)-(\d*)$/);
    if (match) {
      const start = match[1] ? Number.parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(Number.parseInt(match[2], 10), total - 1) : total - 1;
      if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && end < total) {
        const chunk = asset.buffer.subarray(start, end + 1);
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(chunk.length));
        res.send(chunk);
        return;
      }
    }
  }

  res.setHeader('Content-Length', String(total));
  res.send(asset.buffer);
});
