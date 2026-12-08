import fs from 'fs';
import path from 'path';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import bundledFirebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

function resolveFirebaseProjectId(): string | undefined {
  const explicitEnv =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (explicitEnv) return explicitEnv;

  const candidatePaths = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    typeof __dirname !== 'undefined'
      ? path.resolve(__dirname, '../../firebase-applet-config.json')
      : '',
  ].filter(Boolean);

  for (const cfgPath of candidatePaths) {
    try {
      if (fs.existsSync(cfgPath)) {
        const raw = fs.readFileSync(cfgPath, 'utf8');
        const parsed = JSON.parse(raw) as { projectId?: unknown };
        if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
          return parsed.projectId.trim();
        }
      }
    } catch {
      // Ignore unreadable/malformed config file and check next source
    }
  }

  if (typeof bundledFirebaseConfig?.projectId === 'string' && bundledFirebaseConfig.projectId.trim()) {
    return bundledFirebaseConfig.projectId.trim();
  }

  return (
    process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
    process.env.GCLOUD_PROJECT?.trim() ||
    undefined
  );
}

const resolvedProjectId = resolveFirebaseProjectId();

if (!getApps().length) {
  initializeApp(resolvedProjectId ? { projectId: resolvedProjectId } : undefined);
}

export function isFirebaseAdminConfigured(): boolean {
  return Boolean(resolvedProjectId);
}

export const adminAuth = getAuth();
